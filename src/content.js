import { cardCSS } from "./lib/card-css.js";
import { renderCard, paragraph } from "./lib/card-render.js";
import { isCJKIdeograph } from "./lib/cjk.js";
import { lookup, prepare } from "./lib/lookup.js";
import { cardAcceptsPointer, closeOnLeaveNotice, decideHover } from "./lib/hover-dismiss.js";
import { collectNearby, collectWindow, hitTest, insideSkip, keepClearFor, writingModeOf, clientRect } from "./lib/hit.js";
import { placePopup } from "./lib/place.js";
import { DEFAULT_MODE, normalizeMode } from "./lib/mode.js";
import { DEFAULT_CLOSE_SHORTCUT, DEFAULT_SHORTCUT, sameCombo } from "./lib/shortcut.js";

if (!globalThis.__hanHoverInstalled) {
  globalThis.__hanHoverInstalled = true;
  install();
}

function install() {
  const host = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
  host.id = "han-hover-root";
  host.style.cssText = "position:fixed;z-index:2147483647;left:0;top:0;display:none;pointer-events:none;margin:0;padding:0;";
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = cardCSS;
  const card = document.createElement("div");
  card.className = "card";
  shadow.append(style, card);
  (document.documentElement || document.body).append(host);

  let enabled = true;
  let dictPromise = null;
  let pinned = false;
  let hideTimer = 0;
  let lastKey = "";
  let pendingFrame = 0;
  let repositionFrame = 0;
  let activeHit = null;
  let point = { x: 0, y: 0 };
  let shortcut = DEFAULT_SHORTCUT;
  let closeShortcut = DEFAULT_CLOSE_SHORTCUT;
  let recordingUntil = 0;
  let closeOnLeave = false;
  let mode = DEFAULT_MODE;
  let noticeTimer = 0;

  chrome.storage.sync.get({
    enabled: true,
    shortcut: DEFAULT_SHORTCUT,
    closeShortcut: DEFAULT_CLOSE_SHORTCUT,
    recordingUntil: 0,
    closeOnLeave: false,
    mode: DEFAULT_MODE,
  }, (stored) => {
    enabled = stored.enabled !== false;
    shortcut = stored.shortcut || null;
    closeShortcut = stored.closeShortcut || null;
    recordingUntil = stored.recordingUntil || 0;
    closeOnLeave = stored.closeOnLeave === true;
    mode = normalizeMode(stored.mode);
    applyCardPointer();
    if (!enabled) hide();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes.enabled) {
      enabled = changes.enabled.newValue !== false;
      if (!enabled) hide();
    }
    if (changes.shortcut) shortcut = changes.shortcut.newValue || null;
    if (changes.closeShortcut) closeShortcut = changes.closeShortcut.newValue || null;
    if (changes.recordingUntil) recordingUntil = changes.recordingUntil.newValue || 0;
    if (changes.closeOnLeave) {
      closeOnLeave = changes.closeOnLeave.newValue === true;
      applyCardPointer();
      if (closeOnLeave) {
        pinned = false;
        window.clearTimeout(hideTimer);
        onMove(point.x, point.y);
      }
    }
    if (changes.closeNoticeAt && Date.now() - changes.closeNoticeAt.newValue < 2000) {
      showCloseNotice(closeOnLeave);
    }
    if (changes.mode) {
      mode = normalizeMode(changes.mode.newValue);
      if (activeHit && host.style.display !== "none") showHit(activeHit);
    }
  });

  card.addEventListener("mouseenter", () => {
    if (closeOnLeave) return;
    pinned = true;
    window.clearTimeout(hideTimer);
  });
  card.addEventListener("mouseleave", () => {
    pinned = false;
    if (closeOnLeave) hide();
    else scheduleHide();
  });

  document.addEventListener("keydown", (event) => {
    if (event.repeat || recordingUntil > Date.now()) return;
    if (sameCombo(shortcut, event)) {
      event.preventDefault();
      event.stopPropagation();
      chrome.runtime.sendMessage({ type: "toggle-han-hover" }).catch(() => {});
      return;
    }
    if (sameCombo(closeShortcut, event)) {
      event.preventDefault();
      event.stopPropagation();
      chrome.runtime.sendMessage({ type: "toggle-close-on-leave" }).catch(() => {});
      return;
    }
    if (event.key === "Escape") hide();
  }, true);

  function showCloseNotice(on) {
    let note = document.getElementById("han-hover-notice");
    if (!note) {
      note = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
      note.id = "han-hover-notice";
      note.style.cssText = "position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);pointer-events:none;margin:0;padding:8px 12px;border-radius:8px;background:#1c1915;color:#fffdf8;font:14px/1.3 'Segoe UI',sans-serif;";
      (document.documentElement || document.body).append(note);
    }
    note.textContent = closeOnLeaveNotice(on);
    note.style.display = "block";
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => {
      note.style.display = "none";
    }, 1600);
  }
  document.addEventListener("scroll", reposition, true);
  window.addEventListener("resize", reposition);
  window.addEventListener("mousemove", (event) => {
    point = { x: event.clientX, y: event.clientY };
    if (pendingFrame) return;
    pendingFrame = window.requestAnimationFrame(() => {
      pendingFrame = 0;
      onMove(point.x, point.y);
    });
  }, true);

  function applyCardPointer() {
    const accept = cardAcceptsPointer(closeOnLeave);
    card.style.pointerEvents = accept ? "auto" : "none";
    card.style.userSelect = accept ? "text" : "none";
  }

  function onMove(x, y) {
    if (!enabled) return;
    const hit = hitTest(x, y);
    const valid = hit && isCJKIdeograph(hit.cp) && !insideSkip(hit.node);
    const hitKey = valid ? `${hit.start}:${hit.end}:${hit.cp}:${hit.node.textContent?.length || 0}` : "";
    const visibleKey = host.style.display === "none" ? "" : lastKey;
    const decision = decideHover({
      closeOnLeave,
      pinned: pinned && !closeOnLeave,
      visibleKey,
      hitKey,
    });
    if (decision.type === "stay" || decision.type === "keep") {
      if (decision.type === "keep") window.clearTimeout(hideTimer);
      return;
    }
    if (decision.type === "hide") {
      if (decision.immediate) hide();
      else scheduleHide();
      return;
    }
    window.clearTimeout(hideTimer);
    lastKey = hitKey;
    showHit(hit);
  }

  function showHit(hit) {
    activeHit = hit;
    if (!dictPromise) {
      renderLoading();
      positionCard(hit);
      dictPromise = loadDictionary().catch((error) => {
        dictPromise = null;
        throw error;
      });
    }
    const token = lastKey;
    dictPromise
      .then((dict) => {
        if (!enabled || token !== lastKey) return;
        const windowText = collectWindow(hit, dict.maxLen || 8);
        const nearby = collectNearby(hit, 48);
        const result = lookup(dict, windowText.text, windowText.index, nearby, mode);
        renderResult(result, dict);
        positionCard(hit);
      })
      .catch(() => {
        if (token !== lastKey) return;
        card.replaceChildren(paragraph("The dictionary could not be loaded.", "loading"));
        positionCard(hit);
      });
  }

  function renderLoading() {
    host.style.display = "block";
    card.replaceChildren(paragraph("Loading the dictionary…", "loading"));
  }

  function hide() {
    window.clearTimeout(hideTimer);
    host.style.display = "none";
    pinned = false;
    lastKey = "";
    activeHit = null;
    card.style.width = "";
    card.style.maxWidth = "";
  }

  function scheduleHide() {
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      if (!pinned) hide();
    }, 280);
  }

  function reposition() {
    if (!activeHit || host.style.display === "none") return;
    if (repositionFrame) return;
    repositionFrame = window.requestAnimationFrame(() => {
      repositionFrame = 0;
      if (!activeHit || host.style.display === "none") return;
      positionCard(activeHit);
    });
  }

  function positionCard(hit) {
    if (!hit?.node?.isConnected) {
      hide();
      return;
    }
    const rect = clientRect(hit.node, hit.start, hit.end);
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hide();
      return;
    }
    const keepClear = keepClearFor({ ...hit, rect });
    host.style.display = "block";
    card.style.width = "";
    card.style.maxWidth = "";
    const popup = {
      width: card.offsetWidth || 320,
      height: card.offsetHeight || 48,
    };
    const placed = placePopup({
      keepClear,
      popup,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      margin: 8,
      gap: 8,
      writingMode: writingModeOf(hit.node),
      heightAtWidth(width) {
        card.style.width = `${Math.round(width)}px`;
        card.style.maxWidth = `${Math.round(width)}px`;
        return card.offsetHeight || popup.height;
      },
    });
    card.style.width = `${placed.width}px`;
    card.style.maxWidth = `${placed.width}px`;
    host.style.left = `${placed.left}px`;
    host.style.top = `${placed.top}px`;
  }
}

async function loadDictionary() {
  const url = chrome.runtime.getURL("data/dictionary.json.gz");
  const response = await fetch(url);
  if (!response.ok) throw new Error(`dictionary ${response.status}`);
  const compressed = await response.arrayBuffer();
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const text = await new Response(stream).text();
  return prepare(JSON.parse(text));
}


function renderResult(result, dict) {
  const card = document.getElementById("han-hover-root").shadowRoot.querySelector(".card");
  renderCard(card, result, dict);
}
