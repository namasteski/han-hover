import assert from "node:assert/strict";
import test from "node:test";
import { formatCombo, sameCombo, validateShortcut } from "../src/lib/shortcut.js";
import { createToggleGate, nextEnabled } from "../src/lib/toggle.js";

function press(code, modifiers = {}) {
  const letter = /^Key([A-Z])$/.exec(code);
  return {
    code,
    key: letter ? letter[1].toLowerCase() : code,
    ctrl: !!modifiers.ctrl,
    alt: !!modifiers.alt,
    shift: !!modifiers.shift,
    meta: !!modifiers.meta,
  };
}

test("rejects a browser shortcut and names what it does", () => {
  const result = validateShortcut(press("KeyT", { ctrl: true }));
  assert.equal(result.status, "reject");
  assert.equal(result.display, "Ctrl+T");
  assert.equal(result.message, "Ctrl+T is used by the browser (new tab), pick another.");
});

test("rejects other reserved browser and Windows shortcuts", () => {
  const cases = [
    [press("KeyW", { ctrl: true }), "Ctrl+W", "close tab"],
    [press("KeyN", { ctrl: true, shift: true }), "Ctrl+Shift+N", "private window"],
    [press("Tab", { ctrl: true }), "Ctrl+Tab", "next tab"],
    [press("Digit1", { ctrl: true }), "Ctrl+1", "switch to a tab"],
    [press("F5"), "F5", "reload"],
    [press("F11"), "F11", "full screen"],
    [press("F12"), "F12", "developer tools"],
    [press("F4", { alt: true }), "Alt+F4", "close window"],
    [press("Tab", { alt: true }), "Alt+Tab", "switch windows"],
    [press("ArrowLeft", { alt: true }), "Alt+Left", "back"],
    [press("KeyD", { alt: true }), "Alt+D", "address bar"],
    [press("Delete", { ctrl: true, shift: true }), "Ctrl+Shift+Delete", "clear browsing data"],
  ];
  for (const [combo, display, reason] of cases) {
    const result = validateShortcut(combo);
    assert.equal(result.status, "reject", display);
    assert.equal(result.display, display);
    assert.match(result.message, new RegExp(reason));
  }
});

test("rejects the Windows key", () => {
  const result = validateShortcut(press("KeyE", { meta: true }));
  assert.equal(result.status, "reject");
  assert.equal(result.display, "Win+E");
  assert.match(result.message, /Windows/);
});

test("rejects a bare letter and a Shift-only combo", () => {
  const bare = validateShortcut(press("KeyH"));
  assert.equal(bare.status, "reject");
  assert.match(bare.message, /Ctrl or Alt/);
  const shifted = validateShortcut(press("KeyH", { shift: true }));
  assert.equal(shifted.status, "reject");
  assert.equal(shifted.display, "Shift+H");
  assert.match(shifted.message, /typing/);
});

test("warns for a shortcut websites and editors commonly use", () => {
  const result = validateShortcut(press("KeyB", { ctrl: true }));
  assert.equal(result.status, "warn");
  assert.equal(result.display, "Ctrl+B");
  assert.equal(
    result.message,
    "Ctrl+B is often used by websites and editors (bold). Save it anyway?",
  );
});

test("accepts Alt+Shift+H and formats modifiers in a stable order", () => {
  const result = validateShortcut(press("KeyH", { alt: true, shift: true }));
  assert.equal(result.status, "ok");
  assert.equal(result.display, "Alt+Shift+H");
  assert.equal(result.message, "Alt+Shift+H is available and saved.");
  assert.equal(formatCombo(press("KeyK", { ctrl: true, alt: true, shift: true })), "Ctrl+Alt+Shift+K");
});

test("the extension's own toggle command is the same action, not a conflict", () => {
  const commands = [
    { name: "toggle-enabled", shortcut: "Alt+Shift+H", description: "Turn Han Hover on or off" },
    { name: "other", shortcut: "Alt+Shift+J", description: "Do something else" },
  ];
  const same = validateShortcut(press("KeyH", { alt: true, shift: true }), { commands });
  assert.equal(same.status, "ok");
  const clash = validateShortcut(press("KeyJ", { alt: true, shift: true }), { commands });
  assert.equal(clash.status, "reject");
  assert.match(clash.message, /this extension/);
  assert.match(clash.message, /Do something else/);
});

test("matches a saved combo against a key event, including a surrogate-safe code", () => {
  const saved = press("KeyH", { alt: true, shift: true });
  assert.equal(sameCombo(saved, { code: "KeyH", ctrlKey: false, altKey: true, shiftKey: true, metaKey: false }), true);
  assert.equal(sameCombo(saved, { code: "KeyH", ctrlKey: false, altKey: true, shiftKey: false, metaKey: false }), false);
  assert.equal(sameCombo(null, { code: "KeyH", altKey: true, shiftKey: true }), false);
});

test("toggle state flips and a double delivery counts once", () => {
  assert.equal(nextEnabled(true), false);
  assert.equal(nextEnabled(false), true);
  assert.equal(nextEnabled(undefined), false);
  const allow = createToggleGate(250);
  assert.equal(allow(1000), true);
  assert.equal(allow(1100), false);
  assert.equal(allow(1249), false);
  assert.equal(allow(1250), true);
});
