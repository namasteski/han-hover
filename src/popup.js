const status = document.getElementById("status");
const button = document.getElementById("toggle");

function render(enabled) {
  const on = enabled !== false;
  status.textContent = on ? "Hover dictionary is on" : "Hover dictionary is off";
  button.textContent = on ? "Turn off" : "Turn on";
  button.classList.toggle("off", !on);
}

chrome.storage.local.get("enabled", ({ enabled }) => render(enabled));

button.addEventListener("click", () => {
  chrome.storage.local.get("enabled", ({ enabled }) => {
    const next = enabled === false;
    chrome.storage.local.set({ enabled: next });
    render(next);
  });
});
