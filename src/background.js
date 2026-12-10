function paint(enabled) {
  const on = enabled !== false;
  chrome.action.setBadgeText({ text: on ? "ON" : "OFF" });
  chrome.action.setBadgeBackgroundColor({ color: on ? "#1B7F4E" : "#6B6560" });
  chrome.action.setTitle({
    title: on
      ? "Han Hover is on. Click the icon to turn it off."
      : "Han Hover is off. Click the icon to turn it on.",
  });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({ enabled: true });
  paint(true);
});

chrome.storage.local.get("enabled", ({ enabled }) => paint(enabled));

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.enabled) paint(changes.enabled.newValue);
});
