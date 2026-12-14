import {
  DEFAULT_SHORTCUT,
  comboFromEvent,
  formatCombo,
  isModifierOnly,
  validateShortcut,
} from "./lib/shortcut.js";

const status = document.getElementById("status");
const toggle = document.getElementById("toggle");
const recorder = document.getElementById("recorder");
const message = document.getElementById("shortcut-message");
const confirmRow = document.getElementById("confirm-row");
const confirmSave = document.getElementById("confirm-save");
const confirmCancel = document.getElementById("confirm-cancel");
const commandNote = document.getElementById("command-note");
const closeOnLeave = document.getElementById("close-on-leave");

let recording = false;
let pending = null;
let commands = [];

function renderEnabled(enabled) {
  const on = enabled !== false;
  status.textContent = on ? "Hover dictionary is on" : "Hover dictionary is off";
  toggle.textContent = on ? "On" : "Off";
  toggle.classList.toggle("off", !on);
  toggle.setAttribute("aria-checked", on ? "true" : "false");
}

function showShortcut(shortcut) {
  recorder.textContent = shortcut?.code ? formatCombo(shortcut) : "Click and press keys";
}

function setMessage(text, kind) {
  message.textContent = text || "";
  message.className = `message ${kind || ""}`.trim();
}

chrome.storage.sync.get({ enabled: true, shortcut: DEFAULT_SHORTCUT, closeOnLeave: false }, (stored) => {
  renderEnabled(stored.enabled);
  showShortcut(stored.shortcut);
  closeOnLeave.checked = stored.closeOnLeave === true;
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync") return;
  if (changes.enabled) renderEnabled(changes.enabled.newValue);
  if (changes.closeOnLeave) closeOnLeave.checked = changes.closeOnLeave.newValue === true;
});

closeOnLeave.addEventListener("change", () => {
  chrome.storage.sync.set({ closeOnLeave: closeOnLeave.checked });
});

chrome.commands.getAll().then((list) => {
  commands = list || [];
  const toggleCommand = commands.find((command) => command.name === "toggle-enabled");
  const current = toggleCommand?.shortcut || "Alt+Shift+H";
  commandNote.textContent = `${current} is the browser command, so it still works when the address bar is focused. In Brave, open brave://extensions/shortcuts to change that command. The suggested default is Alt+Shift+H.`;
}).catch(() => {});

toggle.addEventListener("click", () => {
  chrome.storage.sync.get({ enabled: true }, ({ enabled }) => {
    const next = enabled === false;
    chrome.storage.sync.set({ enabled: next });
    renderEnabled(next);
  });
});

function stopRecording() {
  recording = false;
  recorder.classList.remove("recording");
  chrome.storage.sync.set({ recordingUntil: 0 });
}

function startRecording() {
  recording = true;
  pending = null;
  confirmRow.hidden = true;
  recorder.classList.add("recording");
  recorder.textContent = "Press a key combination…";
  setMessage("Esc cancels. Backspace clears.", "");
  chrome.storage.sync.set({ recordingUntil: Date.now() + 60000 });
}

recorder.addEventListener("click", () => {
  if (recording) return;
  startRecording();
});

window.addEventListener("keydown", (event) => {
  if (!recording) return;
  event.preventDefault();
  event.stopPropagation();
  if (isModifierOnly(event)) return;
  if (event.key === "Escape") {
    chrome.storage.sync.get({ shortcut: DEFAULT_SHORTCUT }, ({ shortcut }) => {
      stopRecording();
      showShortcut(shortcut);
      setMessage("Cancelled.", "");
    });
    return;
  }
  if (event.key === "Backspace") {
    stopRecording();
    chrome.storage.sync.set({ shortcut: null });
    showShortcut(null);
    setMessage("Shortcut cleared. The browser command still works from brave://extensions/shortcuts.", "ok");
    return;
  }
  const combo = comboFromEvent(event);
  const result = validateShortcut(combo, { commands });
  if (result.status === "reject") {
    setMessage(result.message, "bad");
    return;
  }
  if (result.status === "warn") {
    pending = combo;
    stopRecording();
    showShortcut(combo);
    setMessage(result.message, "warn");
    confirmRow.hidden = false;
    return;
  }
  save(combo, result.message);
}, true);

function save(combo, text) {
  pending = null;
  confirmRow.hidden = true;
  stopRecording();
  chrome.storage.sync.set({ shortcut: combo });
  showShortcut(combo);
  setMessage(text, "ok");
}

confirmSave.addEventListener("click", () => {
  if (!pending) return;
  const display = formatCombo(pending);
  save(pending, `${display} is available and saved.`);
});

confirmCancel.addEventListener("click", () => {
  pending = null;
  confirmRow.hidden = true;
  chrome.storage.sync.get({ shortcut: DEFAULT_SHORTCUT }, ({ shortcut }) => {
    showShortcut(shortcut);
    setMessage("", "");
  });
});

window.addEventListener("pagehide", () => {
  chrome.storage.sync.set({ recordingUntil: 0 });
});
