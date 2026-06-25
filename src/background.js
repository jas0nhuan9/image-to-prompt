// Service worker：右鍵選單、抓圖、呼叫 Gemini、儲存歷史。

import { getSettings, addHistory } from "./storage.js";
import { generatePrompt } from "./gemini.js";

const MENU_ID = "reverse-prompt";
const THUMB_MAX = 256; // 縮圖最長邊 (px)
const API_MAX = 1024; // 送 Gemini 前壓縮的最長邊 (px)

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: "反推提示詞",
    contexts: ["image"],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;
  const tabId = tab.id;
  const srcUrl = info.srcUrl;

  await sendToTab(tabId, { type: "SHOW_LOADING" });

  try {
    const settings = await getSettings();
    if (!settings.apiKey) {
      await sendToTab(tabId, {
        type: "SHOW_ERROR",
        message: "尚未設定 Gemini API Key，已為你開啟設定頁，請輸入後再試。",
      });
      chrome.runtime.openOptionsPage();
      return;
    }

    if (!srcUrl) {
      await sendToTab(tabId, { type: "SHOW_ERROR", message: "無法取得圖片網址。" });
      return;
    }

    const original = await fetchImageAsBase64(srcUrl);

    // 縮圖（歷史用）與送 API 用的壓縮圖。
    const thumbObj = await resizeImage(original.base64, original.mimeType, THUMB_MAX, 0.7);
    const thumbnail = thumbObj?.base64 || "";
    const forApi = await resizeImage(original.base64, original.mimeType, API_MAX, 0.85);
    const apiImage = forApi || original; // 壓縮失敗則退回原圖

    const prompt = await generatePrompt(
      stripDataPrefix(apiImage.base64),
      apiImage.mimeType,
      settings.model,
      settings.apiKey
    );

    await addHistory({ srcUrl, thumbnail, prompt, timestamp: Date.now() });
    await sendToTab(tabId, { type: "SHOW_RESULT", prompt, srcUrl });
  } catch (err) {
    await sendToTab(tabId, {
      type: "SHOW_ERROR",
      message: err?.message || "發生未知錯誤。",
    });
  }
});

// 來自 content script 浮窗的「歷史紀錄」按鈕。
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "OPEN_HISTORY") {
    chrome.tabs.create({ url: chrome.runtime.getURL("src/history.html") });
  }
});

/**
 * 向 content script 發訊息。若分頁尚未注入 content script（例如擴充功能載入前
 * 就已開啟的分頁），先用 chrome.scripting 注入再重送一次。
 */
async function sendToTab(tabId, message) {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch (_) {
    try {
      await chrome.scripting.insertCSS({ target: { tabId }, files: ["src/content.css"] });
      await chrome.scripting.executeScript({ target: { tabId }, files: ["src/content.js"] });
      await chrome.tabs.sendMessage(tabId, message);
    } catch (e) {
      // 例如 chrome:// 或被限制的頁面，無法注入，忽略。
      console.warn("[反推提示詞] 無法在此頁面顯示浮窗：", e?.message || e);
    }
  }
}

/** 抓取圖片並轉成 base64（不含前綴）+ mimeType。 */
async function fetchImageAsBase64(srcUrl) {
  const res = await fetch(srcUrl);
  if (!res.ok) throw new Error(`無法下載圖片（${res.status}）。`);
  const blob = await res.blob();
  let mimeType = blob.type || "image/png";
  if (!mimeType.startsWith("image/")) mimeType = "image/png";

  const buffer = await blob.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  return { base64, mimeType };
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * 在 service worker 內用 OffscreenCanvas 縮放並壓成 JPEG。
 * 回傳 { base64: dataURL, mimeType } 或 null（失敗時）。
 */
async function resizeImage(base64, mimeType, maxDim, quality) {
  try {
    const blob = base64ToBlob(stripDataPrefix(base64), mimeType);
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();

    const outBlob = await canvas.convertToBlob({ type: "image/jpeg", quality });
    const outBuffer = await outBlob.arrayBuffer();
    return {
      base64: `data:image/jpeg;base64,${arrayBufferToBase64(outBuffer)}`,
      mimeType: "image/jpeg",
    };
  } catch (_) {
    // 壓縮失敗不應阻斷主流程（例如 SVG 等無法解碼的格式）。
    return null;
  }
}

/** 去除 data:...;base64, 前綴，回傳純 base64。 */
function stripDataPrefix(s) {
  if (typeof s !== "string") return s;
  const i = s.indexOf("base64,");
  return i >= 0 ? s.slice(i + 7) : s;
}

function base64ToBlob(base64, mimeType) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}
