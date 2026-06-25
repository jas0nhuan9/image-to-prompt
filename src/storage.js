// chrome.storage 封裝：設定（apiKey、model）與歷史紀錄。
// 此模組同時被 background service worker (ES module) 與一般頁面 (options/history) 使用。

const SETTINGS_KEY = "settings";
const HISTORY_KEY = "history";

export const DEFAULT_MODEL = "gemini-2.5-flash";
const MAX_HISTORY = 200;

const DEFAULT_SETTINGS = {
  apiKey: "",
  model: DEFAULT_MODEL,
};

/** 讀取設定，缺漏欄位以預設值補齊。 */
export async function getSettings() {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(data[SETTINGS_KEY] || {}) };
}

/** 儲存（合併）設定。 */
export async function saveSettings(patch) {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await chrome.storage.local.set({ [SETTINGS_KEY]: next });
  return next;
}

/** 取得全部歷史（新到舊）。 */
export async function getHistory() {
  const data = await chrome.storage.local.get(HISTORY_KEY);
  return data[HISTORY_KEY] || [];
}

/**
 * 新增一筆歷史紀錄。
 * entry: { srcUrl, thumbnail, prompt }
 */
export async function addHistory(entry) {
  const history = await getHistory();
  const item = {
    id: `${entry.timestamp || Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: entry.timestamp || Date.now(),
    srcUrl: entry.srcUrl || "",
    thumbnail: entry.thumbnail || "",
    prompt: entry.prompt || "",
  };
  history.unshift(item);
  if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
  await chrome.storage.local.set({ [HISTORY_KEY]: history });
  return item;
}

/** 刪除指定 id 的歷史。 */
export async function deleteHistory(id) {
  const history = await getHistory();
  const next = history.filter((h) => h.id !== id);
  await chrome.storage.local.set({ [HISTORY_KEY]: next });
  return next;
}

/** 清空全部歷史。 */
export async function clearHistory() {
  await chrome.storage.local.set({ [HISTORY_KEY]: [] });
}
