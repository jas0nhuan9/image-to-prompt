import { getHistory, deleteHistory, clearHistory } from "./storage.js";

const listEl = document.getElementById("list");
const emptyEl = document.getElementById("empty");
const searchEl = document.getElementById("search");

let allItems = [];

function formatTime(ts) {
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function render(items) {
  listEl.replaceChildren();
  emptyEl.hidden = items.length > 0;

  for (const item of items) {
    const card = document.createElement("div");
    card.className = "card";

    // 縮圖
    if (item.thumbnail) {
      const img = document.createElement("img");
      img.className = "thumb";
      img.src = item.thumbnail;
      img.alt = "thumbnail";
      card.appendChild(img);
    } else {
      const ph = document.createElement("div");
      ph.className = "thumb placeholder";
      ph.textContent = "無縮圖";
      card.appendChild(ph);
    }

    const main = document.createElement("div");
    main.className = "card-main";

    const meta = document.createElement("div");
    meta.className = "meta";
    const time = document.createElement("span");
    time.textContent = formatTime(item.timestamp);
    meta.appendChild(time);
    if (item.srcUrl) {
      const link = document.createElement("a");
      link.href = item.srcUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "原圖";
      link.title = item.srcUrl;
      meta.appendChild(link);
    }

    const prompt = document.createElement("div");
    prompt.className = "prompt";
    prompt.textContent = item.prompt;

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const copyBtn = document.createElement("button");
    copyBtn.className = "btn-primary";
    copyBtn.textContent = "複製";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(item.prompt);
        copyBtn.textContent = "已複製 ✓";
        setTimeout(() => (copyBtn.textContent = "複製"), 1500);
      } catch (_) {
        copyBtn.textContent = "失敗";
      }
    });

    const expandBtn = document.createElement("button");
    expandBtn.className = "btn-secondary";
    expandBtn.textContent = "展開";
    expandBtn.addEventListener("click", () => {
      const expanded = prompt.classList.toggle("expanded");
      expandBtn.textContent = expanded ? "收合" : "展開";
    });

    const delBtn = document.createElement("button");
    delBtn.className = "btn-secondary";
    delBtn.textContent = "刪除";
    delBtn.addEventListener("click", async () => {
      await deleteHistory(item.id);
      allItems = allItems.filter((i) => i.id !== item.id);
      applyFilter();
    });

    actions.appendChild(copyBtn);
    actions.appendChild(expandBtn);
    actions.appendChild(delBtn);

    main.appendChild(meta);
    main.appendChild(prompt);
    main.appendChild(actions);
    card.appendChild(main);
    listEl.appendChild(card);
  }
}

function applyFilter() {
  const q = searchEl.value.trim().toLowerCase();
  if (!q) {
    render(allItems);
    return;
  }
  const filtered = allItems.filter(
    (i) =>
      (i.prompt || "").toLowerCase().includes(q) ||
      (i.srcUrl || "").toLowerCase().includes(q)
  );
  render(filtered);
}

searchEl.addEventListener("input", applyFilter);

document.getElementById("btn-clear").addEventListener("click", async () => {
  if (!confirm("確定要清空全部歷史紀錄嗎？此動作無法復原。")) return;
  await clearHistory();
  allItems = [];
  applyFilter();
});

(async () => {
  allItems = await getHistory();
  applyFilter();
})();
