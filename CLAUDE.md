# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Chrome Extension (Manifest V3) that adds a right-click "反推提示詞" menu item on images, sends the image to the Gemini API, and shows a detailed, sectioned English image-generation prompt in an on-page floating panel. Results are saved to a local history.

## No build / test tooling

Plain HTML/JS/CSS with **no build step, no bundler, no package.json, no tests**. Source files are loaded directly by Chrome. Do not introduce a build pipeline unless asked.

- **Load/run**: `chrome://extensions` → enable Developer mode → "Load unpacked" → select the repo root.
- **After editing `manifest.json` or permissions**: click the extension's reload (↻) button on `chrome://extensions`, then reload the test web page. Editing only page/content JS usually just needs a page reload.
- **Syntax check** (the only "lint" available): `node --check src/<file>.js`.
- **Debug**: background errors appear under the "Service Worker" link on `chrome://extensions`; content-script/panel errors appear in the test page's DevTools console. Look for `[反推提示詞]` log prefixes.

## Architecture

The extension has three runtime surfaces that communicate by message passing — understanding the message contract is key:

1. **Service worker** ([src/background.js](src/background.js)) — the orchestrator. On context-menu click it runs the full pipeline: read settings → `fetch` the image (cross-origin works via `<all_urls>` host permission) → resize/compress with `OffscreenCanvas` (one helper `resizeImage` produces both the 256px history thumbnail and the 1024px image sent to the API) → call Gemini → save to history → message the content script to render. All state lives in `chrome.storage`; never rely on service-worker in-memory state (it gets killed).

2. **Content script** ([src/content.js](src/content.js)) — renders the floating panel. Uses a **Shadow DOM** (`#i2p-floating-host`) so host-page CSS can't leak in; all panel styles live in a `<style>` string inside that file, not in `content.css`. It only reacts to messages; it never calls Gemini.

3. **Extension pages** — `popup` (toolbar buttons), `options` (API key + model + connection test), `history` (saved entries). These are normal pages loaded via `<script type="module">`.

### Message contract (background ⇄ content/pages)

- background → content: `{type: "SHOW_LOADING"}`, `{type: "SHOW_RESULT", prompt, srcUrl}`, `{type: "SHOW_ERROR", message}`
- content → background: `{type: "OPEN_HISTORY"}` (content scripts can't open tabs; background does it)

Background's `sendToTab` first tries `chrome.tabs.sendMessage`; if the tab was open *before* the extension loaded (no content script yet), it falls back to injecting `content.css`/`content.js` via `chrome.scripting`, then retries. This is why `scripting` is in permissions.

### Shared modules

- [src/storage.js](src/storage.js) — the single source of truth for `chrome.storage.local` access (settings `{apiKey, model}` and the `history` array, capped at `MAX_HISTORY`). Imported by both the service worker and the pages. Change storage shape here, not inline.
- [src/gemini.js](src/gemini.js) — Gemini REST wrapper. Holds the `SYSTEM_PROMPT` template (the seven output sections), `fetchWithRetry` (exponential backoff on 429/500/503), `generatePrompt`, `testApiKey`, and `describeHttpError` (maps HTTP status → user-facing Chinese message). To change prompt wording, output language, or sections, edit `SYSTEM_PROMPT` here.

### Key tunables (constants)

- `src/background.js`: `API_MAX` (1024, max edge sent to Gemini), `THUMB_MAX` (256, history thumbnail edge).
- `src/storage.js`: `DEFAULT_MODEL` (`gemini-2.5-flash`), `MAX_HISTORY` (200).

## Conventions

- User-facing strings are Traditional Chinese; the generated prompt itself is English by design.
- The panel and history render prompt text with `textContent` / DOM nodes (never `innerHTML`) to avoid injection from model output.
