// Keyboard shortcut rules for Han Hover.
//
// A browser extension cannot see every shortcut claimed by other extensions
// or by Windows programs. This module checks three layers we do know about:
//   1. Shortcuts reserved by Chrome, Brave, and Windows.
//   2. Other commands this extension declares in chrome.commands.
//   3. Combinations that websites and editors commonly use (a warning, not a block).
//
// The lists below are the ones this check actually enforces. Brave shares
// Chrome's tab, window, and menu shortcuts; the Brave-only names (private
// window, for example) are noted on those shared keys.

export const TOGGLE_COMMAND = "toggle-enabled";
export const CLOSE_COMMAND = "toggle-close-on-leave";

export const DEFAULT_SHORTCUT = Object.freeze({
  ctrl: false,
  alt: true,
  shift: false,
  meta: false,
  code: "KeyZ",
  key: "z",
});

// Free of browser, Windows, and common website shortcuts, and different from Alt+Z.
export const DEFAULT_CLOSE_SHORTCUT = Object.freeze({
  ctrl: false,
  alt: true,
  shift: false,
  meta: false,
  code: "KeyX",
  key: "x",
});

export const OLD_DEFAULT_SHORTCUT = Object.freeze({
  ctrl: false,
  alt: true,
  shift: true,
  meta: false,
  code: "KeyH",
  key: "h",
});

export const OLD_DEFAULT_CLOSE_SHORTCUT = Object.freeze({
  ctrl: false,
  alt: true,
  shift: true,
  meta: false,
  code: "KeyJ",
  key: "j",
});

const MODIFIER_CODES = new Set([
  "ControlLeft", "ControlRight", "ShiftLeft", "ShiftRight",
  "AltLeft", "AltRight", "MetaLeft", "MetaRight", "OSLeft", "OSRight",
]);

