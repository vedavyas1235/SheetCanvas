# SheetCanvas — Live Google Sheets to Webpage Reader (v2.0)

A modern, responsive web application that turns any Google Sheet into a fast, editorial-grade directory—built to handle **200 to 400+ rows** cleanly with **automatic live updates**, **3 view modes**, and a **structured long-form reader**.

---

## Key Features

- **Solves cramped cells for long descriptions:**
  - **Cards View** with owner avatars, category/status pills, reading-time badges, and clean summaries.
  - **Split Reader View** (Master-Detail 2-pane workspace): scan hundreds of rows on the left while reading the full formatted entry side-by-side on the right.
  - **Editorial Table View** with column visibility toggles, `Cozy` / `Compact` density, and click-to-open slide-over reader.
  - **Rich Prose Formatting:** Automatically formats paragraphs, bullet lists, numbered steps, subheadings, and clickable links, with live search-term highlighting.
- **No 50–100 row limits:** Instant client-side search (`/`), 1-click category tabs, multi-facet filters, sorting, and pagination (`24 / 48 / 100 / All`).
- **Automatic daily updates:**
  - **With Node.js (`npm start`):** Uses the built-in zero-dependency `server.js` with `/api/sheet` proxy to fetch Google Sheets CSV server-side with zero browser CORS issues and short-TTL caching.
  - **Static Hosting (Netlify / GitHub Pages / Vercel):** Automatically falls back to direct browser CSV fetch + Google Visualization JSONP.

---

## Running with Node.js (Recommended)

Requires Node.js 18+ (no `npm install` needed—zero external dependencies):

```bash
npm start
```

Then open **http://localhost:3000** in your browser.

---

## Connecting Your Google Sheet (2 Minutes)

1. Open your Google Sheet and click **File → Share → Publish to web**.
2. Choose your tab, set format to **Comma-separated values (.csv)**, and click **Publish** (or share as **Anyone with the link can view**).
3. Paste the URL into **Connect Sheet** in the UI, or set `sheetUrl` permanently in `config.js`.

---

## Project Files

- `server.js` — Zero-dependency Node.js static server & `/api/sheet` CORS-free Google Sheets proxy
- `package.json` — Node project manifest (`npm start`, `npm run dev`)
- `index.html` — Page layout, hero KPIs, 3-view workspace, reader drawer, and connect modal
- `styles.css` — Light & Dark editorial design system
- `app.js` — Schema inference, KPI metrics, quick category tabs, 3 views, prose formatter, and search highlighting
- `csv-parser.js` — RFC-4180 CSV parser & multi-strategy sheet loader (Node proxy → CSV fetch → JSONP)
- `config.js` — Site branding, `sheetUrl`, default view, and auto-refresh interval
- `demo-data.js` — Built-in 260-row showcase dataset
