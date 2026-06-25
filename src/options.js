import { getSettings, saveSettings } from "./storage.js";
import { testApiKey } from "./gemini.js";

const apiKeyEl = document.getElementById("apiKey");
const modelEl = document.getElementById("model");
const statusEl = document.getElementById("status");

function setStatus(msg, kind = "info") {
  statusEl.textContent = msg;
  statusEl.className = `status ${kind}`;
}

(async () => {
  const settings = await getSettings();
  apiKeyEl.value = settings.apiKey || "";
  modelEl.value = settings.model;
})();

document.getElementById("btn-save").addEventListener("click", async () => {
  await saveSettings({
    apiKey: apiKeyEl.value.trim(),
    model: modelEl.value,
  });
  setStatus("已儲存 ✓", "ok");
});

document.getElementById("btn-test").addEventListener("click", async () => {
  const apiKey = apiKeyEl.value.trim();
  const model = modelEl.value;
  if (!apiKey) {
    setStatus("請先輸入 API Key。", "err");
    return;
  }
  setStatus("測試中…", "info");
  try {
    await testApiKey(model, apiKey);
    setStatus("連線成功，API Key 有效 ✓", "ok");
  } catch (err) {
    setStatus(err?.message || "測試失敗。", "err");
  }
});
