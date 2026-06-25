import { getSettings } from "./storage.js";

document.getElementById("btn-history").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("src/history.html") });
});

document.getElementById("btn-settings").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

(async () => {
  const settings = await getSettings();
  if (!settings.apiKey) {
    document.getElementById("apikey-warn").hidden = false;
  }
})();