// scope "browser" -> "used by the browser"; scope "windows" -> "used by Windows".
// id is modifiers in the order ctrl, alt, shift, then the key token.
const RESERVED = [
  // Tabs and windows. Chrome and Brave use the same keys. Brave calls
  // Ctrl+Shift+N a private window; Chrome calls it incognito.
  { id: "ctrl+t", reason: "new tab", scope: "browser" },
  { id: "ctrl+w", reason: "close tab", scope: "browser" },
  { id: "ctrl+shift+w", reason: "close window", scope: "browser" },
  { id: "ctrl+n", reason: "new window", scope: "browser" },
  { id: "ctrl+shift+n", reason: "private window", scope: "browser" },
  { id: "ctrl+tab", reason: "next tab", scope: "browser" },
  { id: "ctrl+shift+tab", reason: "previous tab", scope: "browser" },
  { id: "ctrl+pageup", reason: "previous tab", scope: "browser" },
  { id: "ctrl+pagedown", reason: "next tab", scope: "browser" },
  { id: "ctrl+shift+t", reason: "reopen closed tab", scope: "browser" },
  { id: "ctrl+1", reason: "switch to a tab", scope: "browser" },
  { id: "ctrl+2", reason: "switch to a tab", scope: "browser" },
  { id: "ctrl+3", reason: "switch to a tab", scope: "browser" },
  { id: "ctrl+4", reason: "switch to a tab", scope: "browser" },
  { id: "ctrl+5", reason: "switch to a tab", scope: "browser" },
  { id: "ctrl+6", reason: "switch to a tab", scope: "browser" },
  { id: "ctrl+7", reason: "switch to a tab", scope: "browser" },
  { id: "ctrl+8", reason: "switch to a tab", scope: "browser" },
  { id: "ctrl+9", reason: "switch to a tab", scope: "browser" },
  // Address bar, menus, and Chrome/Brave tools.
  { id: "ctrl+l", reason: "address bar", scope: "browser" },
  { id: "alt+d", reason: "address bar", scope: "browser" },
  { id: "ctrl+e", reason: "address bar search", scope: "browser" },
  { id: "ctrl+d", reason: "bookmark", scope: "browser" },
  { id: "ctrl+shift+d", reason: "bookmark all tabs", scope: "browser" },
  { id: "ctrl+shift+b", reason: "bookmarks bar", scope: "browser" },
  { id: "ctrl+shift+o", reason: "bookmark manager", scope: "browser" },
  { id: "ctrl+h", reason: "history", scope: "browser" },
  { id: "ctrl+j", reason: "downloads", scope: "browser" },
  { id: "ctrl+f", reason: "find", scope: "browser" },
  { id: "ctrl+g", reason: "find next", scope: "browser" },
  { id: "ctrl+shift+g", reason: "find previous", scope: "browser" },
  { id: "ctrl+p", reason: "print", scope: "browser" },
  { id: "ctrl+s", reason: "save page", scope: "browser" },
  { id: "ctrl+o", reason: "open file", scope: "browser" },
  { id: "ctrl+r", reason: "reload", scope: "browser" },
  { id: "ctrl+shift+r", reason: "reload", scope: "browser" },
  { id: "f5", reason: "reload", scope: "browser" },
  { id: "ctrl+shift+delete", reason: "clear browsing data", scope: "browser" },
  { id: "ctrl+shift+i", reason: "developer tools", scope: "browser" },
  { id: "ctrl+shift+j", reason: "developer tools", scope: "browser" },
  { id: "ctrl+shift+c", reason: "inspect element", scope: "browser" },
  { id: "f12", reason: "developer tools", scope: "browser" },
  { id: "ctrl+shift+a", reason: "tab search", scope: "browser" },
  { id: "ctrl+,", reason: "settings", scope: "browser" },
  { id: "ctrl++", reason: "zoom in", scope: "browser" },
  { id: "ctrl+shift++", reason: "zoom in", scope: "browser" },
  { id: "ctrl+-", reason: "zoom out", scope: "browser" },
  { id: "ctrl+0", reason: "reset zoom", scope: "browser" },
  { id: "f6", reason: "move focus", scope: "browser" },
  { id: "f7", reason: "caret browsing", scope: "browser" },
  { id: "f3", reason: "find next", scope: "browser" },
  { id: "f1", reason: "help", scope: "browser" },
  { id: "shift+esc", reason: "task manager", scope: "browser" },
  { id: "f11", reason: "full screen", scope: "browser" },
  { id: "alt+e", reason: "menu", scope: "browser" },
  { id: "alt+f", reason: "menu", scope: "browser" },
  { id: "alt+left", reason: "back", scope: "browser" },
  { id: "alt+right", reason: "forward", scope: "browser" },
  { id: "alt+home", reason: "home page", scope: "browser" },
  // Windows itself, including keys Brave and Chrome also honor.
  { id: "alt+f4", reason: "close window", scope: "windows" },
  { id: "alt+tab", reason: "switch windows", scope: "windows" },
  { id: "alt+shift+tab", reason: "switch windows", scope: "windows" },
];

const RESERVED_BY_ID = new Map(RESERVED.map((entry) => [entry.id, entry]));

// Warned, not blocked. These are common in pages and editors. Ctrl+K is also
// an address-bar shortcut in Chrome; it stays a warning because a reader may
// still want it, and the confirm step says so.
const SITE_WARNINGS = [
  { id: "ctrl+b", reason: "bold text" },
  { id: "ctrl+i", reason: "italic text" },
  { id: "ctrl+u", reason: "underline" },
  { id: "ctrl+k", reason: "insert a link" },
  { id: "ctrl+z", reason: "undo" },
  { id: "ctrl+y", reason: "redo" },
  { id: "ctrl+shift+z", reason: "redo" },
  { id: "ctrl+c", reason: "copy" },
  { id: "ctrl+v", reason: "paste" },
  { id: "ctrl+x", reason: "cut" },
  { id: "ctrl+a", reason: "select all" },
];

