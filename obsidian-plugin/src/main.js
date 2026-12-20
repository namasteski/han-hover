import { Plugin, PluginSettingTab, Setting } from "obsidian";
import { cardCSS } from "../../src/lib/card-css.js";
import { paragraph, renderCard } from "../../src/lib/card-render.js";
import { isCJKIdeograph } from "../../src/lib/cjk.js";
import { closeOnLeaveNotice, cardAcceptsPointer, decideHover } from "../../src/lib/hover-dismiss.js";
import {
  clientRect,
  collectNearby,
  collectWindow,
  hitTest,
  insideSkip,
  keepClearFor,
  writingModeOf,
} from "../../src/lib/hit.js";
import { placePopup } from "../../src/lib/place.js";
import { DEFAULT_MODE, modeLabel, nextMode, normalizeMode } from "../../src/lib/mode.js";
import { collectOpenWindows, createWindowRegistry } from "./windows.js";

const DEFAULT_SETTINGS = {
  enabled: true,
  closeOnLeave: false,
  mode: DEFAULT_MODE,
};

export default class HanHoverPlugin extends Plugin {
  settings = { ...DEFAULT_SETTINGS };
  statusEl = null;
  windows = createWindowRegistry();
  active = null;
  worker = null;
  ready = null;
  about = {};
  maxLen = 8;
  requests = new Map();
  requestId = 0;
  enabled = true;
  closeOnLeave = false;
  mode = DEFAULT_MODE;
  loading = false;
  dictReady = false;
  noticeTimer = 0;

  async onload() {
    await this.loadSettings();
    this.enabled = this.settings.enabled !== false;
    this.closeOnLeave = this.settings.closeOnLeave === true;
    this.mode = normalizeMode(this.settings.mode);
    this.statusEl = this.addStatusBarItem();
    this.statusEl.addClass("han-hover-status");
    this.statusEl.setAttr("aria-label", "Turn Han Hover on or off");
    this.statusEl.addEventListener("click", () => this.toggleEnabled());
    this.paintStatus();

    this.addCommand({
      id: "toggle-enabled",
      name: "Turn Han Hover on or off",
      hotkeys: [{ modifiers: ["Alt"], key: "Z" }],
      callback: () => this.toggleEnabled(),
    });
    this.addCommand({
      id: "toggle-close-on-leave",
      name: "Turn close-on-leave on or off",
      hotkeys: [{ modifiers: ["Alt"], key: "X" }],
      callback: () => this.toggleCloseOnLeave(),
    });
    this.addCommand({
      id: "toggle-classical-modern",
      name: "Switch between Classical and Modern Chinese",
      callback: () => this.toggleMode(),
    });
    this.addSettingTab(new HanHoverSettingTab(this.app, this));

    this.registerEvent(this.app.workspace.on("window-open", (_workspaceWindow, win) => {
      this.attachWindow(win);
    }));
    this.registerEvent(this.app.workspace.on("window-close", (_workspaceWindow, win) => {
      this.detachWindow(win);
    }));
    this.app.workspace.onLayoutReady(() => this.attachOpenWindows());
    this.attachOpenWindows();
  }

  onunload() {
    this.worker?.terminate();
    this.windows.clear();
    this.active = null;
  }

  attachOpenWindows() {
    for (const win of collectOpenWindows(this.app.workspace, window)) this.attachWindow(win);
  }

  attachWindow(win) {
    if (!win || this.windows.get(win)) return this.windows.get(win);
    const doc = win.document;
    if (!doc?.body) {
      const retry = () => this.attachWindow(win);
      win.addEventListener("DOMContentLoaded", retry, { once: true });
      return null;
    }
    const session = this.createSession(win, doc);
    this.windows.attach(win, session);
    return session;
  }

  detachWindow(win) {
    const session = this.windows.detach(win);
    if (this.active === session) this.active = null;
  }

