import { cardCSS } from "./lib/card-css.js";
import { isCJKIdeograph, isIgnorableCodePoint } from "./lib/cjk.js";
import { lookup, prepare } from "./lib/lookup.js";
import { cardAcceptsPointer, closeOnLeaveNotice, decideHover } from "./lib/hover-dismiss.js";
import { padRect, placePopup, unionRects } from "./lib/place.js";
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
  let noticeTimer = 0;

  chrome.storage.sync.get({
    enabled: true,
    shortcut: DEFAULT_SHORTCUT,
    closeShortcut: DEFAULT_CLOSE_SHORTCUT,
    recordingUntil: 0,
    closeOnLeave: false,
  }, (stored) => {
    enabled = stored.enabled !== false;
    shortcut = stored.shortcut || null;
    closeShortcut = stored.closeShortcut || null;
    recordingUntil = stored.recordingUntil || 0;
    closeOnLeave = stored.closeOnLeave === true;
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
        const result = lookup(dict, windowText.text, windowText.index, nearby);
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
  const nodes = [];
  const head = el("div", "head");
  head.append(el("span", "word", result.hovered || result.matched || ""));
  if (result.pinyin) head.append(el("span", "py", result.pinyin));
  nodes.push(head);
  if (result.xrefNote) nodes.push(el("p", "alt", result.xrefNote));
  if (result.alternateForm) nodes.push(el("p", "alt", result.alternateForm));
  if (result.compound?.text && result.compound.gloss) {
    nodes.push(el("p", "compound", `In ${result.compound.text}: ${result.compound.gloss}`));
  }

  const seenPinyin = new Set();
  for (const item of result.cedict || []) {
    const gloss = el("p", "gloss");
    if (item.pinyin && !seenPinyin.has(item.pinyin) && result.cedict.length > 1) {
      seenPinyin.add(item.pinyin);
      gloss.append(el("span", "read", item.pinyin));
    }
    gloss.append(document.createTextNode(item.gloss));
    nodes.push(gloss);
  }

  if (result.unihanDefinition) {
    const block = el("div", "unihan");
    block.append(el("span", "label", "Unihan definition"));
    block.append(el("div", "", result.unihanDefinition));
    nodes.push(block);
  }
  if (result.wiktionary) {
    const block = el("div", "unihan");
    block.append(el("span", "label", "English Wiktionary"));
    block.append(el("div", "", result.wiktionary));
    nodes.push(block);
  }
  if (result.otherReadings) nodes.push(el("p", "extra", result.otherReadings));
  if (result.indexes) nodes.push(el("p", "indexes", result.indexes));

  if (result.variantMeaning) {
    const block = el("div", "variant");
    const relation = result.variantMeaning.spoof ? "Lookalike form" : variantLabel(result.variantMeaning.kind);
    block.append(el("span", "label", relation));
    const py = result.variantMeaning.pinyin ? ` (${result.variantMeaning.pinyin})` : "";
    block.append(el("div", "", `${result.variantMeaning.char}${py} — ${result.variantMeaning.gloss}`));
    nodes.push(block);
  }
  for (const item of result.variants || []) {
    if (result.variantMeaning && item.char === result.variantMeaning.char) continue;
    const py = item.pinyin ? ` (${item.pinyin})` : "";
    const def = item.definition ? ` — ${item.definition}` : "";
    nodes.push(el("p", "alt", `${item.relation}: ${item.char}${py}${def}`));
  }

  for (const item of result.translations || []) {
    const block = el("div", "unihan");
    if (item.en) {
      block.append(el("span", "label", `Translation of ${item.label}`));
      block.append(el("div", "def", item.en));
      const details = el("details", "original");
      details.append(el("summary", "", "Original Chinese"), el("p", "", item.zh));
      block.append(details);
    } else {
      block.append(el("span", "label", item.label));
      block.append(el("div", "def", item.zh));
      if (item.partial) block.append(el("p", "alt", item.partial));
    }
    nodes.push(block);
  }

  if (result.ids?.plain) {
    const block = el("div", "ids");
    block.append(el("span", "label", result.ids.approximate ? "Approximate parts" : "Parts"));
    block.append(el("div", "", result.ids.plain));
    nodes.push(block);
  }

  if (result.fallbackNote) nodes.push(el("p", "fallback", result.fallbackNote));
  if (result.meta) nodes.push(el("p", "meta", result.meta));
  const about = dict.about || {};
  const licence = [about.cedict, about.unihan, about.wk, about.classical, about.ids].filter(Boolean).join(" · ");
  const sourceLine = result.sources?.length ? result.sources.join(" · ") : "";
  if (sourceLine || licence) {
    const details = el("details", "sources");
    details.append(el("summary", "", "Sources"));
    if (sourceLine) details.append(el("p", "source", sourceLine));
    if (licence) details.append(el("p", "footer", licence));
    nodes.push(details);
  }

  if (result.note) {
    const note = el("div", "note");
    note.append(el("h2", "", result.note.title));
    note.append(el("p", "", result.note.text));
    note.append(el("p", "cite", result.note.source));
    nodes.push(note);
  }

  card.replaceChildren(...nodes);
}

function variantLabel(kind) {
  const labels = {
    compat: "Standard form",
    trad: "Traditional form",
    simp: "Simplified form",
    z: "Z-variant",
    sem: "Semantic variant",
    ssem: "Specialized semantic variant",
    jold: "Historical Japanese form",
    jnew: "Modern Japanese form",
    spoof: "Lookalike form",
  };
  return labels[kind] || "Variant";
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function paragraph(text, className) {
  return el("p", className, text);
}

const SKIP_TAGS = new Set([
  "RT", "RP", "RTC", "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT",
  "SELECT", "OPTION", "BUTTON", "SVG", "CANVAS", "VIDEO", "AUDIO", "IFRAME",
]);
const BLOCK = Symbol("block");

function skipElement(el) {
  return !el || el.nodeType !== 1 || el.id === "han-hover-root" || SKIP_TAGS.has(el.tagName);
}

function insideSkip(node) {
  let el = node.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    el = el.parentElement;
  }
  return false;
}

function isBlockElement(element) {
  if (!element || element.nodeType !== 1) return false;
  if (element.tagName === "BR" || element.tagName === "HR") return true;
  const display = getComputedStyle(element).display || "";
  if (
    !display ||
    display === "inline" ||
    display === "contents" ||
    display === "ruby" ||
    display.startsWith("inline") ||
    display.startsWith("ruby")
  ) {
    return false;
  }
  return true;
}

function hitTest(x, y) {
  const host = document.getElementById("han-hover-root");
  const stack = document.elementsFromPoint(x, y);
  if (host && stack.includes(host)) return null;
  const range = document.caretRangeFromPoint?.(x, y);
  if (!range) return null;
  if (range.startContainer.nodeType === 3) {
    return chooseCodePoint(range.startContainer, range.startOffset, x, y);
  }
  if (range.startContainer.nodeType === 1) {
    const element = range.startContainer;
    const next = element.childNodes[range.startOffset] || null;
    const prev = range.startOffset > 0 ? element.childNodes[range.startOffset - 1] : null;
    const nodes = [firstText(next, 1), firstText(prev, -1)].filter((node) => node && node !== BLOCK);
    for (const node of nodes) {
      const offset = node === firstText(next, 1) ? 0 : node.textContent.length;
      const hit = chooseCodePoint(node, offset, x, y);
      if (hit) return hit;
    }
  }
  return null;
}

function chooseCodePoint(textNode, unitOffset, x, y) {
  const text = textNode.textContent || "";
  const options = [];
  const left = previousCodePoint(text, unitOffset);
  const right = codePointAt(text, unitOffset);
  if (left) options.push(left);
  if (right) options.push(right);
  let best = null;
  let bestDistance = Infinity;
  let bestInside = false;
  for (const option of options) {
    let chosen = option;
    if (isIgnorableCodePoint(option.cp)) {
      const previous = previousCodePoint(text, option.start);
      if (!previous) continue;
      chosen = previous;
    }
    const rect = clientRect(textNode, chosen.start, chosen.end);
    if (!rect || rect.width < 0 || rect.height < 0) continue;
    if (rect.width === 0 && rect.height === 0) continue;
    const inside = x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 2 && y <= rect.bottom + 2;
    const distance = Math.abs(x - (rect.left + rect.width / 2)) + Math.abs(y - (rect.top + rect.height / 2));
    if (inside && (!bestInside || distance < bestDistance)) {
      best = { node: textNode, ...chosen, rect };
      bestDistance = distance;
      bestInside = true;
    } else if (!bestInside && distance < bestDistance) {
      best = { node: textNode, ...chosen, rect };
      bestDistance = distance;
    }
  }
  return bestInside || (best && bestDistance < 24) ? best : null;
}

function codePointAt(text, unit) {
  if (unit < 0 || unit >= text.length) return null;
  let start = unit;
  if (isLow(text.charCodeAt(start)) && start > 0) start -= 1;
  const cp = text.codePointAt(start);
  if (cp == null) return null;
  const length = cp > 0xffff ? 2 : 1;
  return { start, end: start + length, cp };
}

function previousCodePoint(text, unit) {
  if (unit <= 0) return null;
  return codePointAt(text, unit - 1);
}

function isLow(code) {
  return code >= 0xdc00 && code <= 0xdfff;
}

function clientRect(node, start, end) {
  try {
    const range = document.createRange();
    range.setStart(node, start);
    range.setEnd(node, end);
    const rect = range.getBoundingClientRect();
    range.detach?.();
    return rect;
  } catch {
    return null;
  }
}

function writingModeOf(node) {
  const element = node?.parentElement;
  if (!element) return "horizontal-tb";
  return getComputedStyle(element).writingMode || "horizontal-tb";
}

function keepClearFor(hit) {
  const rects = [hit.rect];
  const previous = neighborGlyphRect(hit, -1);
  const next = neighborGlyphRect(hit, 1);
  if (previous && (previous.width > 0 || previous.height > 0)) rects.push(previous);
  if (next && (next.width > 0 || next.height > 0)) rects.push(next);
  return padRect(unionRects(rects), 4);
}

function neighborGlyphRect(hit, dir) {
  let node = hit.node;
  let text = node.textContent || "";
  let unit = dir < 0 ? hit.start : hit.end;
  if (dir < 0) {
    if (unit <= 0) {
      node = adjacentText(node, -1);
      if (!node || node.nodeType !== 3) return null;
      text = node.textContent || "";
      unit = text.length;
    }
    const previous = previousCodePoint(text, unit);
    if (!previous) return null;
    return clientRect(node, previous.start, previous.end);
  }
  if (unit >= text.length) {
    node = adjacentText(node, 1);
    if (!node || node.nodeType !== 3) return null;
    text = node.textContent || "";
    unit = 0;
  }
  const next = codePointAt(text, unit);
  if (!next) return null;
  return clientRect(node, next.start, next.end);
}

function collectWindow(hit, maxLen) {
  const before = [];
  gatherCJK(hit.node, hit.start, -1, Math.max(0, maxLen - 1), before);
  const after = [];
  gatherCJK(hit.node, hit.end, 1, Math.max(0, maxLen - 1), after);
  const chars = [...before.reverse(), String.fromCodePoint(hit.cp), ...after];
  return { text: chars.join(""), index: before.length };
}

function collectNearby(hit, radius) {
  const before = [];
  gatherRaw(hit.node, hit.start, -1, radius, before);
  const after = [];
  gatherRaw(hit.node, hit.end, 1, radius, after);
  return `${before.reverse().join("")}${String.fromCodePoint(hit.cp)}${after.join("")}`;
}

function gatherCJK(node, unitPos, dir, limit, out) {
  let current = node;
  let pos = unitPos;
  while (current && out.length < limit) {
    if (current.nodeType === 3) {
      const text = current.textContent || "";
      if (dir < 0) {
        while (out.length < limit && pos > 0) {
          const prev = previousCodePoint(text, pos);
          if (!prev) break;
          if (isIgnorableCodePoint(prev.cp)) {
            pos = prev.start;
            continue;
          }
          if (!isCJKIdeograph(prev.cp)) return;
          out.push(String.fromCodePoint(prev.cp));
          pos = prev.start;
        }
      } else {
        while (out.length < limit && pos < text.length) {
          const next = codePointAt(text, pos);
          if (!next) break;
          if (isIgnorableCodePoint(next.cp)) {
            pos = next.end;
            continue;
          }
          if (!isCJKIdeograph(next.cp)) return;
          out.push(String.fromCodePoint(next.cp));
          pos = next.end;
        }
      }
    }
    const nextNode = adjacentText(current, dir);
    if (!nextNode) return;
    current = nextNode;
    pos = dir < 0 ? (current.textContent || "").length : 0;
  }
}

function gatherRaw(node, unitPos, dir, limit, out) {
  let current = node;
  let pos = unitPos;
  while (current && out.length < limit) {
    if (current.nodeType === 3) {
      const text = current.textContent || "";
      if (dir < 0) {
        while (out.length < limit && pos > 0) {
          const prev = previousCodePoint(text, pos);
          if (!prev) break;
          if (!isIgnorableCodePoint(prev.cp)) out.push(String.fromCodePoint(prev.cp));
          pos = prev.start;
        }
      } else {
        while (out.length < limit && pos < text.length) {
          const next = codePointAt(text, pos);
          if (!next) break;
          if (!isIgnorableCodePoint(next.cp)) out.push(String.fromCodePoint(next.cp));
          pos = next.end;
        }
      }
    }
    const nextNode = adjacentText(current, dir);
    if (!nextNode) return;
    current = nextNode;
    pos = dir < 0 ? (current.textContent || "").length : 0;
  }
}

function adjacentText(start, dir) {
  let node = start;
  const root = document.documentElement;
  while (node && node !== root) {
    let sibling = dir > 0 ? node.nextSibling : node.previousSibling;
    while (sibling) {
      const found = firstText(sibling, dir);
      if (found === BLOCK) return null;
      if (found) return found;
      sibling = dir > 0 ? sibling.nextSibling : sibling.previousSibling;
    }
    node = node.parentNode;
  }
  return null;
}

function firstText(node, dir) {
  if (!node) return null;
  if (node.nodeType === 3) return node.textContent?.length ? node : null;
  if (node.nodeType !== 1) return null;
  if (skipElement(node)) return null;
  if (isBlockElement(node)) return BLOCK;
  const kids = [...node.childNodes];
  if (dir < 0) kids.reverse();
  for (const kid of kids) {
    const found = firstText(kid, dir);
    if (found === BLOCK) return BLOCK;
    if (found) return found;
  }
  return null;
}
