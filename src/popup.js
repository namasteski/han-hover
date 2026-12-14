import {
  DEFAULT_CLOSE_SHORTCUT,
  DEFAULT_SHORTCUT,
  comboFromEvent,
  formatCombo,
  isModifierOnly,
  validateShortcut,
} from "./lib/shortcut.js";

const status = document.getElementById("status");
const toggle = document.getElementById("toggle");
const closeOnLeaveInput = document.getElementById("close-on-leave");
const commandNote = document.getElementById("command-note");

const fields = {
  toggle: {
    button: document.getElementById("recorder"),
    message: document.getElementById("shortcut-message"),
    confirm: document.getElementById("confirm-row"),
    use: document.getElementById("confirm-save"),
    choose: document.getElementById("confirm-cancel"),
    storageKey: "shortcut",
    purpose: "toggle",
    otherName: "close-on-leave shortcut",
    empty: "Click and press keys",
    removed: "On/off shortcut removed. The address-bar command still works from brave://extensions/shortcuts.",
  },
  close: {
    button: document.getElementById("close-recorder"),
    message: document.getElementById("close-message"),
    confirm: document.getElementById("close-confirm"),
    use: document.getElementById("close-use"),
    choose: document.getElementById("close-other"),
    storageKey: "closeShortcut",
    purpose: "close",
    otherName: "on/off shortcut",
    empty: "Click and press keys",
    removed: "Close-on-leave shortcut removed. The address-bar command still works from brave://extensions/shortcuts.",
  },
};

let saved = { toggle: DEFAULT_SHORTCUT, close: DEFAULT_CLOSE_SHORTCUT };
let commands = [];
let listening = null;
let pending = null;

function renderEnabled(enabled) {
  const on = enabled !== false;
  status.textContent = on ? "Hover dictionary is on" : "Hover dictionary is off";
  toggle.textContent = on ? "Turn off" : "Turn on";
  toggle.classList.toggle("off", !on);
  toggle.setAttribute("aria-checked", on ? "true" : "false");
}

function showCombo(which, shortcut) {
  fields[which].button.textContent = shortcut?.code ? formatCombo(shortcut) : fields[which].empty;
}

function setMessage(which, text, kind) {
  const node = fields[which].message;
  node.textContent = text || "";
  node.className = `message ${kind || ""}`.trim();
}

function hideConfirm(which) {
  fields[which].confirm.hidden = true;
}

chrome.storage.sync.get({
  enabled: true,
  shortcut: DEFAULT_SHORTCUT,
  closeOnLeave: false,
  closeShortcut: DEFAULT_CLOSE_SHORTCUT,
}, (stored) => {
  renderEnabled(stored.enabled);
  closeOnLeaveInput.checked = stored.closeOnLeave === true;
  saved.toggle = stored.shortcut || null;
  saved.close = stored.closeShortcut || null;
  showCombo("toggle", saved.toggle);
  showCombo("close", saved.close);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "sync") return;
  if (changes.enabled) renderEnabled(changes.enabled.newValue);
  if (changes.closeOnLeave) closeOnLeaveInput.checked = changes.closeOnLeave.newValue === true;
  if (changes.shortcut) {
    saved.toggle = changes.shortcut.newValue || null;
    if (listening !== "toggle") showCombo("toggle", saved.toggle);
  }
  if (changes.closeShortcut) {
    saved.close = changes.closeShortcut.newValue || null;
    if (listening !== "close") showCombo("close", saved.close);
  }
});

chrome.commands.getAll().then((list) => {
  commands = list || [];
}).catch(() => {});

toggle.addEventListener("click", () => {
  chrome.storage.sync.get({ enabled: true }, ({ enabled }) => {
    const next = enabled === false;
    chrome.storage.sync.set({ enabled: next });
    renderEnabled(next);
  });
});

closeOnLeaveInput.addEventListener("change", () => {
  chrome.storage.sync.set({ closeOnLeave: closeOnLeaveInput.checked });
});

function otherShortcut(which) {
  return which === "toggle" ? saved.close : saved.toggle;
}

function stopListening() {
  listening = false;
  fields.toggle.button.classList.remove("recording");
  fields.close.button.classList.remove("recording");
  chrome.storage.sync.set({ recordingUntil: 0 });
}

function startListening(which) {
  listening = which;
  pending = null;
  hideConfirm("toggle");
  hideConfirm("close");
  for (const name of ["toggle", "close"]) {
    fields[name].button.classList.toggle("recording", name === which);
    if (name !== which) showCombo(name, saved[name]);
  }
  fields[which].button.textContent = "Press the keys you want";
  setMessage(which, "Press Esc to keep the shortcut already saved. Press Backspace to remove it.", "");
  chrome.storage.sync.set({ recordingUntil: Date.now() + 60000 });
}

fields.toggle.button.addEventListener("click", () => startListening("toggle"));
fields.close.button.addEventListener("click", () => startListening("close"));

window.addEventListener("keydown", (event) => {
  if (!listening) return;
  const which = listening;
  event.preventDefault();
  event.stopPropagation();
  if (isModifierOnly(event)) return;
  if (event.key === "Escape") {
    stopListening();
    showCombo(which, saved[which]);
    setMessage(which, saved[which]?.code ? `Kept ${formatCombo(saved[which])}.` : "No shortcut saved.", "");
    return;
  }
  if (event.key === "Backspace") {
    stopListening();
    saved[which] = null;
    chrome.storage.sync.set({ [fields[which].storageKey]: null });
    showCombo(which, null);
    setMessage(which, fields[which].removed, "ok");
    return;
  }
  const combo = comboFromEvent(event);
  const result = validateShortcut(combo, {
    commands,
    purpose: fields[which].purpose,
    otherShortcut: otherShortcut(which),
    otherName: fields[which].otherName,
  });
  if (result.status === "reject") {
    setMessage(which, result.message, "bad");
    return;
  }
  if (result.status === "warn") {
    pending = { which, combo };
    listening = null;
    fields[which].button.classList.remove("recording");
    showCombo(which, combo);
    fields[which].use.textContent = result.useLabel;
    fields[which].choose.textContent = result.chooseLabel;
    fields[which].confirm.hidden = false;
    setMessage(which, result.message, "warn");
    chrome.storage.sync.set({ recordingUntil: Date.now() + 60000 });
    return;
  }
  save(which, combo, result.message);
}, true);

function save(which, combo, text) {
  pending = null;
  hideConfirm(which);
  stopListening();
  saved[which] = combo;
  chrome.storage.sync.set({ [fields[which].storageKey]: combo });
  showCombo(which, combo);
  setMessage(which, text, "ok");
}

fields.toggle.use.addEventListener("click", () => {
  if (pending?.which !== "toggle") return;
  const display = formatCombo(pending.combo);
  save("toggle", pending.combo, `${display} is available and saved.`);
});
fields.close.use.addEventListener("click", () => {
  if (pending?.which !== "close") return;
  const display = formatCombo(pending.combo);
  save("close", pending.combo, `${display} is available and saved.`);
});

function chooseAnother(which) {
  pending = null;
  hideConfirm(which);
  startListening(which);
}

fields.toggle.choose.addEventListener("click", () => chooseAnother("toggle"));
fields.close.choose.addEventListener("click", () => chooseAnother("close"));

window.addEventListener("pagehide", () => {
  chrome.storage.sync.set({ recordingUntil: 0 });
});
