// Gemini API 封裝。

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export const SYSTEM_PROMPT = `You are an expert prompt engineer for AI image generation tools (Midjourney, Stable Diffusion, DALL·E).

Analyze the provided image and write a detailed, structured English prompt that could be used to recreate a similar image. Output in clearly separated sections using this exact format (keep the section headers in English):

**Subject**
(Describe the main subject(s): who/what, pose, expression, clothing, key details.)

**Style & Medium**
(Art style, medium, rendering technique, artist influences if recognizable, e.g. photorealistic, oil painting, anime, 3D render.)

**Composition & Lighting**
(Camera angle, framing, depth of field, lighting setup, shadows, time of day.)

**Color Palette**
(Dominant colors, tones, contrast, saturation.)

**Background & Environment**
(Setting, location, background elements, atmosphere of the scene.)

**Mood / Atmosphere**
(Overall feeling, emotion, ambiance.)

**Keywords / Tags**
(A single comma-separated line of concise tags suitable for pasting directly into an image generator.)

Be specific, vivid, and descriptive. Do not add any commentary outside of these sections.`;

/**
 * 用 Gemini 分析圖片並生成提示詞。
 * @param {string} base64Data - 不含 data: 前綴的 base64 圖片資料
 * @param {string} mimeType - 例如 image/jpeg
 * @param {string} model - 例如 gemini-2.5-flash
 * @param {string} apiKey
 * @returns {Promise<string>} 生成的提示詞文字
 */
export async function generatePrompt(base64Data, mimeType, model, apiKey) {
  const url = `${API_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = {
    contents: [
      {
        parts: [
          { inline_data: { mime_type: mimeType, data: base64Data } },
          { text: SYSTEM_PROMPT },
        ],
      },
    ],
  };

  const res = await fetchWithRetry(url, body);

  if (!res.ok) {
    throw new Error(await describeHttpError(res));
  }

  const data = await res.json();

  // 被安全機制擋下
  const blockReason = data?.promptFeedback?.blockReason;
  if (blockReason) {
    throw new Error(`圖片被 Gemini 安全機制阻擋（${blockReason}）。`);
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p) => p.text || "").join("").trim();
  if (!text) {
    throw new Error("Gemini 未回傳任何內容，請稍後再試。");
  }
  return text;
}

/** 用最小成本的請求驗證 API Key 是否可用。 */
export async function testApiKey(model, apiKey) {
  const url = `${API_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const body = { contents: [{ parts: [{ text: "ping" }] }] };
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(await describeHttpError(res));
  }
  return true;
}

const RETRY_STATUS = new Set([429, 500, 503]);
const MAX_RETRIES = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** POST 並在 429/500/503 時以指數退避自動重試。 */
async function fetchWithRetry(url, body) {
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (e) {
      // 網路層錯誤也重試。
      lastErr = new Error("無法連線到 Gemini API，請檢查網路連線。");
      if (attempt < MAX_RETRIES) {
        await sleep(backoffMs(attempt));
        continue;
      }
      throw lastErr;
    }

    if (res.ok || !RETRY_STATUS.has(res.status) || attempt === MAX_RETRIES) {
      return res;
    }
    console.warn(`[反推提示詞] Gemini ${res.status}，第 ${attempt + 1} 次重試…`);
    await sleep(backoffMs(attempt));
  }
  throw lastErr || new Error("Gemini 請求失敗。");
}

/** 指數退避：1s、2s、4s（含少量抖動）。 */
function backoffMs(attempt) {
  return 1000 * Math.pow(2, attempt) + Math.floor(Math.random() * 300);
}

async function describeHttpError(res) {
  let detail = "";
  let raw = "";
  try {
    raw = await res.text();
    try {
      detail = JSON.parse(raw)?.error?.message || "";
    } catch (_) {
      detail = raw;
    }
  } catch (_) {
    /* ignore */
  }
  // 將完整回應印到 service worker console，方便除錯。
  console.warn(`[反推提示詞] Gemini HTTP ${res.status}:`, raw);

  const suffix = detail ? `：${detail}` : "";
  switch (res.status) {
    case 400:
      return `請求格式有誤（400）${suffix}`;
    case 401:
    case 403:
      return `API Key 無效或權限不足，請到設定頁確認 Gemini API Key（${res.status}）${suffix}`;
    case 404:
      return `找不到指定的模型，請到設定頁確認模型名稱（404）${suffix}`;
    case 429:
      return `已達 API 用量上限（429），請稍後再試${suffix}`;
    case 500:
    case 503:
      return `Gemini 服務回報錯誤（${res.status}）${suffix || "，請稍後再試。"}`;
    default:
      return `Gemini API 錯誤（${res.status}）${suffix}`;
  }
}