  createSession(win, doc) {
    const host = doc.createElement("div");
    host.id = "han-hover-root";
    host.style.cssText = "position:fixed;z-index:2147483647;left:0;top:0;display:none;pointer-events:none;margin:0;padding:0;";
    const shadow = host.attachShadow({ mode: "open" });
    const style = doc.createElement("style");
    style.textContent = cardCSS;
    const card = doc.createElement("div");
    card.className = "card";
    shadow.append(style, card);
    doc.body.append(host);

    const session = {
      win,
      doc,
      host,
      card,
      pinned: false,
      hideTimer: 0,
      lastKey: "",
      pendingFrame: 0,
      repositionFrame: 0,
      activeHit: null,
      point: { x: 0, y: 0 },
      destroy: () => {
        win.clearTimeout(session.hideTimer);
        if (session.pendingFrame) win.cancelAnimationFrame(session.pendingFrame);
        if (session.repositionFrame) win.cancelAnimationFrame(session.repositionFrame);
        for (const stop of session.cleanups) stop();
        host.remove();
        doc.getElementById("han-hover-notice")?.remove();
      },
      cleanups: [],
    };

    const listen = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      session.cleanups.push(() => target.removeEventListener(type, handler, options));
    };

    card.addEventListener("mouseenter", () => {
      if (this.closeOnLeave) return;
      session.pinned = true;
      win.clearTimeout(session.hideTimer);
    });
    card.addEventListener("mouseleave", () => {
      session.pinned = false;
      if (this.closeOnLeave) this.hideSession(session);
      else this.scheduleHide(session);
    });

    listen(win, "mousemove", (event) => {
      session.point = { x: event.clientX, y: event.clientY };
      if (session.pendingFrame) return;
      session.pendingFrame = win.requestAnimationFrame(() => {
        session.pendingFrame = 0;
        this.onMove(session, session.point.x, session.point.y);
      });
    }, { capture: true });
    listen(doc, "scroll", () => this.reposition(session), { capture: true });
    listen(win, "resize", () => this.reposition(session));
    listen(doc, "keydown", (event) => {
      if (event.key === "Escape") this.hideSession(session);
    }, { capture: true });

