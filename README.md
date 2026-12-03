# SheetCanvas — Google Sheets Reader & AI Summarizer

A minimal, SaaS-style web application that turns any Google Sheet into a fast, readable workspace—built to load **hundreds of rows on one page** (no pagination or row limits), sort **newest first by date**, and automatically convert long, unpunctuated descriptions into **pointwise AI summaries** via OpenRouter.

---

## Key Features

- **All Rows Loaded at Once (Zero Row Caps):**
  - **Rows View (Default):** Full-width, clean table with single-line IDs and dates, subtle `Read more` inline toggles, column visibility picker, and `Cozy` / `Compact` density.
  - **3-Pane Draggable Split View:** Entries list, full entry detail, and **AI Summary** side-by-side—with **draggable grip handles** between all three columns (double-click a handle to reset widths).
  - **Cards View:** Minimal card grid with reading-time estimates and quick previews.
  - **Slide-Over Detail Drawer:** Click any row to read formatted prose alongside its **AI Summary**, navigate with `←` / `→`, copy text, or share a `#row=` link.
- **OpenRouter AI Summary (Bring Your Own Key & Model):**
  - Click **Connect AI** (green/red status dot indicates connection state) to paste your **OpenRouter API key** and **any OpenRouter model ID** (e.g., `openai/gpt-4o-mini`, `google/gemini-2.0-flash-001`, `anthropic/claude-3.5-haiku`, `meta-llama/llama-3.3-70b-instruct:free`).
  - Automatically summarizes messy, unpunctuated paragraphs into clean, scannable bullet points whenever you open or select a row, with per-row caching and one-click refresh (`↻`).
- **Date Filtering & Newest-First Sorting:**
  - Automatically detects date and relative recency columns (such as `Updated`, `Date`, or `"3 hours ago opened"`), sorts **newest first**, and filters by **Today**, **Last 7 Days**, **Last 30 Days**, **This Month**, or a **Custom Range**.
- **Automatic Live Sync & Browser Privacy:**
  - **Static Hosting (GitHub Pages / Cloudflare Pages / Netlify / Vercel):** Fetches public Google Sheets CSV/JSONP and calls OpenRouter directly from the browser. Your connected Sheet URL and OpenRouter API key are stored locally in **your browser's cookies and `localStorage`** (so they persist across refreshes and stay private to your device).
  - **Optional Node.js Server (`npm start`):** Zero-dependency `server.js` adds `/api/sheet` and `/api/ai-summary` proxies for local development.

---

## Connecting Your Google Sheet

1. Open your Google Sheet and click **File → Share → Publish to web** → choose your tab → **Comma-separated values (.csv)** → **Publish** (or set Share access to **Anyone with the link can view**).
2. Click **Connect Sheet** in the top bar and paste the link (or set `sheetUrl` in `config.js` if you want all visitors to see a default public sheet).

---

## Enabling AI Summaries (OpenRouter)

1. Click **Connect AI** in the top bar (or inside the **AI Summary** panel).
2. Paste your **OpenRouter API Key** (`sk-or-v1-...`) and choose or paste your preferred **Model ID**.
3. Click **Save AI Settings**—your key and model are saved locally in your browser cookies/`localStorage`, and clicking any row generates a pointwise summary automatically.

---

## Running Locally with Node.js (Optional)

Requires Node.js 18+ (no `npm install` needed):

```bash
npm start
```

Open **http://localhost:3000**.

---

## Project Files

- `index.html` — Minimal SaaS workspace, 3-view layout, draggable Split resizers, Reader Drawer, Connect Sheet & Connect AI modals
- `styles.css` — Light & Dark minimal design system with glowing green/red status dots and resizer grips
- `app.js` — Schema inference, relative/exact date sorting & filtering, 3 views, draggable Split panes, OpenRouter AI summarizer, and cookie/`localStorage` persistence
- `csv-parser.js` — RFC-4180 CSV parser & multi-strategy Google Sheets loader
- `config.js` — Optional default `sheetUrl`, site title, default view, and auto-refresh interval
- `demo-data.js` — Built-in 260-row showcase dataset
- `favicon.svg` — SheetCanvas square grid favicon
- `server.js` & `package.json` — Optional zero-dependency Node.js server with `/api/sheet` and `/api/ai-summary` routes