const WARNING_BY_ID = new Map(SITE_WARNINGS.map((entry) => [entry.id, entry]));

const KEY_LABELS = {
  tab: "Tab",
  esc: "Esc",
  enter: "Enter",
  space: "Space",
  backspace: "Backspace",
  delete: "Delete",
  home: "Home",
  end: "End",
  pageup: "Page Up",
  pagedown: "Page Down",
  left: "Left",
  right: "Right",
  up: "Up",
  down: "Down",
  "+": "+",
  "-": "-",
  "=": "=",
  ",": ",",
};

export function isModifierOnly(event) {
  return event.key === "Control" || event.key === "Shift" || event.key === "Alt" || event.key === "Meta"
    || MODIFIER_CODES.has(event.code);
}

export function keyToken(combo) {
  const code = combo.code || "";
  if (/^Key[A-Z]$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return code.slice(6);
  if (/^F\d{1,2}$/.test(code)) return code.toLowerCase();
  if (code === "Equal" || code === "NumpadAdd") return combo.shift || code === "NumpadAdd" ? "+" : "=";
  if (code === "Minus" || code === "NumpadSubtract") return combo.shift && code === "Minus" ? "_" : "-";
  const named = {
    Tab: "tab",
    Escape: "esc",
    Enter: "enter",
    Space: "space",
    Backspace: "backspace",
    Delete: "delete",
    Home: "home",
    End: "end",
    PageUp: "pageup",
    PageDown: "pagedown",
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backslash: "\\",
    BracketLeft: "[",
    BracketRight: "]",
    Semicolon: ";",
    Quote: "'",
    Backquote: "`",
  };
  if (named[code]) return named[code];
  const key = String(combo.key || "").toLowerCase();
  if (key.length === 1) return key;
  return (code || "key").toLowerCase();
}

export function formatCombo(combo) {
  const parts = [];
  if (combo.ctrl) parts.push("Ctrl");
  if (combo.alt) parts.push("Alt");
  if (combo.shift) parts.push("Shift");
  if (combo.meta) parts.push("Win");
  const token = keyToken(combo);
  parts.push(KEY_LABELS[token] || (/^[a-z0-9]$/.test(token) ? token.toUpperCase() : token.toUpperCase()));
  return parts.join("+");
}

export function comboId(combo) {
  const mods = [];
  if (combo.ctrl) mods.push("ctrl");
  if (combo.alt) mods.push("alt");
  if (combo.shift) mods.push("shift");
  if (combo.meta) mods.push("meta");
  const token = keyToken(combo);
  return mods.length ? `${mods.join("+")}+${token}` : token;
}

export function sameShortcut(a, b) {
  if (!a?.code || !b?.code) return false;
  return comboId(a) === comboId(b);
}

/** Replace the old Alt+Shift+H / Alt+Shift+J defaults. Leave a custom shortcut alone. */
export function migrateShortcut(saved, oldDefault, newDefault) {
  if (saved == null) return saved;
  if (!saved?.code) return saved;
  if (sameShortcut(saved, oldDefault)) return { ...newDefault };
  return saved;
}

export function sameCombo(saved, event) {
  if (!saved || !saved.code) return false;
  return !!saved.ctrl === !!event.ctrlKey
    && !!saved.alt === !!event.altKey
    && !!saved.shift === !!event.shiftKey
    && !!saved.meta === !!event.metaKey
    && saved.code === event.code;
}

export function comboFromEvent(event) {
  return {
    ctrl: !!event.ctrlKey,
    alt: !!event.altKey,
    shift: !!event.shiftKey,
    meta: !!event.metaKey,
    code: event.code || "",
    key: event.key || "",
  };
}

function commandToCombo(shortcut) {
  if (!shortcut) return null;
  const parts = shortcut.split("+");
  const key = parts.pop();
  const combo = { ctrl: false, alt: false, shift: false, meta: false, code: "", key: "" };
  for (const part of parts) {
    if (part === "Ctrl" || part === "MacCtrl") combo.ctrl = true;
    else if (part === "Alt") combo.alt = true;
    else if (part === "Shift") combo.shift = true;
    else if (part === "Command" || part === "Search") combo.meta = true;
  }
  if (/^[A-Z]$/.test(key)) {
    combo.code = `Key${key}`;
    combo.key = key.toLowerCase();
  } else if (/^[0-9]$/.test(key)) {
    combo.code = `Digit${key}`;
    combo.key = key;
  } else if (/^F\d+$/.test(key)) {
    combo.code = key;
    combo.key = key;
  } else {
    const codes = {
      Tab: "Tab", Delete: "Delete", Esc: "Escape", Escape: "Escape",
      Left: "ArrowLeft", Right: "ArrowRight", Up: "ArrowUp", Down: "ArrowDown",
      Home: "Home", End: "End", "Page Up": "PageUp", "Page Down": "PageDown",
      Plus: "NumpadAdd", "=": "Equal", "-": "Minus", ",": "Comma",
    };
    combo.code = codes[key] || key;
    combo.key = key;
    if (key === "Plus" || key === "+") combo.shift = combo.shift || combo.code === "Equal";
  }
  return combo;
}

const FEATURE_COMMANDS = {
  toggle: { own: TOGGLE_COMMAND, other: CLOSE_COMMAND, otherName: "close-on-leave shortcut" },
  close: { own: CLOSE_COMMAND, other: TOGGLE_COMMAND, otherName: "on/off shortcut" },
};

function matchesCommand(combo, command) {
  if (!command?.shortcut) return false;
  const other = commandToCombo(command.shortcut);
  if (!other) return false;
  return comboId(other) === comboId(combo) || command.shortcut === formatCombo(combo);
}

export function validateShortcut(combo, { commands = [], purpose = "toggle", otherShortcut = null, otherName = "" } = {}) {
  const display = formatCombo(combo);
  const feature = FEATURE_COMMANDS[purpose] || FEATURE_COMMANDS.toggle;
  if (combo.meta) {
    return {
      status: "reject",
      display,
      message: `${display} is used by Windows (Windows key), pick another.`,
    };
  }
  const reserved = RESERVED_BY_ID.get(comboId(combo));
  if (reserved) {
    const who = reserved.scope === "windows" ? "Windows" : "the browser";
    return {
      status: "reject",
      display,
      message: `${display} is used by ${who} (${reserved.reason}), pick another.`,
    };
  }
  if (!combo.ctrl && !combo.alt) {
    const message = combo.shift
      ? `${display} would interfere with typing. Add Ctrl or Alt.`
      : `${display} needs Ctrl or Alt. A key with no modifier would interrupt typing.`;
    return { status: "reject", display, message };
  }
  if (otherShortcut?.code && comboId(combo) === comboId(otherShortcut)) {
    return {
      status: "reject",
      display,
      message: `${display} is already your ${otherName}.`,
    };
  }
  for (const command of commands) {
    if (!matchesCommand(combo, command) || command.name === feature.own) continue;
    if (command.name === feature.other) {
      return {
        status: "reject",
        display,
        message: `${display} is already your ${feature.otherName}.`,
      };
    }
    const name = command.description || command.name || "another command";
    return {
      status: "reject",
      display,
      message: `${display} is already used by this extension (${name}), pick another.`,
    };
  }
  const warning = WARNING_BY_ID.get(comboId(combo));
  if (warning) {
    return {
      status: "warn",
      display,
      message: `${display} is saved. Websites often use ${display} (${warning.reason}), so Han Hover will take it over on every page.`,
    };
  }
  return {
    status: "ok",
    display,
    message: `${display} is available and saved.`,
  };
}
