// Obsidian pop-out windows have their own Window and Document.
// Each open window gets its own card host and listeners. Closing the
// window, or unloading the plugin, removes those nodes and listeners.

export function createWindowRegistry() {
  const sessions = new Map();

  function attach(win, session) {
    if (!win || sessions.has(win)) return sessions.get(win) || null;
    sessions.set(win, session);
    return session;
  }

  function get(win) {
    return sessions.get(win) || null;
  }

  function detach(win) {
    const session = sessions.get(win);
    if (!session) return null;
    sessions.delete(win);
    session.destroy?.();
    return session;
  }

  function all() {
    return [...sessions.values()];
  }

  function clear() {
    for (const win of [...sessions.keys()]) detach(win);
  }

  return { attach, get, detach, all, clear, get size() { return sessions.size; } };
}

export function windowFromLeaf(leaf) {
  const el = leaf?.view?.containerEl;
  return el?.win || el?.ownerDocument?.defaultView || null;
}

export function collectOpenWindows(workspace, mainWindow = globalThis.window) {
  const found = [];
  const seen = new Set();
  const add = (win) => {
    if (!win || seen.has(win)) return;
    seen.add(win);
    found.push(win);
  };
  add(mainWindow);
  workspace?.iterateAllLeaves?.((leaf) => add(windowFromLeaf(leaf)));
  return found;
}
