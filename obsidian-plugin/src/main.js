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

const DEFAULT_SETTINGS = {
  enabled: true,
  closeOnLeave: false,
  mode: DEFAULT_MODE,
};

export default class HanHoverPlugin extends Plugin {
  settings = { ...DEFAULT_SETTINGS };
  statusEl = null;
  host = null;
  card = null;
  worker = null;
  ready = null;
  about = {};
  maxLen = 8;
  requests = new Map();
  requestId = 0;
  enabled = true;
  closeOnLeave = false;
  mode = DEFAULT_MODE;
  pinned = false;
  hideTimer = 0;
  lastKey = "";
  pendingFrame = 0;
  repositionFrame = 0;
  activeHit = null;
  point = { x: 0, y: 0 };
  loading = false;
  dictReady = false;
  noticeTimer = 0;

  async onload() {
    await this.loadSettings();
    this.enabled = this.settings.enabled !== false;
    this.closeOnLeave = this.settings.closeOnLeave === true;
    this.mode = normalizeMode(this.settings.mode);
    this.mountCard();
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

    this.registerDomEvent(window, "mousemove", (event) => {
      this.point = { x: event.clientX, y: event.clientY };
      if (this.pendingFrame) return;
      this.pendingFrame = window.requestAnimationFrame(() => {
        this.pendingFrame = 0;
        this.onMove(this.point.x, this.point.y);
      });
    }, { capture: true });
    this.registerDomEvent(document, "scroll", () => this.reposition(), { capture: true });
    this.registerDomEvent(window, "resize", () => this.reposition());
    this.registerDomEvent(document, "keydown", (event) => {
      if (event.key === "Escape") this.hide();
    }, { capture: true });
  }

  onunload() {
    this.worker?.terminate();
    this.host?.remove();
    document.getElementById("han-hover-notice")?.remove();
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.enabled = this.settings.enabled !== false;
    this.closeOnLeave = this.settings.closeOnLeave === true;
    this.mode = normalizeMode(this.settings.mode);
    this.applyCardPointer();
    this.paintStatus();
    if (!this.enabled) this.hide();
  }

  async toggleEnabled() {
    this.settings.enabled = this.settings.enabled === false;
    await this.saveSettings();
  }

  async toggleCloseOnLeave() {
    this.settings.closeOnLeave = this.settings.closeOnLeave !== true;
    await this.saveSettings();
    if (this.closeOnLeave) {
      this.pinned = false;
      window.clearTimeout(this.hideTimer);
      this.onMove(this.point.x, this.point.y);
    }
    this.showCloseNotice(this.closeOnLeave);
  }

  async toggleMode() {
    this.settings.mode = nextMode(this.settings.mode);
    await this.saveSettings();
    this.showModeNotice(this.mode);
    if (this.activeHit && this.host.style.display !== "none") this.showHit(this.activeHit);
  }

  paintStatus() {
    if (!this.statusEl) return;
    const on = this.enabled;
    const mode = normalizeMode(this.mode) === "modern" ? "Modern" : "Classical";
    this.statusEl.setText(on ? `Han Hover: ON · ${mode}` : "Han Hover: OFF");
  }

  mountCard() {
    const host = document.createElement("div");
    host.id = "han-hover-root";
    host.style.cssText = "position:fixed;z-index:2147483647;left:0;top:0;display:none;pointer-events:none;margin:0;padding:0;";
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = cardCSS;
    const card = document.createElement("div");
    card.className = "card";
    shadow.append(style, card);
    document.body.append(host);
    card.addEventListener("mouseenter", () => {
      if (this.closeOnLeave) return;
      this.pinned = true;
      window.clearTimeout(this.hideTimer);
    });
    card.addEventListener("mouseleave", () => {
      this.pinned = false;
      if (this.closeOnLeave) this.hide();
      else this.scheduleHide();
    });
    this.host = host;
    this.card = card;
    this.applyCardPointer();
  }

  applyCardPointer() {
    const accept = cardAcceptsPointer(this.closeOnLeave);
    this.card.style.pointerEvents = accept ? "auto" : "none";
    this.card.style.userSelect = accept ? "text" : "none";
  }

