// 頁面內浮窗：顯示 loading / 結果 / 錯誤。使用 Shadow DOM 隔離宿主頁面樣式。

const HOST_ID = "i2p-floating-host";

const PANEL_STYLE = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: -apple-system, "Segoe UI", "Microsoft JhengHei", sans-serif; }
  .panel {
    position: fixed; right: 20px; bottom: 20px; width: 380px; max-width: calc(100vw - 40px);
    max-height: 70vh; display: flex; flex-direction: column;
    background: #1e1e2e; color: #e8e8f0; border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.45); z-index: 2147483647;
    overflow: hidden; border: 1px solid #34344a;
    font-size: 14px; line-height: 1.55;
  }
  .header {
    display: flex; align-items: center; gap: 8px; padding: 12px 14px;
    background: #26263a; border-bottom: 1px solid #34344a; flex: 0 0 auto;
  }
  .title { font-weight: 600; font-size: 14px; flex: 1; }
  .header button {
    background: transparent; border: none; color: #b8b8d0; cursor: pointer;
    font-size: 13px; padding: 4px 6px; border-radius: 6px;
  }
  .header button:hover { background: #34344a; color: #fff; }
  .body { padding: 14px; overflow-y: auto; flex: 1 1 auto; }
  .spinner {
    width: 28px; height: 28px; border: 3px solid #44445e; border-top-color: #9d7cff;
    border-radius: 50%; animation: spin 0.8s linear infinite; margin: 16px auto;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
  .loading-text { text-align: center; color: #b8b8d0; }
  .error { color: #ff9d9d; white-space: pre-wrap; }
  .section { margin-bottom: 12px; }
  .section-title { font-weight: 700; color: #c4a8ff; margin-bottom: 2px; }
  .section-body { white-space: pre-wrap; word-break: break-word; }
  .footer {
    display: flex; gap: 8px; padding: 10px 14px; border-top: 1px solid #34344a;
    background: #26263a; flex: 0 0 auto;
  }
  .footer button {
    flex: 1; padding: 8px 10px; border: none; border-radius: 8px; cursor: pointer;
    font-size: 13px; font-weight: 600;
  }
  .btn-primary { background: #9d7cff; color: #1a1a28; }
  .btn-primary:hover { background: #b29bff; }
  .btn-secondary { background: #34344a; color: #e8e8f0; }
  .btn-secondary:hover { background: #44445e; }
`;

let shadowRoot = null;

function ensurePanel() {
  let host = document.getElementById(HOST_ID);
  if (host && host.shadowRoot) {
    shadowRoot = host.shadowRoot;
    return shadowRoot;
  }
  host = document.createElement("div");
  host.id = HOST_ID;
  document.documentElement.appendChild(host);
  shadowRoot = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = PANEL_STYLE;
  shadowRoot.appendChild(style);
  return shadowRoot;
}

function removePanel() {
  const host = document.getElementById(HOST_ID);
  if (host) host.remove();
  shadowRoot = null;
}

function buildShell(bodyNode, footerNode) {
  const root = ensurePanel();
  // 移除舊的 .panel（保留 <style>）
  const old = root.querySelector(".panel");
  if (old) old.remove();

  const panel = document.createElement("div");
  panel.className = "panel";

  const header = document.createElement("div");
  header.className = "header";
  const title = document.createElement("div");
  title.className = "title";
  title.textContent = "反推提示詞";
  const closeBtn = document.createElement("button");
  closeBtn.textContent = "✕";
  closeBtn.title = "關閉";
  closeBtn.addEventListener("click", removePanel);
  header.appendChild(title);
  header.appendChild(closeBtn);

  const body = document.createElement("div");
  body.className = "body";
  body.appendChild(bodyNode);

  panel.appendChild(header);
  panel.appendChild(body);
  if (footerNode) panel.appendChild(footerNode);
  root.appendChild(panel);
}

function showLoading() {
  const wrap = document.createElement("div");
  const spinner = document.createElement("div");
  spinner.className = "spinner";
  const text = document.createElement("div");
  text.className = "loading-text";
  text.textContent = "Gemini 分析中，請稍候…";
  wrap.appendChild(spinner);
  wrap.appendChild(text);
  buildShell(wrap, null);
}

function showError(message) {
  const wrap = document.createElement("div");
  const err = document.createElement("div");
  err.className = "error";
  err.textContent = message;
  wrap.appendChild(err);
  buildShell(wrap, null);
}

function showResult(prompt) {
  const wrap = document.createElement("div");
  renderPromptSections(prompt).forEach((n) => wrap.appendChild(n));

  const footer = document.createElement("div");
  footer.className = "footer";

  const copyBtn = document.createElement("button");
  copyBtn.className = "btn-primary";
  copyBtn.textContent = "複製全部";
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      copyBtn.textContent = "已複製 ✓";
      setTimeout(() => (copyBtn.textContent = "複製全部"), 1500);
    } catch (_) {
      copyBtn.textContent = "複製失敗";
    }
  });

  const historyBtn = document.createElement("button");
  historyBtn.className = "btn-secondary";
  historyBtn.textContent = "歷史紀錄";
  historyBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "OPEN_HISTORY" });
  });

  footer.appendChild(copyBtn);
  footer.appendChild(historyBtn);
  buildShell(wrap, footer);
}

/** 將提示詞依 **Header** 拆段渲染（避免 innerHTML 注入）。 */
function renderPromptSections(text) {
  const nodes = [];
  const lines = text.split("\n");
  let current = null;

  const headerRe = /^\s*\*\*(.+?)\*\*\s*$/;

  const flush = () => {
    if (current) {
      current.bodyEl.textContent = current.bodyLines.join("\n").trim();
      nodes.push(current.sectionEl);
      current = null;
    }
  };

  for (const line of lines) {
    const m = line.match(headerRe);
    if (m) {
      flush();
      const sectionEl = document.createElement("div");
      sectionEl.className = "section";
      const titleEl = document.createElement("div");
      titleEl.className = "section-title";
      titleEl.textContent = m[1].trim();
      const bodyEl = document.createElement("div");
      bodyEl.className = "section-body";
      sectionEl.appendChild(titleEl);
      sectionEl.appendChild(bodyEl);
      current = { sectionEl, bodyEl, bodyLines: [] };
    } else if (current) {
      current.bodyLines.push(line);
    } else if (line.trim()) {
      // 開頭沒有 header 的純文字
      const sectionEl = document.createElement("div");
      sectionEl.className = "section";
      const bodyEl = document.createElement("div");
      bodyEl.className = "section-body";
      bodyEl.textContent = line.trim();
      sectionEl.appendChild(bodyEl);
      nodes.push(sectionEl);
    }
  }
  flush();

  if (nodes.length === 0) {
    const sectionEl = document.createElement("div");
    sectionEl.className = "section";
    const bodyEl = document.createElement("div");
    bodyEl.className = "section-body";
    bodyEl.textContent = text;
    sectionEl.appendChild(bodyEl);
    nodes.push(sectionEl);
  }
  return nodes;
}

chrome.runtime.onMessage.addListener((msg) => {
  switch (msg?.type) {
    case "SHOW_LOADING":
      showLoading();
      break;
    case "SHOW_RESULT":
      showResult(msg.prompt);
      break;
    case "SHOW_ERROR":
      showError(msg.message);
      break;
  }
});
