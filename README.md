# SheetCanvas

**Turn any public Google Sheet into a fast, SaaS-style reader & OpenRouter AI workspace — directly in your browser.**

**Live App:** [https://vedavyas1235.github.io/SheetCanvas/](https://vedavyas1235.github.io/SheetCanvas/)

---

## Previews (16:9)

### Rows View & Floating Horizontal Column Scroller (Dark Theme)
Automatically detects wide tables or zoomed-in viewports and reveals a floating, theme-matched bottom column scroller only when columns extend off-screen — hiding automatically when everything fits.

![SheetCanvas Rows View with Floating Horizontal Scroller](screenshots/rows-horizontal-scroller.png)

### 3-Pane Draggable Split Reader & AI Summary
Browse entries on the left, read long multi-paragraph descriptions in the center with clean typography, and generate pointwise OpenRouter AI summaries on the right (drag column dividers to resize; double-click to reset).

![SheetCanvas 3-Pane Split Reader & AI Summary](screenshots/split-reader-ai-dark.png)

### Cards View (Light Theme)
Switch seamlessly between Dark and Light themes or browse entries as clean summary cards with estimated reading times and instant category pills.

![SheetCanvas Cards View in Light Theme](screenshots/cards-light-theme.png)

---

## Key Features

- **Zero Row Limits (All Rows Loaded):**
  - **Rows View (Default):** Clean spreadsheet grid with automatic schema detection, badge formatting, inline `Read more` toggles, column visibility selector, `Cozy` / `Compact` density, and CSV export.
  - **Smart Bottom Horizontal Column Scroller:** Custom frosted pill scrollbar pinned at the bottom center of the viewport — syncs two-way with drag, track click, arrow buttons, and trackpad/touch scrolling, and hides automatically when all visible columns fit on screen (or when switching to Split/Cards views).
  - **3-Pane Draggable Split View:** Entries list, full editorial detail reader, and OpenRouter AI Summary side-by-side with draggable column resizers.
  - **Cards View & Slide-Over Detail Drawer:** Card layout plus a keyboard-accessible reader drawer (`←` / `→` row navigation, copy entry, and `#row=` deep links).
- **OpenRouter AI Summary (BYOK):**
  - Click **Connect AI** (red/green status dot) to paste your **OpenRouter API key** and choose or type **any OpenRouter model ID**.
  - Converts dense, unpunctuated spreadsheet descriptions into clean pointwise summaries with per-row caching and one-click regeneration.
- **Newest-First Recency & Filtering:**
  - Automatically infers date/relative-recency columns, sorts newest first, and supports instant search (`/`), dynamic dropdown filters, category quick pills, and date range presets (`Today`, `Last 7 Days`, `Last 30 Days`, `This Month`, or custom dates).
- **100% Browser-Side Privacy on GitHub Pages:**
  - Works completely statically at [https://vedavyas1235.github.io/SheetCanvas/](https://vedavyas1235.github.io/SheetCanvas/). Your Google Sheet link and OpenRouter API key are stored locally in your own browser's cookies and `localStorage` — never on an external database.

---

## Quick Start

1. Open **[https://vedavyas1235.github.io/SheetCanvas/](https://vedavyas1235.github.io/SheetCanvas/)**.
2. **Connect your Google Sheet:**
   - In Google Sheets, go to **File → Share → Publish to web** → pick your tab → **Comma-separated values (.csv)** → **Publish** (or set Share access to **Anyone with the link can view**).
   - Click **Connect Sheet** in SheetCanvas and paste the link (or preview immediately with the built-in 260-row showcase dataset).
3. *(Optional)* **Enable AI Summaries:**
   - Grab an API key from [openrouter.ai](https://openrouter.ai), click **Connect AI**, paste your key + model ID, and save. Opening any row automatically summarizes long descriptions.

---

## Running Locally (Optional)

Requires Node.js 18+ (zero external npm packages):

```bash
npm start
```

This runs the optional local proxy (`server.js` with `/api/sheet` and `/api/ai-summary`) for local testing. For normal usage, open **[https://vedavyas1235.github.io/SheetCanvas/](https://vedavyas1235.github.io/SheetCanvas/)** directly.

---

## Project Structure

- `index.html` — Minimal SaaS workspace, 3 views, floating horizontal scroller, Split resizers, Reader Drawer, and modals
- `styles.css` — Light & Dark minimal design system, theme-matched custom scrollbars, status dots, and Split grip styles
- `app.js` — Schema inference, sorting/filtering, Split resizers, two-way bottom horizontal scroller, OpenRouter AI client, and cookie/`localStorage` persistence
- `csv-parser.js` — RFC-4180 CSV parser and Google Sheets multi-strategy loader
- `config.js` — Optional default `sheetUrl`, site title, default view, and auto-refresh settings
- `demo-data.js` — Built-in 260-row demo dataset
- `favicon.svg` — SheetCanvas icon
- `server.js` & `package.json` — Optional zero-dependency local Node.js server
- `screenshots/` — `16:9` previews for Rows (horizontal scroller), Split AI Reader (Dark), and Cards (Light)