  showCloseNotice(on) {
    let note = document.getElementById("han-hover-notice");
    if (!note) {
      note = document.createElement("div");
      note.id = "han-hover-notice";
      note.style.cssText = "position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);pointer-events:none;margin:0;padding:8px 12px;border-radius:8px;background:#1c1915;color:#fffdf8;font:14px/1.3 'Segoe UI',sans-serif;";
      document.body.append(note);
    }
    note.textContent = closeOnLeaveNotice(on);
    note.style.display = "block";
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      note.style.display = "none";
    }, 1600);
  }

  showModeNotice(mode) {
    let note = document.getElementById("han-hover-notice");
    if (!note) {
      note = document.createElement("div");
      note.id = "han-hover-notice";
      note.style.cssText = "position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);pointer-events:none;margin:0;padding:8px 12px;border-radius:8px;background:#1c1915;color:#fffdf8;font:14px/1.3 'Segoe UI',sans-serif;";
      document.body.append(note);
    }
    note.textContent = modeLabel(mode);
    note.style.display = "block";
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => {
      note.style.display = "none";
    }, 1600);
  }

  inReadingSurface(node) {
    const element = node?.nodeType === 1 ? node : node?.parentElement;
    return !!element?.closest?.(".markdown-reading-view, .markdown-preview-view, .cm-editor, .cm-content, .hover-popover, .popover");
  }

  onMove(x, y) {
    if (!this.enabled) return;
    const under = document.elementFromPoint(x, y);
    if (under && !this.inReadingSurface(under) && !under.closest?.("#han-hover-root")) {
      const visibleKey = this.host.style.display === "none" ? "" : this.lastKey;
      const decision = decideHover({
        closeOnLeave: this.closeOnLeave,
        pinned: this.pinned && !this.closeOnLeave,
        visibleKey,
        hitKey: "",
      });
      if (decision.type === "hide") {
        if (decision.immediate) this.hide();
        else this.scheduleHide();
      }
      return;
    }
    const hit = hitTest(x, y);
    const valid = hit && this.inReadingSurface(hit.node) && isCJKIdeograph(hit.cp) && !insideSkip(hit.node);
    const hitKey = valid ? `${hit.start}:${hit.end}:${hit.cp}:${hit.node.textContent?.length || 0}` : "";
    const visibleKey = this.host.style.display === "none" ? "" : this.lastKey;
    const decision = decideHover({
      closeOnLeave: this.closeOnLeave,
      pinned: this.pinned && !this.closeOnLeave,
      visibleKey,
      hitKey,
    });
    if (decision.type === "stay" || decision.type === "keep") {
      if (decision.type === "keep") window.clearTimeout(this.hideTimer);
      return;
    }
    if (decision.type === "hide") {
      if (decision.immediate) this.hide();
      else this.scheduleHide();
      return;
    }
    window.clearTimeout(this.hideTimer);
    this.lastKey = hitKey;
    this.showHit(hit);
  }

  showHit(hit) {
    this.activeHit = hit;
    this.ensureDictionary();
    const token = this.lastKey;
    if (!this.dictReady) {
      this.renderLoading();
      this.positionCard(hit);
    }
    const pending = this.ready;
    if (!pending) return;
    pending.then(() => {
      if (!this.enabled || token !== this.lastKey) return null;
      const windowText = collectWindow(hit, this.maxLen);
      const nearby = collectNearby(hit, 48);
      return this.lookup(windowText.text, windowText.index, nearby);
    }).then((result) => {
      if (!result || !this.enabled || token !== this.lastKey) return;
      renderCard(this.card, result, { about: this.about });
      this.positionCard(hit);
    }).catch(() => {
      if (token !== this.lastKey) return;
      this.card.replaceChildren(paragraph("The dictionary could not be loaded.", "loading"));
      this.positionCard(hit);
    });
  }

  renderLoading() {
    this.host.style.display = "block";
    this.card.replaceChildren(paragraph("Loading the dictionary…", "loading"));
  }

  hide() {
    window.clearTimeout(this.hideTimer);
    this.host.style.display = "none";
    this.pinned = false;
    this.lastKey = "";
    this.activeHit = null;
    this.card.style.width = "";
    this.card.style.maxWidth = "";
  }

  scheduleHide() {
    window.clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => {
      if (!this.pinned) this.hide();
    }, 280);
  }

  reposition() {
    if (!this.activeHit || this.host.style.display === "none") return;
    if (this.repositionFrame) return;
    this.repositionFrame = window.requestAnimationFrame(() => {
      this.repositionFrame = 0;
      if (!this.activeHit || this.host.style.display === "none") return;
      this.positionCard(this.activeHit);
    });
  }

  positionCard(hit) {
    if (!hit?.node?.isConnected) {
      this.hide();
      return;
    }
    const rect = clientRect(hit.node, hit.start, hit.end);
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      this.hide();
      return;
    }
    const keepClear = keepClearFor({ ...hit, rect });
    this.host.style.display = "block";
    this.card.style.width = "";
    this.card.style.maxWidth = "";
    const popup = {
      width: this.card.offsetWidth || 320,
      height: this.card.offsetHeight || 48,
    };
    const placed = placePopup({
      keepClear,
      popup,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      margin: 8,
      gap: 8,
      writingMode: writingModeOf(hit.node),
      heightAtWidth: (width) => {
        this.card.style.width = `${Math.round(width)}px`;
        this.card.style.maxWidth = `${Math.round(width)}px`;
        return this.card.offsetHeight || popup.height;
      },
    });
    this.card.style.width = `${placed.width}px`;
    this.card.style.maxWidth = `${placed.width}px`;
    this.host.style.left = `${placed.left}px`;
    this.host.style.top = `${placed.top}px`;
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
      .setName("Turn Han Hover on")
      .setDesc("When this is off, no definition card appears in any note.")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.enabled !== false)
        .onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
        }));
    new Setting(containerEl)
      .setName("Chinese reading mode")
      .setDesc("Classical is the default. It keeps older senses and leaves out modern slang. Modern shows the ordinary dictionary and folds the classical dictionaries away.")
      .addDropdown((dropdown) => dropdown
        .addOption("classical", "Classical")
        .addOption("modern", "Modern")
        .setValue(normalizeMode(this.plugin.settings.mode))
        .onChange(async (value) => {
          this.plugin.settings.mode = normalizeMode(value);
          await this.plugin.saveSettings();
        }));
    new Setting(containerEl)
      .setName("Close the card when the pointer leaves the character")
      .setDesc("Off: you can move onto the card and copy the text. On: the card closes as soon as the pointer leaves the character, and the text cannot be selected.")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.closeOnLeave === true)
        .onChange(async (value) => {
          this.plugin.settings.closeOnLeave = value;
          await this.plugin.saveSettings();
        }));
    containerEl.createEl("p", {
      text: "Hotkeys: Alt+Z turns Han Hover on or off. Alt+X turns close-on-leave on or off. Switch between Classical and Modern Chinese from the command palette. Change hotkeys in Settings → Hotkeys.",
    });
  }
}
