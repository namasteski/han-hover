import { DEFAULT_SHORTCUT, TOGGLE_COMMAND } from "./lib/shortcut.js";
import { createToggleGate, nextEnabled } from "./lib/toggle.js";

const allowToggle = createToggleGate(250);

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
    chrome.storage.sync.get(["enabled", "shortcut"], (sync) => {
      const patch = {};
      if (!Object.prototype.hasOwnProperty.call(sync, "enabled")) {
        patch.enabled = local.enabled !== false;
      }
      if (!Object.prototype.hasOwnProperty.call(sync, "shortcut")) {
        patch.shortcut = DEFAULT_SHORTCUT;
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

chrome.commands.onCommand.addListener((command) => {
  if (command === TOGGLE_COMMAND) toggleFromUser();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "toggle-han-hover") {
    toggleFromUser();
    sendResponse({ ok: true });
  }
});
