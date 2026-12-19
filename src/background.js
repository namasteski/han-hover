import { DEFAULT_MODE, normalizeMode } from "./lib/mode.js";
import {
  CLOSE_COMMAND,
  DEFAULT_CLOSE_SHORTCUT,
  DEFAULT_SHORTCUT,
  OLD_DEFAULT_CLOSE_SHORTCUT,
  OLD_DEFAULT_SHORTCUT,
  TOGGLE_COMMAND,
  migrateShortcut,
} from "./lib/shortcut.js";
import { nextCloseOnLeave } from "./lib/hover-dismiss.js";
import { createToggleGate, nextEnabled } from "./lib/toggle.js";

const allowToggle = createToggleGate(250);
const allowClose = createToggleGate(250);

function paint(enabled) {
  const on = enabled !== false;
  chrome.action.setBadgeText({ text: on ? "ON" : "OFF" });
  chrome.action.setBadgeBackgroundColor({ color: on ? "#1B7F4E" : "#6B6560" });
  chrome.action.setTitle({
    title: on
      ? "Han Hover is on. Click the icon for the switch and the shortcut."
      : "Han Hover is off. Click the icon for the switch and the shortcut.",
  });
}

function ensureSettings() {
  chrome.storage.local.get("enabled", (local) => {
    chrome.storage.sync.get(["enabled", "shortcut", "closeShortcut"], (sync) => {
      const patch = {};
      if (!Object.prototype.hasOwnProperty.call(sync, "enabled")) {
        patch.enabled = local.enabled !== false;
      }
      if (!Object.prototype.hasOwnProperty.call(sync, "shortcut")) {
        patch.shortcut = DEFAULT_SHORTCUT;
      } else {
        const migrated = migrateShortcut(sync.shortcut, OLD_DEFAULT_SHORTCUT, DEFAULT_SHORTCUT);
        if (migrated !== sync.shortcut) patch.shortcut = migrated;
      }
      if (!Object.prototype.hasOwnProperty.call(sync, "closeShortcut")) {
        patch.closeShortcut = DEFAULT_CLOSE_SHORTCUT;
      } else {
        const migrated = migrateShortcut(sync.closeShortcut, OLD_DEFAULT_CLOSE_SHORTCUT, DEFAULT_CLOSE_SHORTCUT);
        if (migrated !== sync.closeShortcut) patch.closeShortcut = migrated;
      }
      if (!Object.prototype.hasOwnProperty.call(sync, "mode")) {
        patch.mode = DEFAULT_MODE;
      } else if (normalizeMode(sync.mode) !== sync.mode) {
        patch.mode = normalizeMode(sync.mode);
      }
      const enabled = Object.prototype.hasOwnProperty.call(patch, "enabled") ? patch.enabled : sync.enabled;
      if (Object.keys(patch).length) chrome.storage.sync.set(patch);
      paint(enabled);
    });
  });
}

chrome.runtime.onInstalled.addListener(ensureSettings);
chrome.runtime.onStartup.addListener(ensureSettings);
ensureSettings();

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.enabled) paint(changes.enabled.newValue);
});

function toggleFromUser() {
  if (!allowToggle()) return;
  chrome.storage.sync.get({ enabled: true, recordingUntil: 0 }, ({ enabled, recordingUntil }) => {
    if (recordingUntil > Date.now()) return;
    chrome.storage.sync.set({ enabled: nextEnabled(enabled) });
  });
}

function toggleCloseFromUser() {
  if (!allowClose()) return;
  chrome.storage.sync.get({ closeOnLeave: false, recordingUntil: 0 }, ({ closeOnLeave, recordingUntil }) => {
    if (recordingUntil > Date.now()) return;
    const next = nextCloseOnLeave(closeOnLeave);
    chrome.storage.sync.set({ closeOnLeave: next, closeNoticeAt: Date.now() });
  });
}

chrome.commands.onCommand.addListener((command) => {
  if (command === TOGGLE_COMMAND) toggleFromUser();
  if (command === CLOSE_COMMAND) toggleCloseFromUser();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "toggle-han-hover") toggleFromUser();
  if (message?.type === "toggle-close-on-leave") toggleCloseFromUser();
  if (message?.type === "toggle-han-hover" || message?.type === "toggle-close-on-leave") {
    sendResponse({ ok: true });
  }
});
