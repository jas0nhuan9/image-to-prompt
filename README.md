# 反推提示詞 (Image to Prompt)

一個 Chrome 擴充功能，讓你在任何網頁圖片上按右鍵，使用 **Gemini** 反推出詳細、分段的英文繪畫提示詞（適合貼進 Midjourney / Stable Diffusion / DALL·E 等工具）。靈感來自「使用 Google 智慧鏡頭搜尋這張圖片」的右鍵體驗。

## 功能

- **右鍵反推**：在圖片上按右鍵 →「反推提示詞」，由 Gemini 分析後在頁面右下角浮窗顯示結果，可一鍵複製。
- **分段提示詞**：輸出固定七個英文區段 — Subject / Style & Medium / Composition & Lighting / Color Palette / Background & Environment / Mood / Keywords。
- **歷史紀錄**：自動保存縮圖、原圖網址、提示詞與時間，可搜尋、複製、刪除、清空（上限 200 筆）。
- **設定頁**：輸入 Gemini API Key、選擇模型（flash / pro）、測試連線。
- **效能與穩定性**：送 API 前自動把圖片壓到最長邊 1024px；遇到 429/500/503 會以指數退避自動重試。

## 安裝（載入未封裝項目）

1. 開啟 Chrome，前往 `chrome://extensions`。
2. 右上角開啟「**開發人員模式**」。
3. 點「**載入未封裝項目**」，選擇本專案資料夾（`image2prompt/`）。
4. 工具列會出現本擴充功能的圖示。

> 修改程式碼或 `manifest.json` 後，回到 `chrome://extensions` 點該擴充功能的**重新整理（↻）**圖示，並重新整理測試網頁。

## 設定 API Key

1. 到 [Google AI Studio](https://aistudio.google.com/app/apikey) 免費取得 Gemini API Key。
2. 點工具列圖示 →「**設定**」（或在 `chrome://extensions` 進入「擴充功能選項」）。
3. 貼上 API Key、選擇模型，按「**測試連線**」確認有效，再按「**儲存**」。

> API Key 只儲存在本機瀏覽器（`chrome.storage.local`），不會上傳到任何第三方。

## 使用方式

1. 在任意網頁的圖片上按**滑鼠右鍵** → 選擇「**反推提示詞**」。
2. 頁面右下角出現浮窗，顯示分析中 → 顯示分段提示詞。
3. 按「**複製全部**」可複製整段提示詞；按「**歷史紀錄**」開啟歷史頁。
4. 點工具列圖示可隨時開啟「歷史紀錄」或「設定」。

## 專案結構

```
image2prompt/
├── manifest.json          # MV3 設定（contextMenus / storage / scripting）
├── icons/                 # 16/32/48/128 png 圖示
└── src/
    ├── background.js      # service worker：右鍵選單、抓圖、壓縮、呼叫 Gemini、存歷史
    ├── gemini.js          # Gemini API 封裝、提示詞模板、自動重試、錯誤訊息
    ├── storage.js         # 設定與歷史的 chrome.storage 封裝
    ├── content.js / .css  # Shadow DOM 隔離的頁面內浮窗
    ├── popup.html / .js   # 工具列面板（歷史紀錄 / 設定）
    ├── options.html / .js # 設定頁
    └── history.html / .js # 歷史紀錄頁
```

## 設定值

| 項目 | 預設 | 說明 |
| --- | --- | --- |
| 模型 | `gemini-2.5-flash` | 可在設定頁改為 `gemini-2.5-pro`（分析更詳盡、較慢） |
| 送 API 圖片最長邊 | 1024px | 於 `src/background.js` 的 `API_MAX` 調整 |
| 縮圖最長邊 | 256px | 於 `src/background.js` 的 `THUMB_MAX` 調整 |
| 歷史上限 | 200 筆 | 於 `src/storage.js` 的 `MAX_HISTORY` 調整 |

## 疑難排解

- **沒有出現浮窗**：先重新整理該網頁再試。`chrome://`、Chrome 線上應用程式商店、PDF 等受限頁面無法注入浮窗。
- **API Key 無效（401/403）**：到設定頁重新確認金鑰與模型權限。
- **服務暫時無法使用（503）**：Gemini 端過載，擴充功能會自動重試數次；仍失敗請稍後再試。
- **查看詳細錯誤**：到 `chrome://extensions` 點該擴充功能的「**Service Worker**」連結，於 console 查看 `[反推提示詞]` 開頭的訊息。

## 隱私

- 圖片內容會傳送至 Google Gemini API 進行分析。
- API Key 與歷史紀錄僅儲存在本機瀏覽器，不經過任何中介伺服器。
