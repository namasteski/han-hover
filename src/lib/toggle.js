// One physical keypress can reach both the content script and chrome.commands.
// The gate keeps that pair from turning the extension off and straight back on.

export function nextEnabled(enabled) {
  return enabled === false;
}

export function createToggleGate(windowMs = 250) {
  let last = 0;
  return function allowToggle(now = Date.now()) {
    if (now - last < windowMs) return false;
    last = now;
    return true;
  };
}