    this.applyCardPointer(session);
    return session;
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    const previousMode = this.mode;
    await this.saveData(this.settings);
    this.enabled = this.settings.enabled !== false;
    this.closeOnLeave = this.settings.closeOnLeave === true;
    this.mode = normalizeMode(this.settings.mode);
    for (const session of this.windows.all()) this.applyCardPointer(session);
    this.paintStatus();
    if (!this.enabled) this.hideAll();
    else if (previousMode !== this.mode && this.active?.activeHit && this.active.host.style.display !== "none") {
      this.showHit(this.active, this.active.activeHit);
    }
  }

  async toggleEnabled() {
    this.settings.enabled = this.settings.enabled === false;
    await this.saveSettings();
  }

  async toggleCloseOnLeave() {
    this.settings.closeOnLeave = this.settings.closeOnLeave !== true;
    await this.saveSettings();
    const session = this.active || this.windows.get(window);
    if (this.closeOnLeave && session) {
      session.pinned = false;
      session.win.clearTimeout(session.hideTimer);
      this.onMove(session, session.point.x, session.point.y);
    }
    this.showNotice(closeOnLeaveNotice(this.closeOnLeave), session);
  }

  async toggleMode() {
    this.settings.mode = nextMode(this.settings.mode);
    await this.saveSettings();
    const session = this.active || this.windows.get(window);
    this.showNotice(modeLabel(this.mode), session);
    if (session?.activeHit && session.host.style.display !== "none") this.showHit(session, session.activeHit);
  }

  paintStatus() {
    if (!this.statusEl) return;
    const on = this.enabled;
    const mode = normalizeMode(this.mode) === "modern" ? "Modern" : "Classical";
    this.statusEl.setText(on ? `Han Hover: ON · ${mode}` : "Han Hover: OFF");
  }

  applyCardPointer(session) {
    if (!session?.card) return;
    const accept = cardAcceptsPointer(this.closeOnLeave);
    session.card.style.pointerEvents = accept ? "auto" : "none";
    session.card.style.userSelect = accept ? "text" : "none";
  }

  showNotice(text, session) {
    const target = session || this.active || this.windows.get(window);
    if (!target) return;
    const { doc, win } = target;
    let note = doc.getElementById("han-hover-notice");
    if (!note) {
      note = doc.createElement("div");
      note.id = "han-hover-notice";
      note.style.cssText = "position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);pointer-events:none;margin:0;padding:8px 12px;border-radius:8px;background:#1c1915;color:#fffdf8;font:14px/1.3 'Segoe UI',sans-serif;";
      doc.body.append(note);
    }
    note.textContent = text;
    note.style.display = "block";
    win.clearTimeout(this.noticeTimer);
    this.noticeTimer = win.setTimeout(() => {
      note.style.display = "none";
    }, 1600);
  }

  inReadingSurface(node) {
    const element = node?.nodeType === 1 ? node : node?.parentElement;
    return !!element?.closest?.(".markdown-reading-view, .markdown-preview-view, .cm-editor, .cm-content, .hover-popover, .popover");
  }

  onMove(session, x, y) {
    if (!this.enabled) return;
    this.active = session;
    const under = session.doc.elementFromPoint(x, y);
    if (under && !this.inReadingSurface(under) && !under.closest?.("#han-hover-root")) {
      const visibleKey = session.host.style.display === "none" ? "" : session.lastKey;
      const decision = decideHover({
        closeOnLeave: this.closeOnLeave,
        pinned: session.pinned && !this.closeOnLeave,
        visibleKey,
        hitKey: "",
      });
      if (decision.type === "hide") {
        if (decision.immediate) this.hideSession(session);
        else this.scheduleHide(session);
      }
      return;
    }
    const hit = hitTest(x, y, session.doc);
    const valid = hit && this.inReadingSurface(hit.node) && isCJKIdeograph(hit.cp) && !insideSkip(hit.node);
    const hitKey = valid ? `${hit.start}:${hit.end}:${hit.cp}:${hit.node.textContent?.length || 0}` : "";
    const visibleKey = session.host.style.display === "none" ? "" : session.lastKey;
    const decision = decideHover({
      closeOnLeave: this.closeOnLeave,
      pinned: session.pinned && !this.closeOnLeave,
      visibleKey,
      hitKey,
    });
    if (decision.type === "stay" || decision.type === "keep") {
      if (decision.type === "keep") session.win.clearTimeout(session.hideTimer);
      return;
    }
    if (decision.type === "hide") {
      if (decision.immediate) this.hideSession(session);
      else this.scheduleHide(session);
      return;
    }
    session.win.clearTimeout(session.hideTimer);
    session.lastKey = hitKey;
    this.showHit(session, hit);
  }

  showHit(session, hit) {
    session.activeHit = hit;
    this.active = session;
    this.ensureDictionary();
    const token = session.lastKey;
    if (!this.dictReady) {
      this.renderLoading(session);
      this.positionCard(session, hit);
    }
    const pending = this.ready;
    if (!pending) return;
    pending.then(() => {
      if (!this.enabled || token !== session.lastKey) return null;
      const windowText = collectWindow(hit, this.maxLen);
      const nearby = collectNearby(hit, 48);
      return this.lookup(windowText.text, windowText.index, nearby);
    }).then((result) => {
      if (!result || !this.enabled || token !== session.lastKey) return;
      renderCard(session.card, result, { about: this.about });
      this.positionCard(session, hit);
    }).catch(() => {
      if (token !== session.lastKey) return;
      session.card.replaceChildren(paragraph("The dictionary could not be loaded.", "loading", session.doc));
      this.positionCard(session, hit);
    });
  }

  renderLoading(session) {
    session.host.style.display = "block";
    session.card.replaceChildren(paragraph("Loading the dictionary…", "loading", session.doc));
  }

  hideSession(session) {
    if (!session) return;
    session.win.clearTimeout(session.hideTimer);
    session.host.style.display = "none";
    session.pinned = false;
    session.lastKey = "";
    session.activeHit = null;
    session.card.style.width = "";
    session.card.style.maxWidth = "";
  }

  hideAll() {
    for (const session of this.windows.all()) this.hideSession(session);
  }

  scheduleHide(session) {
    session.win.clearTimeout(session.hideTimer);
    session.hideTimer = session.win.setTimeout(() => {
      if (!session.pinned) this.hideSession(session);
    }, 280);
  }

  reposition(session) {
    if (!session?.activeHit || session.host.style.display === "none") return;
    if (session.repositionFrame) return;
    session.repositionFrame = session.win.requestAnimationFrame(() => {
      session.repositionFrame = 0;
      if (!session.activeHit || session.host.style.display === "none") return;
      this.positionCard(session, session.activeHit);
    });
  }

  positionCard(session, hit) {
    if (!hit?.node?.isConnected) {
      this.hideSession(session);
      return;
    }
    const rect = clientRect(hit.node, hit.start, hit.end);
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      this.hideSession(session);
      return;
    }
    const keepClear = keepClearFor({ ...hit, rect });
    session.host.style.display = "block";
    session.card.style.width = "";
    session.card.style.maxWidth = "";
    const popup = {
      width: session.card.offsetWidth || 320,
      height: session.card.offsetHeight || 48,
    };
    const placed = placePopup({
      keepClear,
      popup,
      viewport: { width: session.win.innerWidth, height: session.win.innerHeight },
      margin: 8,
      gap: 8,
      writingMode: writingModeOf(hit.node),
      heightAtWidth: (width) => {
        session.card.style.width = `${Math.round(width)}px`;
        session.card.style.maxWidth = `${Math.round(width)}px`;
        return session.card.offsetHeight || popup.height;
      },
    });
    session.card.style.width = `${placed.width}px`;
    session.card.style.maxWidth = `${placed.width}px`;
    session.host.style.left = `${placed.left}px`;
    session.host.style.top = `${placed.top}px`;
  }

  ensureDictionary() {
    if (this.ready || this.loading) return;
    this.loading = true;
    this.dictReady = false;
    this.ready = this.openWorker().then(() => {
      this.dictReady = true;
      return true;
    }).catch((error) => {
      this.ready = null;
      this.loading = false;
      this.dictReady = false;
      throw error;
    });
  }

  async openWorker() {
    const adapter = this.app.vault.adapter;
    const dir = this.manifest.dir;
    const workerSource = await adapter.read(`${dir}/dict-worker.js`);
    const url = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
    const worker = new Worker(url);
    this.worker = worker;
    const ready = new Promise((resolve, reject) => {
      const onMessage = (event) => {
        const message = event.data || {};
        if (message.type === "ready") {
          this.about = message.about || {};
          this.maxLen = message.maxLen || 8;
          resolve();
        } else if (message.type === "error") {
          reject(new Error(message.message || "The dictionary could not be loaded."));
        } else if (message.type === "result") {
          const done = this.requests.get(message.id);
          if (!done) return;
          this.requests.delete(message.id);
          if (message.error) done.reject(new Error(message.error));
          else done.resolve(message);
        }
      };
      worker.addEventListener("message", onMessage);
      worker.addEventListener("error", () => reject(new Error("The dictionary worker failed.")));
    });
    const gzipBytes = await adapter.readBinary(`${dir}/data/dictionary.json.gz`);
    const gzip = gzipBytes instanceof ArrayBuffer ? gzipBytes : gzipBytes.buffer.slice(gzipBytes.byteOffset, gzipBytes.byteOffset + gzipBytes.byteLength);
    worker.postMessage({ type: "load", buffer: gzip }, [gzip]);
    await ready;
    return true;
  }

  lookup(text, index, nearby) {
    const id = ++this.requestId;
    return new Promise((resolve, reject) => {
      this.requests.set(id, {
        resolve: (message) => resolve(message.result),
        reject,
      });
      this.worker.postMessage({ type: "lookup", id, text, index, nearby, mode: this.mode });
    });
  }
}

class HanHoverSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Han Hover" });
    new Setting(containerEl)
      .setName("Dictionary mode")
      .setDesc("Classical prefers older senses. Modern uses the ordinary dictionary.")
      .addDropdown((dropdown) => dropdown
        .addOption("classical", "Classical")
        .addOption("modern", "Modern")
        .setValue(normalizeMode(this.plugin.settings.mode))
        .onChange(async (value) => {
          this.plugin.settings.mode = normalizeMode(value);
          await this.plugin.saveSettings();
        }));
    new Setting(containerEl)
      .setName("Enable Han Hover")
      .setDesc("Show a definition card when the pointer rests on a Chinese character.")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.enabled !== false)
        .onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
        }));
    new Setting(containerEl)
      .setName("Close when pointer leaves")
      .setDesc("Keep the card open so the text can be copied, or close it as soon as the pointer leaves.")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.closeOnLeave === true)
        .onChange(async (value) => {
          this.plugin.settings.closeOnLeave = value;
          await this.plugin.saveSettings();
        }));
    containerEl.createEl("p", {
      text: "Alt+Z toggles Han Hover. Alt+X toggles close-on-leave. Change these in Settings → Hotkeys.",
    });
  }
}
