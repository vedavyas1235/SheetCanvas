/**
 * SheetCanvas Core Application
 * - Row-first format with ALL matching rows loaded at once (no pagination)
 * - Auto-detects Date column & defaults to Date (Newest First)
 * - Date range / preset filter (Today, Last 7 Days, Last 30 Days, This Month, Custom)
 * - Inline Expand/Collapse for long descriptions + Slide-Over & Split Readers
 */
(function () {
  "use strict";

  const STORAGE_KEYS = {
    sheetUrl: "sheetcanvas_saved_url_v1",
    theme: "sheetcanvas_theme_v1",
    cachePrefix: "sheetcanvas_cache_v1_",
    aiConfig: "sheetcanvas_ai_config_v1",
    splitWidths: "sheetcanvas_split_widths_v1"
  };

  function setCookie(name, value, days = 365) {
    try {
      const maxAge = days * 86400;
      const secure =
        window.location && window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(
        value
      )}; path=/; max-age=${maxAge}; SameSite=Lax${secure}`;
    } catch (_) {}
  }

  function getCookie(name) {
    try {
      const prefix = encodeURIComponent(name) + "=";
      const parts = document.cookie ? document.cookie.split("; ") : [];
      for (const part of parts) {
        if (part.startsWith(prefix)) {
          return decodeURIComponent(part.slice(prefix.length));
        }
      }
    } catch (_) {}
    return "";
  }

  function deleteCookie(name) {
    try {
      document.cookie = `${encodeURIComponent(name)}=; path=/; max-age=0; SameSite=Lax`;
    } catch (_) {}
  }

  const config = window.SHEET_CONFIG || {};

  const state = {
    headers: [],
    hiddenCols: new Set(),
    expandedRowKeys: new Set(),
    rows: [],
    filteredRows: [],
    schema: {
      titleCol: null,
      dateCol: null,
      badgeCols: [],
      longTextCols: [],
      urlCols: [],
      metaCols: [],
      filterCols: [],
      primaryCategoryCol: null,
      ownerCol: null
    },
    isDemo: false,
    activeSheetUrl: "",
    lastSyncedAt: null,
    syncMethod: "",
    searchQuery: "",
    activeFilters: {},
    datePreset: "all", // "all" | "today" | "7d" | "30d" | "month" | "custom"
    dateFrom: "",
    dateTo: "",
    sortCol: "__rowNumber",
    sortDir: "desc",
    viewMode:
      config.defaultView === "cards" || config.defaultView === "split"
        ? config.defaultView
        : "table",
    tableCompact: false,
    activeRowIndexInFiltered: -1,
    splitSelectedRowNumber: null,
    refreshTimerId: null,
    ai: {
      apiKey: "",
      model: "openai/gpt-4o-mini",
      autoSummarize: true,
      cache: new Map(),
      abortController: null
    }
  };

  const el = {
    siteTitle: document.getElementById("site-title"),
    syncBadge: document.getElementById("sync-badge"),
    syncStatusText: document.getElementById("sync-status-text"),
    syncNowBtn: document.getElementById("sync-now-btn"),
    connectSheetBtn: document.getElementById("connect-sheet-btn"),
    connectSheetDot: document.getElementById("connect-sheet-dot"),
    connectSheetBtnLabel: document.getElementById("connect-sheet-btn-label"),
    connectAiBtn: document.getElementById("connect-ai-btn"),
    connectAiDot: document.getElementById("connect-ai-dot"),
    connectAiBtnLabel: document.getElementById("connect-ai-btn-label"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),
    themeIconSun: document.getElementById("theme-icon-sun"),
    themeIconMoon: document.getElementById("theme-icon-moon"),
    demoBanner: document.getElementById("demo-banner"),
    bannerConnectBtn: document.getElementById("banner-connect-btn"),
    bannerDismissBtn: document.getElementById("banner-dismiss-btn"),
    errorBanner: document.getElementById("error-banner"),
    errorBannerMessage: document.getElementById("error-banner-message"),
    errorDismissBtn: document.getElementById("error-dismiss-btn"),
    quickPillsBar: document.getElementById("quick-pills-bar"),
    searchInput: document.getElementById("search-input"),
    viewTableBtn: document.getElementById("view-table-btn"),
    viewSplitBtn: document.getElementById("view-split-btn"),
    viewCardsBtn: document.getElementById("view-cards-btn"),
    columnsBtn: document.getElementById("columns-btn"),
    columnsPopover: document.getElementById("columns-popover"),
    columnsResetBtn: document.getElementById("columns-reset-btn"),
    columnsChecklist: document.getElementById("columns-checklist"),
    exportCsvBtn: document.getElementById("export-csv-btn"),
    dynamicFilters: document.getElementById("dynamic-filters"),
    dateFilterGroup: document.getElementById("date-filter-group"),
    datePresetSelect: document.getElementById("date-preset-select"),
    dateCustomRange: document.getElementById("date-custom-range"),
    dateFromInput: document.getElementById("date-from-input"),
    dateToInput: document.getElementById("date-to-input"),
    sortSelect: document.getElementById("sort-select"),
    sortDirBtn: document.getElementById("sort-dir-btn"),
    densityToggleBtn: document.getElementById("density-toggle-btn"),
    clearFiltersBtn: document.getElementById("clear-filters-btn"),
    resultsSummary: document.getElementById("results-summary"),
    loadingState: document.getElementById("loading-state"),
    emptyState: document.getElementById("empty-state"),
    emptyResetBtn: document.getElementById("empty-reset-btn"),
    tableContainer: document.getElementById("table-container"),
    tableHscrollBar: document.getElementById("table-hscroll-bar"),
    tableHscrollTrack: document.getElementById("table-hscroll-track"),
    tableHscrollThumb: document.getElementById("table-hscroll-thumb"),
    tableHscrollLeft: document.getElementById("table-hscroll-left"),
    tableHscrollRight: document.getElementById("table-hscroll-right"),
    dataTable: document.getElementById("data-table"),
    tableHead: document.getElementById("table-head"),
    tableBody: document.getElementById("table-body"),
    splitContainer: document.getElementById("split-container"),
    splitList: document.getElementById("split-list"),
    splitResizer1: document.getElementById("split-resizer-1"),
    splitReader: document.getElementById("split-reader"),
    splitResizer2: document.getElementById("split-resizer-2"),
    splitAiDot: document.getElementById("split-ai-dot"),
    splitAiModelBadge: document.getElementById("split-ai-model-badge"),
    splitAiRegenBtn: document.getElementById("split-ai-regen-btn"),
    splitAiConnectBtn: document.getElementById("split-ai-connect-btn"),
    splitAiBody: document.getElementById("split-ai-body"),
    cardsContainer: document.getElementById("cards-container"),
    drawerBackdrop: document.getElementById("drawer-backdrop"),
    detailDrawer: document.getElementById("detail-drawer"),
    drawerRowBadge: document.getElementById("drawer-row-badge"),
    drawerReadTime: document.getElementById("drawer-read-time"),
    drawerPills: document.getElementById("drawer-pills"),
    drawerPrevBtn: document.getElementById("drawer-prev-btn"),
    drawerNextBtn: document.getElementById("drawer-next-btn"),
    drawerCloseBtn: document.getElementById("drawer-close-btn"),
    drawerTitle: document.getElementById("drawer-title"),
    drawerLinks: document.getElementById("drawer-links"),
    drawerFieldsGrid: document.getElementById("drawer-fields-grid"),
    drawerAiDot: document.getElementById("drawer-ai-dot"),
    drawerAiModelBadge: document.getElementById("drawer-ai-model-badge"),
    drawerAiRegenBtn: document.getElementById("drawer-ai-regen-btn"),
    drawerAiConnectBtn: document.getElementById("drawer-ai-connect-btn"),
    drawerAiBody: document.getElementById("drawer-ai-body"),
    drawerLongSections: document.getElementById("drawer-long-sections"),
    drawerCopyBtn: document.getElementById("drawer-copy-btn"),
    drawerShareBtn: document.getElementById("drawer-share-btn"),
    connectModalBackdrop: document.getElementById("connect-modal-backdrop"),
    connectModal: document.getElementById("connect-modal"),
    connectCloseBtn: document.getElementById("connect-close-btn"),
    connectForm: document.getElementById("connect-form"),
    sheetUrlInput: document.getElementById("sheet-url-input"),
    connectFeedback: document.getElementById("connect-feedback"),
    connectSubmitBtn: document.getElementById("connect-submit-btn"),
    sheetModalConnectAiBtn: document.getElementById("sheet-modal-connect-ai-btn"),
    useDemoBtn: document.getElementById("use-demo-btn"),
    localCsvInput: document.getElementById("local-csv-input"),
    configSnippetCode: document.getElementById("config-snippet-code"),
    copyConfigBtn: document.getElementById("copy-config-btn"),
    aiModalBackdrop: document.getElementById("ai-modal-backdrop"),
    aiModal: document.getElementById("ai-modal"),
    aiCloseBtn: document.getElementById("ai-close-btn"),
    aiForm: document.getElementById("ai-form"),
    aiKeyInput: document.getElementById("ai-key-input"),
    aiKeyToggleBtn: document.getElementById("ai-key-toggle-btn"),
    aiModelInput: document.getElementById("ai-model-input"),
    aiAutoCheck: document.getElementById("ai-auto-check"),
    aiFeedback: document.getElementById("ai-feedback"),
    aiSaveBtn: document.getElementById("ai-save-btn"),
    aiDisconnectBtn: document.getElementById("ai-disconnect-btn"),
    toast: document.getElementById("toast")
  };

  /* -------------------- Utilities -------------------- */

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function highlightText(text, query) {
    const safe = escapeHtml(text);
    const q = String(query || "").trim();
    if (!q || q.length < 2) return safe;
    const regex = new RegExp(`(${escapeRegex(escapeHtml(q))})`, "gi");
    return safe.replace(regex, '<mark class="search-hit">$1</mark>');
  }

  function linkifyAndHighlight(text, query) {
    let html = highlightText(text, query);
    html = html.replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    return html;
  }

  function formatRichProse(rawText, query) {
    const lines = String(rawText || "").split(/\r?\n/);
    const out = [];
    let listMode = null;

    const closeList = () => {
      if (listMode) {
        out.push(`</${listMode}>`);
        listMode = null;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }

      const ulMatch = line.match(/^(?:•|-|\*)\s+(.*)$/);
      const olMatch = line.match(/^\d+[.)]\s+(.*)$/);

      if (ulMatch) {
        if (listMode !== "ul") {
          closeList();
          out.push("<ul>");
          listMode = "ul";
        }
        out.push(`<li>${linkifyAndHighlight(ulMatch[1], query)}</li>`);
      } else if (olMatch) {
        if (listMode !== "ol") {
          closeList();
          out.push("<ol>");
          listMode = "ol";
        }
        out.push(`<li>${linkifyAndHighlight(olMatch[1], query)}</li>`);
      } else {
        closeList();
        if (line.length <= 70 && line.endsWith(":")) {
          out.push(`<p class="prose-subheading">${linkifyAndHighlight(line, query)}</p>`);
        } else {
          out.push(`<p>${linkifyAndHighlight(line, query)}</p>`);
        }
      }
    }
    closeList();
    return out.join("");
  }

  function isLikelyUrl(val) {
    return /^https?:\/\/\S+$/i.test(String(val || "").trim());
  }

  /**
   * Parses exact or relative date strings ("3 hours ago opened", "2 days ago",
   * "2026-11-30", "Nov 30, 2026") into exact timestamp in ms for sorting.
   */
  function parseRecencyMs(val) {
    const s = String(val || "").trim();
    if (!s || /^\d+$/.test(s)) return null;

    const lower = s.toLowerCase();
    const nowMs = Date.now();

    if (/\bjust now\b/.test(lower)) return nowMs;
    if (/\btoday\b/.test(lower)) return nowMs;
    if (/\byesterday\b/.test(lower)) return nowMs - 86400000;

    // Relative expressions like "3 hours ago opened", "25 mins ago", "2 days ago", "1 week ago", "2 months ago"
    const rel = lower.match(
      /(\d+)\s*(sec|second|min|minute|hr|hour|day|wk|week|mo|month|yr|year)s?\s*ago/i
    );
    if (rel) {
      const n = Number(rel[1]);
      const unit = rel[2].toLowerCase();
      let unitMs = 86400000;
      if (unit.startsWith("sec")) unitMs = 1000;
      else if (unit.startsWith("min")) unitMs = 60000;
      else if (unit.startsWith("h")) unitMs = 3600000;
      else if (unit.startsWith("d")) unitMs = 86400000;
      else if (unit.startsWith("w")) unitMs = 7 * 86400000;
      else if (unit.startsWith("mo")) unitMs = 30 * 86400000;
      else if (unit.startsWith("y")) unitMs = 365 * 86400000;
      return nowMs - n * unitMs;
    }

    // Explicit ISO YYYY-MM-DD (treat as local date to avoid UTC offset drift)
    const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
    if (iso) {
      const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
      return Number.isNaN(d.getTime()) ? null : d.getTime();
    }

    if (/[a-zA-Z]/.test(s) || /\d{1,4}[/-]\d{1,2}[/-]\d{2,4}/.test(s)) {
      const ms = Date.parse(s);
      if (!Number.isNaN(ms)) return ms;
    }
    return null;
  }

  /**
   * Parses date strings cleanly into local midnight timestamp (ms) for day-level filtering.
   */
  function parseDateTimestamp(val) {
    const ms = parseRecencyMs(val);
    if (ms === null) return null;
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }

  function toYmd(ms) {
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function hashTone(value) {
    const s = String(value || "");
    let h = 0;
    for (let i = 0; i < s.length; i++) {
      h = (h * 31 + s.charCodeAt(i)) >>> 0;
    }
    return h % 6;
  }

  function getInitials(name) {
    const parts = String(name || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function estimateReadMinutes(row) {
    const words = state.schema.longTextCols.reduce((acc, col) => {
      const text = String(row[col] || "").trim();
      return acc + (text ? text.split(/\s+/).length : 0);
    }, 0);
    if (words < 40) return null;
    const mins = Math.max(1, Math.round(words / 180));
    return `${mins} min read`;
  }

  function formatTime(date) {
    if (!date) return "";
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function debounce(fn, delay) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add("hidden");
    }, 2200);
  }

  /* -------------------- Theme -------------------- */

  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
    el.themeIconSun.classList.toggle("hidden", isDark);
    el.themeIconMoon.classList.toggle("hidden", !isDark);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, theme);
    } catch (_) {}
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEYS.theme);
    } catch (_) {}
    if (!saved && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      saved = "dark";
    }
    applyTheme(saved === "dark" ? "dark" : "light");
  }

  /* -------------------- Smart Schema Inference -------------------- */

  function analyzeSchema(headers, rows) {
    const overrides = config.columnOverrides || {};
    const sample = rows;

    const stats = headers.map((header) => {
      let nonEmpty = 0;
      let totalLen = 0;
      let maxLen = 0;
      let multilineCount = 0;
      let urlCount = 0;
      let dateCount = 0;
      const unique = new Set();

      for (const r of sample) {
        const val = String(r[header] || "").trim();
        if (!val) continue;
        nonEmpty++;
        totalLen += val.length;
        if (val.length > maxLen) maxLen = val.length;
        if (val.includes("\n")) multilineCount++;
        if (isLikelyUrl(val)) urlCount++;
        if (parseRecencyMs(val) !== null) dateCount++;
        if (unique.size <= 65) unique.add(val);
      }

      const avgLen = nonEmpty > 0 ? totalLen / nonEmpty : 0;
      return {
        header,
        nonEmpty,
        avgLen,
        maxLen,
        multilineCount,
        urlRatio: nonEmpty > 0 ? urlCount / nonEmpty : 0,
        dateRatio: nonEmpty > 0 ? dateCount / nonEmpty : 0,
        uniqueCount: unique.size
      };
    });

    const urlCols = Array.isArray(overrides.urlColumns)
      ? overrides.urlColumns.filter((c) => headers.includes(c))
      : stats.filter((s) => s.urlRatio >= 0.5).map((s) => s.header);

    let dateCol =
      overrides.dateColumn && headers.includes(overrides.dateColumn)
        ? overrides.dateColumn
        : null;

    if (!dateCol) {
      const dateHints = /(date|updated|created|posted|published|opened|ago|time|day)/i;
      const hintedDate = stats.find(
        (s) => !urlCols.includes(s.header) && dateHints.test(s.header) && s.dateRatio >= 0.35
      );
      const anyDate = stats.find(
        (s) => !urlCols.includes(s.header) && s.dateRatio >= 0.6
      );
      dateCol = (hintedDate || anyDate || {}).header || null;
    }

    let longTextCols = Array.isArray(overrides.longTextColumns)
      ? overrides.longTextColumns.filter((c) => headers.includes(c))
      : stats
          .filter(
            (s) =>
              !urlCols.includes(s.header) &&
              s.header !== dateCol &&
              (s.avgLen >= 85 || s.maxLen >= 180 || s.multilineCount >= 2)
          )
          .map((s) => s.header);

    let titleCol =
      overrides.titleColumn && headers.includes(overrides.titleColumn)
        ? overrides.titleColumn
        : null;

    if (!titleCol) {
      const titleHints = /^(title|role|job_title|position|name|project|item|topic|headline|subject)/i;
      const isIdCol = (h) => /(^id$|_id$|^id_)/i.test(h);
      const hinted = stats.find(
        (s) =>
          !isIdCol(s.header) &&
          !urlCols.includes(s.header) &&
          !longTextCols.includes(s.header) &&
          s.header !== dateCol &&
          titleHints.test(s.header)
      );
      const firstShort = stats.find(
        (s) =>
          !isIdCol(s.header) &&
          !urlCols.includes(s.header) &&
          !longTextCols.includes(s.header) &&
          s.header !== dateCol
      );
      titleCol = (hinted || firstShort || stats[0] || {}).header || null;
    }

    const badgeCols = Array.isArray(overrides.badgeColumns)
      ? overrides.badgeColumns.filter((c) => headers.includes(c))
      : stats
          .filter(
            (s) =>
              s.header !== titleCol &&
              s.header !== dateCol &&
              !urlCols.includes(s.header) &&
              !longTextCols.includes(s.header) &&
              s.nonEmpty > 0 &&
              s.uniqueCount >= 2 &&
              s.uniqueCount <= 40 &&
              s.avgLen <= 36
          )
          .slice(0, 3)
          .map((s) => s.header);

    if (longTextCols.length === 0) {
      const candidate = stats
        .filter((s) => s.header !== titleCol && s.header !== dateCol && !urlCols.includes(s.header))
        .sort((a, b) => b.avgLen - a.avgLen)[0];
      if (candidate && candidate.avgLen > 45) {
        longTextCols = [candidate.header];
      }
    }

    const metaCols = headers.filter(
      (h) =>
        h !== titleCol &&
        !badgeCols.includes(h) &&
        !longTextCols.includes(h) &&
        !urlCols.includes(h)
    );

    const ownerCol =
      metaCols.find((h) => /^(owner|author|lead|assignee|contact|by|manager)/i.test(h)) ||
      null;

    return {
      titleCol,
      dateCol,
      badgeCols,
      longTextCols,
      urlCols,
      metaCols,
      filterCols: badgeCols.slice(0, 3),
      primaryCategoryCol: badgeCols[0] || null,
      ownerCol
    };
  }

  function getVisibleHeaders() {
    return state.headers.filter((h) => !state.hiddenCols.has(h));
  }

  /* -------------------- Quick Pills -------------------- */

  function renderQuickPills() {
    const catCol = state.schema.primaryCategoryCol;
    if (!catCol) {
      el.quickPillsBar.classList.add("hidden");
      return;
    }

    const counts = new Map();
    for (const r of state.rows) {
      const val = String(r[catCol] || "").trim();
      if (val) counts.set(val, (counts.get(val) || 0) + 1);
    }

    if (counts.size < 2 || counts.size > 16) {
      el.quickPillsBar.classList.add("hidden");
      return;
    }

    el.quickPillsBar.classList.remove("hidden");
    const activeVal = state.activeFilters[catCol] || "";

    const entries = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    const pills = [
      `<button class="quick-pill ${activeVal === "" ? "active" : ""}" data-cat="" type="button">
        <span>All ${escapeHtml(catCol)}</span>
        <span class="quick-pill-count">${state.rows.length}</span>
      </button>`
    ];

    for (const [val, count] of entries) {
      pills.push(
        `<button class="quick-pill ${activeVal === val ? "active" : ""}" data-cat="${escapeHtml(
          val
        )}" type="button">
          <span>${escapeHtml(val)}</span>
          <span class="quick-pill-count">${count}</span>
        </button>`
      );
    }

    el.quickPillsBar.innerHTML = pills.join("");
    el.quickPillsBar.querySelectorAll(".quick-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.getAttribute("data-cat") || "";
        if (val) {
          state.activeFilters[catCol] = val;
        } else {
          delete state.activeFilters[catCol];
        }
        const select = document.getElementById(
          `filter-${catCol.replace(/[^a-z0-9]/gi, "_")}`
        );
        if (select) select.value = val;
        applyFiltersAndRender();
      });
    });
  }

  /* -------------------- Data Loading & Sync -------------------- */

  function setSyncPill(mode, text) {
    el.syncBadge.classList.remove("is-live", "is-syncing");
    if (mode === "live") el.syncBadge.classList.add("is-live");
    if (mode === "syncing") el.syncBadge.classList.add("is-syncing");
    el.syncStatusText.textContent = text;
  }

  function showError(msg) {
    el.errorBannerMessage.textContent = msg;
    el.errorBanner.classList.remove("hidden");
  }

  function hideError() {
    el.errorBanner.classList.add("hidden");
  }

  function saveCache(url, data) {
    try {
      localStorage.setItem(
        STORAGE_KEYS.cachePrefix + url,
        JSON.stringify({
          savedAt: Date.now(),
          headers: data.headers,
          rows: data.rows
        })
      );
    } catch (_) {}
  }

  function readCache(url) {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.cachePrefix + url);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function hydrateDataset(data, { isDemo, sheetUrl, method }) {
    state.headers = data.headers || [];
    state.hiddenCols.clear();
    state.expandedRowKeys.clear();
    state.rows = data.rows || [];
    state.isDemo = Boolean(isDemo);
    state.activeSheetUrl = sheetUrl || "";
    state.lastSyncedAt = new Date();
    state.syncMethod = method || "";
    state.schema = analyzeSchema(state.headers, state.rows);
    state.activeFilters = {};
    state.datePreset = "all";
    state.dateFrom = "";
    state.dateTo = "";
    state.splitSelectedRowNumber = null;

    // Default sort: Date column Newest First (or Sheet Row Order if no date column)
    if (state.schema.dateCol) {
      state.sortCol = state.schema.dateCol;
      state.sortDir = "desc";
    } else {
      state.sortCol = "__rowNumber";
      state.sortDir = "desc";
    }

    el.demoBanner.classList.toggle("hidden", !state.isDemo);

    buildDynamicControls();
    buildColumnsChecklist();
    applyFiltersAndRender();
    checkDeepLinkRow();

    if (state.isDemo) {
      setSyncPill("demo", `Demo · ${state.rows.length} rows`);
      setDotState(el.connectSheetDot, false);
      el.connectSheetBtnLabel.textContent = "Connect Sheet";
    } else if (method === "local-csv") {
      setSyncPill("live", `CSV · ${state.rows.length} rows`);
      setDotState(el.connectSheetDot, true);
      el.connectSheetBtnLabel.textContent = "Sheet Connected";
    } else {
      setSyncPill("live", `${state.rows.length} rows · ${formatTime(state.lastSyncedAt)}`);
      setDotState(el.connectSheetDot, true);
      el.connectSheetBtnLabel.textContent = "Sheet Connected";
    }
  }

  async function loadFromGoogleSheet(url, { silent = false, forceRefresh = false } = {}) {
    if (!silent) {
      setSyncPill("syncing", "Syncing Google Sheet...");
      if (state.rows.length === 0) {
        el.loadingState.classList.remove("hidden");
      }
    }
    hideError();

    if (!silent && state.rows.length === 0) {
      const cached = readCache(url);
      if (cached && cached.headers && cached.rows) {
        hydrateDataset(cached, { isDemo: false, sheetUrl: url, method: "cache" });
        el.loadingState.classList.add("hidden");
      }
    }

    try {
      const result = await window.SheetSync.loadGoogleSheet(url, { forceRefresh });
      saveCache(url, result);
      hydrateDataset(result, {
        isDemo: false,
        sheetUrl: url,
        method: result.method
      });
      el.loadingState.classList.add("hidden");
      scheduleAutoRefresh();
      if (forceRefresh) {
        showToast(`Synced ${result.rows.length} live rows`);
      }
      return result;
    } catch (err) {
      el.loadingState.classList.add("hidden");
      if (state.rows.length === 0) {
        loadDemoMode();
      } else {
        setSyncPill("demo", "Sync paused (check link)");
      }
      showError(`Could not sync Google Sheet: ${err.message || "Unknown error"}`);
      throw err;
    }
  }

  function loadDemoMode() {
    const demo = window.DemoSheetData.generateDemoDataset(260);
    hydrateDataset(demo, { isDemo: true, sheetUrl: "", method: "demo" });
    el.loadingState.classList.add("hidden");
    clearAutoRefresh();
  }

  function clearAutoRefresh() {
    if (state.refreshTimerId) {
      clearInterval(state.refreshTimerId);
      state.refreshTimerId = null;
    }
  }

  function scheduleAutoRefresh() {
    clearAutoRefresh();
    const mins = Number(config.autoRefreshMinutes || 0);
    if (!state.isDemo && state.activeSheetUrl && mins > 0) {
      state.refreshTimerId = setInterval(() => {
        loadFromGoogleSheet(state.activeSheetUrl, { silent: true }).catch(() => {});
      }, mins * 60 * 1000);
    }
  }

  /* -------------------- Controls & Filtering -------------------- */

  function buildColumnsChecklist() {
    el.columnsChecklist.innerHTML = "";
    state.headers.forEach((h) => {
      const label = document.createElement("label");
      label.className = "col-check-item";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = !state.hiddenCols.has(h);
      cb.addEventListener("change", () => {
        if (cb.checked) {
          state.hiddenCols.delete(h);
        } else {
          if (getVisibleHeaders().length <= 1) {
            cb.checked = true;
            showToast("At least one column must stay visible");
            return;
          }
          state.hiddenCols.add(h);
        }
        renderCurrentView();
      });
      const span = document.createElement("span");
      span.textContent = h;
      label.appendChild(cb);
      label.appendChild(span);
      el.columnsChecklist.appendChild(label);
    });
  }

  function buildDynamicControls() {
    el.dynamicFilters.innerHTML = "";
    state.schema.filterCols.forEach((col) => {
      const values = Array.from(
        new Set(state.rows.map((r) => String(r[col] || "").trim()).filter(Boolean))
      ).sort((a, b) => a.localeCompare(b));

      if (values.length === 0) return;

      const wrap = document.createElement("div");
      wrap.className = "select-group";

      const label = document.createElement("label");
      label.className = "select-label";
      label.textContent = col;
      const selectId = `filter-${col.replace(/[^a-z0-9]/gi, "_")}`;
      label.setAttribute("for", selectId);

      const select = document.createElement("select");
      select.className = "select-control";
      select.id = selectId;

      const allOpt = document.createElement("option");
      allOpt.value = "";
      allOpt.textContent = `All (${values.length})`;
      select.appendChild(allOpt);

      values.forEach((v) => {
        const opt = document.createElement("option");
        opt.value = v;
        opt.textContent = v;
        select.appendChild(opt);
      });

      select.addEventListener("change", () => {
        if (select.value) {
          state.activeFilters[col] = select.value;
        } else {
          delete state.activeFilters[col];
        }
        applyFiltersAndRender();
      });

      wrap.appendChild(label);
      wrap.appendChild(select);
      el.dynamicFilters.appendChild(wrap);
    });

    // Show/hide Date Filter controls based on detected date column
    const hasDate = Boolean(state.schema.dateCol);
    el.dateFilterGroup.classList.toggle("hidden", !hasDate);
    el.datePresetSelect.value = state.datePreset;
    el.dateCustomRange.classList.toggle("hidden", state.datePreset !== "custom");
    el.dateFromInput.value = state.dateFrom;
    el.dateToInput.value = state.dateTo;

    // Sort select
    el.sortSelect.innerHTML = "";
    if (state.schema.dateCol) {
      const dateOpt = document.createElement("option");
      dateOpt.value = state.schema.dateCol;
      dateOpt.textContent = `${state.schema.dateCol} (Date)`;
      el.sortSelect.appendChild(dateOpt);
    }

    const sheetOrderOpt = document.createElement("option");
    sheetOrderOpt.value = "__rowNumber";
    sheetOrderOpt.textContent = "Sheet Row Order";
    el.sortSelect.appendChild(sheetOrderOpt);

    state.headers.forEach((h) => {
      if (h === state.schema.dateCol) return;
      const opt = document.createElement("option");
      opt.value = h;
      opt.textContent = h;
      el.sortSelect.appendChild(opt);
    });
    el.sortSelect.value = state.sortCol;
    updateSortDirButton();
  }

  function updateSortDirButton() {
    const isDateSort = state.sortCol === state.schema.dateCol;
    if (isDateSort) {
      el.sortDirBtn.textContent = state.sortDir === "desc" ? "↓ Newest" : "↑ Oldest";
    } else {
      el.sortDirBtn.textContent = state.sortDir === "asc" ? "↑ Asc" : "↓ Desc";
    }
  }

  function matchesDateFilter(row) {
    const dateCol = state.schema.dateCol;
    if (!dateCol || state.datePreset === "all") return true;

    const ts = parseDateTimestamp(row[dateCol]);
    if (ts === null) return false;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const DAY = 86400000;

    if (state.datePreset === "today") {
      return ts === todayStart;
    }
    if (state.datePreset === "7d") {
      return ts >= todayStart - 6 * DAY && ts <= todayStart;
    }
    if (state.datePreset === "30d") {
      return ts >= todayStart - 29 * DAY && ts <= todayStart;
    }
    if (state.datePreset === "month") {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      return ts >= monthStart && ts <= todayStart;
    }
    if (state.datePreset === "custom") {
      if (state.dateFrom) {
        const fromTs = parseDateTimestamp(state.dateFrom);
        if (fromTs !== null && ts < fromTs) return false;
      }
      if (state.dateTo) {
        const toTs = parseDateTimestamp(state.dateTo);
        if (toTs !== null && ts > toTs) return false;
      }
      return true;
    }
    return true;
  }

  function applyFiltersAndRender() {
    const query = state.searchQuery.trim().toLowerCase();
    const activeFilterEntries = Object.entries(state.activeFilters);

    const filtered = state.rows.filter((row) => {
      for (const [col, targetVal] of activeFilterEntries) {
        if (String(row[col] || "").trim() !== targetVal) return false;
      }
      if (!matchesDateFilter(row)) return false;
      if (!query) return true;
      for (const h of state.headers) {
        if (String(row[h] || "").toLowerCase().includes(query)) return true;
      }
      return false;
    });

    const col = state.sortCol;
    const dir = state.sortDir === "asc" ? 1 : -1;
    const isDateSort = col === state.schema.dateCol;

    filtered.sort((a, b) => {
      if (col === "__rowNumber") return (a.__rowNumber - b.__rowNumber) * dir;

      const va = String(a[col] || "").trim();
      const vb = String(b[col] || "").trim();

      if (isDateSort) {
        const ta = parseRecencyMs(va);
        const tb = parseRecencyMs(vb);
        if (ta !== null && tb !== null) {
          if (ta !== tb) return (ta - tb) * dir;
          return a.__rowNumber - b.__rowNumber;
        }
        if (ta !== null) return -1;
        if (tb !== null) return 1;
      }

      if (va === vb) return a.__rowNumber - b.__rowNumber;
      const na = Number(va);
      const nb = Number(vb);
      if (va !== "" && vb !== "" && !Number.isNaN(na) && !Number.isNaN(nb)) {
        return (na - nb) * dir;
      }
      return va.localeCompare(vb, undefined, { numeric: true, sensitivity: "base" }) * dir;
    });

    state.filteredRows = filtered;

    const hasActiveControls =
      Boolean(query) ||
      activeFilterEntries.length > 0 ||
      state.datePreset !== "all";
    el.clearFiltersBtn.classList.toggle("hidden", !hasActiveControls);

    renderQuickPills();
    renderCurrentView();
  }

  /* -------------------- Rendering (All Rows Loaded, No Pagination) -------------------- */

  function renderCurrentView() {
    const totalAll = state.rows.length;
    const totalFiltered = state.filteredRows.length;

    el.resultsSummary.innerHTML =
      totalFiltered === totalAll
        ? `<strong>${totalFiltered}</strong> rows · ${getVisibleHeaders().length} columns`
        : `<strong>${totalFiltered}</strong> of ${totalAll} rows`;

    el.densityToggleBtn.classList.toggle("hidden", state.viewMode !== "table");

    if (totalFiltered === 0) {
      el.tableBody.innerHTML = "";
      el.splitList.innerHTML = "";
      el.splitReader.innerHTML = "";
      el.cardsContainer.innerHTML = "";
      el.tableContainer.classList.add("hidden");
      el.splitContainer.classList.add("hidden");
      el.cardsContainer.classList.add("hidden");
      el.emptyState.classList.remove("hidden");
      updateTableHScrollUi();
      return;
    }

    el.emptyState.classList.add("hidden");

    el.tableContainer.classList.toggle("hidden", state.viewMode !== "table");
    el.splitContainer.classList.toggle("hidden", state.viewMode !== "split");
    el.cardsContainer.classList.toggle("hidden", state.viewMode !== "cards");

    if (state.viewMode === "table") {
      renderTable(state.filteredRows);
    } else if (state.viewMode === "split") {
      renderSplitView(state.filteredRows);
    } else {
      renderCards(state.filteredRows);
    }
    requestAnimationFrame(updateTableHScrollUi);
  }

  function renderTable(items) {
    const visibleHeaders = getVisibleHeaders();
    const { titleCol, dateCol, badgeCols, longTextCols, urlCols } = state.schema;
    const q = state.searchQuery;

    el.dataTable.classList.toggle("is-compact", state.tableCompact);

    const thHtml = visibleHeaders
      .map((h) => {
        const indicator =
          state.sortCol === h ? (state.sortDir === "asc" ? " ↑" : " ↓") : "";
        return `<th data-col="${escapeHtml(h)}">${escapeHtml(h)}${indicator}</th>`;
      })
      .join("");
    el.tableHead.innerHTML = `<tr><th>#</th>${thHtml}</tr>`;

    el.tableHead.querySelectorAll("th[data-col]").forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.getAttribute("data-col");
        if (state.sortCol === col) {
          state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
        } else {
          state.sortCol = col;
          state.sortDir = col === dateCol ? "desc" : "asc";
        }
        el.sortSelect.value = state.sortCol;
        updateSortDirButton();
        applyFiltersAndRender();
      });
    });

    const isIdCol = (h) => /(^id$|_id$|^id_)/i.test(h);

    const fragment = document.createDocumentFragment();
    items.forEach((row, idx) => {
      const tr = document.createElement("tr");

      const rowNumTd = document.createElement("td");
      rowNumTd.className = "table-rownum-cell";
      rowNumTd.textContent = row.__rowNumber;
      tr.appendChild(rowNumTd);

      visibleHeaders.forEach((h) => {
        const td = document.createElement("td");
        const val = String(row[h] || "").trim();

        if (!val) {
          td.innerHTML = '<span class="table-empty-dash">—</span>';
        } else if (isIdCol(h)) {
          td.className = "table-id-cell";
          td.innerHTML = highlightText(val, q);
        } else if (h === titleCol) {
          td.className = "table-title-cell";
          td.innerHTML = highlightText(val, q);
        } else if (h === dateCol) {
          td.className = "table-date-cell";
          td.innerHTML = highlightText(val, q);
        } else if (badgeCols.includes(h)) {
          const tone = hashTone(h + ":" + val);
          td.innerHTML = `<span class="pill pill-tone-${tone}">${highlightText(val, q)}</span>`;
        } else if (urlCols.includes(h) && isLikelyUrl(val)) {
          td.className = "table-compact-cell";
          td.innerHTML = `<a class="table-ext-link" href="${escapeHtml(
            val
          )}" target="_blank" rel="noopener noreferrer">Open ↗</a>`;
        } else if (longTextCols.includes(h)) {
          td.className = "table-long-cell";
          const cellKey = `${row.__rowNumber}:${h}`;
          const isExpanded = state.expandedRowKeys.has(cellKey);
          const clampDiv = document.createElement("div");
          clampDiv.className = `table-long-clamp${isExpanded ? " is-expanded" : ""}`;
          clampDiv.innerHTML = highlightText(val, q);
          td.appendChild(clampDiv);

          if (val.length > 140) {
            const toggleBtn = document.createElement("button");
            toggleBtn.type = "button";
            toggleBtn.className = "row-expand-btn";
            toggleBtn.textContent = isExpanded ? "Show less" : "Read more";
            toggleBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              if (state.expandedRowKeys.has(cellKey)) {
                state.expandedRowKeys.delete(cellKey);
                clampDiv.classList.remove("is-expanded");
                toggleBtn.textContent = "Read more";
              } else {
                state.expandedRowKeys.add(cellKey);
                clampDiv.classList.add("is-expanded");
                toggleBtn.textContent = "Show less";
              }
            });
            td.appendChild(toggleBtn);
          }
        } else {
          td.innerHTML = highlightText(val, q);
        }

        tr.appendChild(td);
      });

      tr.querySelectorAll(".table-ext-link").forEach((a) => {
        a.addEventListener("click", (e) => e.stopPropagation());
      });
      tr.addEventListener("click", () => openDrawer(idx));
      fragment.appendChild(tr);
    });

    el.tableBody.innerHTML = "";
    el.tableBody.appendChild(fragment);
  }

  function renderCards(items) {
    const visibleSet = new Set(getVisibleHeaders());
    const { titleCol, badgeCols, longTextCols, urlCols, metaCols, ownerCol } = state.schema;
    const primaryLongCol = longTextCols.find((c) => visibleSet.has(c)) || null;
    const primaryUrlCol = urlCols.find((c) => visibleSet.has(c)) || null;
    const q = state.searchQuery;

    const fragment = document.createDocumentFragment();

    items.forEach((row, idx) => {
      const card = document.createElement("article");
      card.className = "row-card";
      card.tabIndex = 0;
      card.setAttribute("role", "button");

      const titleVal = (titleCol && row[titleCol]) || `Row #${row.__rowNumber}`;
      card.setAttribute("aria-label", `Open details for ${titleVal}`);

      const pillsHtml = badgeCols
        .filter((col) => visibleSet.has(col))
        .map((col) => {
          const v = String(row[col] || "").trim();
          if (!v) return "";
          const tone = hashTone(col + ":" + v);
          return `<span class="pill pill-tone-${tone}">${highlightText(v, q)}</span>`;
        })
        .filter(Boolean)
        .join("");

      const readTime = estimateReadMinutes(row);
      const readPillHtml = readTime ? `<span class="read-time-pill">${readTime}</span>` : "";

      const metaParts = [];
      if (ownerCol && visibleSet.has(ownerCol) && row[ownerCol]) {
        const owner = row[ownerCol];
        metaParts.push(
          `<span class="avatar-chip"><span class="avatar-circle">${escapeHtml(
            getInitials(owner)
          )}</span><span>${highlightText(owner, q)}</span></span>`
        );
      }

      metaCols
        .filter((col) => col !== ownerCol && visibleSet.has(col))
        .slice(0, 2)
        .forEach((col) => {
          const v = String(row[col] || "").trim();
          if (!v) return;
          metaParts.push(
            `<span class="card-meta-item"><span class="card-meta-key">${escapeHtml(
              col
            )}:</span> ${highlightText(v, q)}</span>`
          );
        });

      const descText = primaryLongCol ? String(row[primaryLongCol] || "").trim() : "";
      const descHtml = descText
        ? `<p class="card-description">${highlightText(descText, q)}</p>`
        : "";

      const linkVal = primaryUrlCol ? String(row[primaryUrlCol] || "").trim() : "";
      const linkBtnHtml = isLikelyUrl(linkVal)
        ? `<a class="btn btn-secondary btn-sm card-ext-link" href="${escapeHtml(
            linkVal
          )}" target="_blank" rel="noopener noreferrer">Open Link ↗</a>`
        : "";

      card.innerHTML = `
        <div class="card-top">
          <div class="card-pills">${pillsHtml}</div>
          <div class="card-row-meta">
            ${readPillHtml}
            <span class="card-row-num">#${row.__rowNumber}</span>
          </div>
        </div>
        <h3 class="card-title">${highlightText(titleVal, q)}</h3>
        ${metaParts.length ? `<div class="card-meta-grid">${metaParts.join("")}</div>` : ""}
        ${descHtml}
        <div class="card-footer">
          <span class="read-more-hint">Read full entry →</span>
          ${linkBtnHtml}
        </div>
      `;

      const extLink = card.querySelector(".card-ext-link");
      if (extLink) extLink.addEventListener("click", (e) => e.stopPropagation());

      card.addEventListener("click", () => openDrawer(idx));
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openDrawer(idx);
        }
      });

      fragment.appendChild(card);
    });

    el.cardsContainer.innerHTML = "";
    el.cardsContainer.appendChild(fragment);
  }

  function renderSplitView(items) {
    const { titleCol, badgeCols, longTextCols } = state.schema;
    const primaryLongCol = longTextCols[0] || null;
    const q = state.searchQuery;

    let selectedItem = items.find((r) => r.__rowNumber === state.splitSelectedRowNumber);
    if (!selectedItem && items.length > 0) {
      selectedItem = items[0];
      state.splitSelectedRowNumber = selectedItem.__rowNumber;
    }

    const listFragment = document.createDocumentFragment();
    items.forEach((row) => {
      const isSelected = selectedItem && row.__rowNumber === selectedItem.__rowNumber;

      const item = document.createElement("div");
      item.className = `split-item${isSelected ? " active" : ""}`;
      item.tabIndex = 0;
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", String(Boolean(isSelected)));

      const titleVal = (titleCol && row[titleCol]) || `Row #${row.__rowNumber}`;
      const firstBadgeCol = badgeCols[0];
      const badgeVal = firstBadgeCol ? String(row[firstBadgeCol] || "").trim() : "";
      const badgeHtml = badgeVal
        ? `<span class="pill pill-tone-${hashTone(firstBadgeCol + ":" + badgeVal)}">${escapeHtml(
            badgeVal
          )}</span>`
        : "";
      const snippet = primaryLongCol ? String(row[primaryLongCol] || "").trim() : "";

      item.innerHTML = `
        <div class="split-item-top">
          ${badgeHtml}
          <span class="card-row-num">#${row.__rowNumber}</span>
        </div>
        <h4 class="split-item-title">${highlightText(titleVal, q)}</h4>
        ${snippet ? `<p class="split-item-snippet">${highlightText(snippet, q)}</p>` : ""}
      `;

      const selectThis = () => {
        state.splitSelectedRowNumber = row.__rowNumber;
        renderSplitView(items);
      };

      item.addEventListener("click", selectThis);
      item.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          selectThis();
        }
      });

      listFragment.appendChild(item);
    });

    el.splitList.innerHTML = "";
    el.splitList.appendChild(listFragment);

    if (selectedItem) {
      renderSplitReaderPane(selectedItem);
    }
  }

  function renderSplitReaderPane(row) {
    const visibleSet = new Set(getVisibleHeaders());
    const { titleCol, badgeCols, longTextCols, urlCols, metaCols } = state.schema;
    const q = state.searchQuery;

    const pillsHtml = badgeCols
      .filter((col) => visibleSet.has(col))
      .map((col) => {
        const v = String(row[col] || "").trim();
        if (!v) return "";
        return `<span class="pill pill-tone-${hashTone(col + ":" + v)}">${escapeHtml(
          col
        )}: ${escapeHtml(v)}</span>`;
      })
      .filter(Boolean)
      .join("");

    const readTime = estimateReadMinutes(row);
    const titleVal = (titleCol && row[titleCol]) || `Row #${row.__rowNumber}`;

    const linksHtml = urlCols
      .filter((col) => visibleSet.has(col))
      .map((col) => {
        const v = String(row[col] || "").trim();
        if (!isLikelyUrl(v)) return "";
        return `<a class="btn btn-primary btn-sm" href="${escapeHtml(
          v
        )}" target="_blank" rel="noopener noreferrer">${escapeHtml(col)} ↗</a>`;
      })
      .filter(Boolean)
      .join("");

    const fieldsHtml = metaCols
      .filter((col) => visibleSet.has(col))
      .map((col) => {
        const v = String(row[col] || "").trim();
        if (!v) return "";
        return `
          <div class="drawer-field-box">
            <div class="drawer-field-label">${escapeHtml(col)}</div>
            <div class="drawer-field-value">${highlightText(v, q)}</div>
          </div>
        `;
      })
      .filter(Boolean)
      .join("");

    const longHtml = longTextCols
      .filter((col) => visibleSet.has(col))
      .map((col) => {
        const v = String(row[col] || "").trim();
        if (!v) return "";
        return `
          <section class="long-section-card">
            <h3 class="long-section-heading">${escapeHtml(col)}</h3>
            <div class="long-section-prose">${formatRichProse(v, q)}</div>
          </section>
        `;
      })
      .filter(Boolean)
      .join("");

    el.splitReader.innerHTML = `
      <div class="split-reader-topbar">
        <div class="drawer-header-meta">
          <span class="row-badge">Row #${row.__rowNumber}</span>
          ${readTime ? `<span class="read-time-pill">${readTime}</span>` : ""}
          <div class="drawer-pills">${pillsHtml}</div>
        </div>
        <button id="split-copy-btn" class="btn btn-secondary btn-sm" type="button">Copy Entry</button>
      </div>
      <h2 class="drawer-title">${highlightText(titleVal, q)}</h2>
      ${linksHtml ? `<div class="drawer-links">${linksHtml}</div>` : ""}
      ${fieldsHtml ? `<div class="drawer-fields-grid">${fieldsHtml}</div>` : ""}
      ${longHtml ? `<div class="drawer-long-sections">${longHtml}</div>` : ""}
    `;

    const copyBtn = document.getElementById("split-copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => copyRowToClipboard(row));
    }

    renderAiPanelForRow(row, {
      bodyEl: el.splitAiBody,
      dotEl: el.splitAiDot,
      badgeEl: el.splitAiModelBadge,
      regenBtn: el.splitAiRegenBtn,
      connectBtn: el.splitAiConnectBtn
    });
  }

  /* -------------------- AI Summary (OpenRouter) -------------------- */

  function setDotState(dotEl, isConnected) {
    if (!dotEl) return;
    dotEl.classList.toggle("is-green", Boolean(isConnected));
    dotEl.classList.toggle("is-red", !isConnected);
  }

  function loadSavedAiConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.aiConfig) || getCookie(STORAGE_KEYS.aiConfig);
      if (raw) {
        const parsed = JSON.parse(raw);
        state.ai.apiKey = String(parsed.apiKey || "").trim();
        state.ai.model = String(parsed.model || "openai/gpt-4o-mini").trim();
        state.ai.autoSummarize = parsed.autoSummarize !== false;
      }
    } catch (_) {}
    updateAiStatusUi();
  }

  function saveAiConfig(apiKey, model, autoSummarize) {
    state.ai.apiKey = String(apiKey || "").trim();
    state.ai.model = String(model || "").trim();
    state.ai.autoSummarize = Boolean(autoSummarize);
    const payload = JSON.stringify({
      apiKey: state.ai.apiKey,
      model: state.ai.model,
      autoSummarize: state.ai.autoSummarize
    });
    try {
      if (state.ai.apiKey) {
        localStorage.setItem(STORAGE_KEYS.aiConfig, payload);
        setCookie(STORAGE_KEYS.aiConfig, payload);
      } else {
        localStorage.removeItem(STORAGE_KEYS.aiConfig);
        deleteCookie(STORAGE_KEYS.aiConfig);
      }
    } catch (_) {}
    updateAiStatusUi();
  }

  function updateAiStatusUi() {
    const connected = Boolean(state.ai.apiKey && state.ai.model);
    el.connectAiBtn.classList.toggle("is-connected", connected);
    setDotState(el.connectAiDot, connected);
    el.connectAiBtnLabel.textContent = connected ? "AI Ready" : "Connect AI";
    setDotState(el.splitAiDot, connected);
    setDotState(el.drawerAiDot, connected);
    if (el.splitAiModelBadge) {
      el.splitAiModelBadge.textContent = connected ? state.ai.model : "OpenRouter not configured";
    }
    if (el.drawerAiModelBadge) {
      el.drawerAiModelBadge.textContent = connected ? state.ai.model : "OpenRouter not configured";
    }
  }

  function buildRowPromptText(row) {
    return state.headers
      .map((h) => {
        const val = String(row[h] || "").trim();
        return val ? `${h}: ${val}` : "";
      })
      .filter(Boolean)
      .join("\n\n");
  }

  function formatInlineMd(escapedText) {
    return escapedText
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1 ↗</a>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function formatAiMarkdown(mdText) {
    const lines = String(mdText || "").split(/\r?\n/);
    const out = ['<div class="ai-summary-content">'];
    let inList = false;

    const closeList = () => {
      if (inList) {
        out.push("</ul>");
        inList = false;
      }
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }

      const headingMatch = line.match(/^#{1,4}\s+(.*)$/);
      const boldOnlyHeading = line.match(/^\*\*([^*]+)\*\*:?$/);
      const bulletMatch = line.match(/^(?:[-•*]|\d+[.)])\s+(.*)$/);

      if (headingMatch) {
        closeList();
        out.push(`<h4>${formatInlineMd(escapeHtml(headingMatch[1]))}</h4>`);
      } else if (boldOnlyHeading) {
        closeList();
        out.push(`<h4>${escapeHtml(boldOnlyHeading[1])}</h4>`);
      } else if (bulletMatch) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li>${formatInlineMd(escapeHtml(bulletMatch[1]))}</li>`);
      } else {
        closeList();
        out.push(`<p>${formatInlineMd(escapeHtml(line))}</p>`);
      }
    }

    closeList();
    out.push("</div>");
    return out.join("");
  }

  async function callOpenRouterSummary(rowText, signal) {
    const { apiKey, model } = state.ai;

    // 1. Try local Node proxy first when served over http/https (skip on static-only hosts like github.io)
    const isStaticHost =
      window.location &&
      /(github\.io|netlify\.app|vercel\.app|pages\.dev)$/i.test(window.location.hostname || "");

    if (
      !isStaticHost &&
      window.location &&
      (window.location.protocol === "http:" || window.location.protocol === "https:")
    ) {
      try {
        const res = await fetch("/api/ai-summary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({ apiKey, model, rowText })
        });
        const ct = res.headers.get("content-type") || "";
        if (ct.includes("application/json")) {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || `HTTP ${res.status}`);
          }
          if (data.summary) return data;
        }
      } catch (err) {
        if (err.name === "AbortError") throw err;
        // If explicit OpenRouter API error from proxy, surface it
        if (err.message && !err.message.includes("Failed to fetch")) {
          throw err;
        }
      }
    }

    // 2. Direct OpenRouter API fallback for static hosting
    const directRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "X-Title": "SheetCanvas AI Summary"
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 700,
        messages: [
          {
            role: "system",
            content:
              "You summarize messy, unpunctuated spreadsheet rows and long job/project descriptions into ultra-clean, scannable bullet points so a reader does not need to read the giant raw paragraph. Output clear markdown sections with concise bullet points (- ). Focus on: 1) Quick Takeaway (1 sentence), 2) Key Details & Requirements (4-6 bullets), 3) Tech Stack / Skills / Criteria (if present), 4) Location, Compensation, or Next Steps (if present). Do not invent facts not in the text."
          },
          {
            role: "user",
            content: `Summarize this spreadsheet entry clearly in bullet points:\n\n${rowText.slice(
              0,
              14000
            )}`
          }
        ]
      })
    });
    const directData = await directRes.json().catch(() => ({}));
    if (!directRes.ok) {
      throw new Error(
        (directData.error && (directData.error.message || directData.error)) ||
          `OpenRouter returned HTTP ${directRes.status}`
      );
    }
    const summary =
      directData.choices &&
      directData.choices[0] &&
      directData.choices[0].message &&
      directData.choices[0].message.content
        ? String(directData.choices[0].message.content).trim()
        : "";
    if (!summary) throw new Error("Model returned an empty summary.");
    return { summary, model: directData.model || model };
  }

  async function renderAiPanelForRow(
    row,
    { bodyEl, dotEl, badgeEl, regenBtn, connectBtn },
    { forceRefresh = false } = {}
  ) {
    if (!bodyEl || !row) return;
    const connected = Boolean(state.ai.apiKey && state.ai.model);
    setDotState(dotEl, connected);
    badgeEl.textContent = connected ? state.ai.model : "OpenRouter not configured";
    connectBtn.textContent = connected ? "Model" : "Connect AI";
    regenBtn.classList.toggle("hidden", !connected);

    if (!connected) {
      bodyEl.innerHTML = `
        <div class="ai-empty-box">
          <p>Paste your <strong>OpenRouter API key</strong> and preferred model name to automatically turn long, unpunctuated descriptions into clear bullet points whenever you open a row.</p>
          <button class="btn btn-ai btn-sm inline-connect-ai-btn" type="button">✦ Connect OpenRouter AI</button>
        </div>
      `;
      const btn = bodyEl.querySelector(".inline-connect-ai-btn");
      if (btn) btn.addEventListener("click", openAiModal);
      return;
    }

    const rowText = buildRowPromptText(row);
    const cacheKey = `${row.__rowNumber}:${state.ai.model}:${hashTone(rowText)}:${rowText.length}`;

    if (!forceRefresh && state.ai.cache.has(cacheKey)) {
      bodyEl.innerHTML = formatAiMarkdown(state.ai.cache.get(cacheKey));
      return;
    }

    if (!forceRefresh && !state.ai.autoSummarize) {
      bodyEl.innerHTML = `
        <div class="ai-empty-box">
          <p>Ready to summarize Row #${row.__rowNumber} with <code>${escapeHtml(
            state.ai.model
          )}</code>.</p>
          <button class="btn btn-ai btn-sm inline-run-ai-btn" type="button">✦ Summarize This Row</button>
        </div>
      `;
      const runBtn = bodyEl.querySelector(".inline-run-ai-btn");
      if (runBtn) {
        runBtn.addEventListener("click", () =>
          renderAiPanelForRow(
            row,
            { bodyEl, badgeEl, regenBtn, connectBtn },
            { forceRefresh: true }
          )
        );
      }
      return;
    }

    if (state.ai.abortController) {
      state.ai.abortController.abort();
    }
    const controller = new AbortController();
    state.ai.abortController = controller;

    bodyEl.innerHTML = `
      <div class="ai-loading-box" aria-live="polite">
        <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:4px;">Summarizing Row #${row.__rowNumber} with ${escapeHtml(
      state.ai.model
    )}...</div>
        <div class="ai-loading-line" style="width:92%"></div>
        <div class="ai-loading-line" style="width:78%"></div>
        <div class="ai-loading-line" style="width:86%"></div>
        <div class="ai-loading-line" style="width:64%"></div>
      </div>
    `;

    try {
      const result = await callOpenRouterSummary(rowText, controller.signal);
      state.ai.cache.set(cacheKey, result.summary);
      // Only update if this row is still active
      bodyEl.innerHTML = formatAiMarkdown(result.summary);
    } catch (err) {
      if (err.name === "AbortError") return;
      bodyEl.innerHTML = `
        <div class="ai-error-box">
          <strong>AI Summary failed:</strong> ${escapeHtml(err.message || "Request error")}
        </div>
      `;
    }
  }

  /* -------------------- Detail Reader Drawer -------------------- */

  function openDrawer(filteredIndex) {
    if (filteredIndex < 0 || filteredIndex >= state.filteredRows.length) return;
    state.activeRowIndexInFiltered = filteredIndex;
    const row = state.filteredRows[filteredIndex];
    const { titleCol, badgeCols, longTextCols, urlCols, metaCols } = state.schema;
    const q = state.searchQuery;

    el.drawerRowBadge.textContent = `Row #${row.__rowNumber}`;
    const readTime = estimateReadMinutes(row);
    el.drawerReadTime.textContent = readTime || "Quick entry";
    el.drawerReadTime.classList.toggle("hidden", !readTime);

    el.drawerPills.innerHTML = badgeCols
      .map((col) => {
        const v = String(row[col] || "").trim();
        if (!v) return "";
        const tone = hashTone(col + ":" + v);
        return `<span class="pill pill-tone-${tone}">${escapeHtml(col)}: ${escapeHtml(v)}</span>`;
      })
      .filter(Boolean)
      .join("");

    el.drawerTitle.innerHTML = highlightText(
      (titleCol && row[titleCol]) || `Row #${row.__rowNumber}`,
      q
    );

    const linksHtml = urlCols
      .map((col) => {
        const v = String(row[col] || "").trim();
        if (!isLikelyUrl(v)) return "";
        return `<a class="btn btn-primary btn-sm" href="${escapeHtml(
          v
        )}" target="_blank" rel="noopener noreferrer">${escapeHtml(col)} ↗</a>`;
      })
      .filter(Boolean)
      .join("");
    el.drawerLinks.innerHTML = linksHtml;
    el.drawerLinks.classList.toggle("hidden", !linksHtml);

    const fieldsHtml = metaCols
      .map((col) => {
        const v = String(row[col] || "").trim();
        if (!v) return "";
        return `
          <div class="drawer-field-box">
            <div class="drawer-field-label">${escapeHtml(col)}</div>
            <div class="drawer-field-value">${highlightText(v, q)}</div>
          </div>
        `;
      })
      .filter(Boolean)
      .join("");
    el.drawerFieldsGrid.innerHTML = fieldsHtml;
    el.drawerFieldsGrid.classList.toggle("hidden", !fieldsHtml);

    const longHtml = longTextCols
      .map((col) => {
        const v = String(row[col] || "").trim();
        if (!v) return "";
        return `
          <section class="long-section-card">
            <h3 class="long-section-heading">${escapeHtml(col)}</h3>
            <div class="long-section-prose">${formatRichProse(v, q)}</div>
          </section>
        `;
      })
      .filter(Boolean)
      .join("");
    el.drawerLongSections.innerHTML = longHtml;

    el.drawerPrevBtn.disabled = filteredIndex <= 0;
    el.drawerNextBtn.disabled = filteredIndex >= state.filteredRows.length - 1;

    try {
      history.replaceState(null, "", `#row=${row.__rowNumber}`);
    } catch (_) {}

    el.drawerBackdrop.classList.remove("hidden");
    el.detailDrawer.classList.remove("hidden");
    document.body.style.overflow = "hidden";

    renderAiPanelForRow(row, {
      bodyEl: el.drawerAiBody,
      dotEl: el.drawerAiDot,
      badgeEl: el.drawerAiModelBadge,
      regenBtn: el.drawerAiRegenBtn,
      connectBtn: el.drawerAiConnectBtn
    });
  }

  function closeDrawer() {
    el.drawerBackdrop.classList.add("hidden");
    el.detailDrawer.classList.add("hidden");
    document.body.style.overflow = "";
    state.activeRowIndexInFiltered = -1;
    try {
      if (window.location.hash.startsWith("#row=")) {
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    } catch (_) {}
  }

  function checkDeepLinkRow() {
    const match = window.location.hash.match(/^#row=(\d+)$/);
    if (!match) return;
    const rowNum = Number(match[1]);
    const idx = state.filteredRows.findIndex((r) => r.__rowNumber === rowNum);
    if (idx !== -1) {
      openDrawer(idx);
    }
  }

  async function copyRowToClipboard(row) {
    if (!row) return;
    const formatted = state.headers.map((h) => `${h}: ${row[h] || ""}`).join("\n");
    try {
      await navigator.clipboard.writeText(formatted);
      showToast(`Copied Row #${row.__rowNumber} to clipboard`);
    } catch (_) {}
  }

  /* -------------------- Connect Modal -------------------- */

  function updateConfigSnippet(url) {
    const cleanUrl = String(url || "").trim();
    el.configSnippetCode.textContent = `sheetUrl: "${cleanUrl}"`;
  }

  function openConnectModal() {
    el.sheetUrlInput.value = state.activeSheetUrl || "";
    el.connectFeedback.classList.add("hidden");
    updateConfigSnippet(el.sheetUrlInput.value);
    el.connectModalBackdrop.classList.remove("hidden");
    el.connectModal.classList.remove("hidden");
    el.sheetUrlInput.focus();
  }

  function closeConnectModal() {
    el.connectModalBackdrop.classList.add("hidden");
    el.connectModal.classList.add("hidden");
  }

  function showConnectFeedback(msg, isError) {
    el.connectFeedback.textContent = msg;
    el.connectFeedback.classList.remove("hidden", "is-error", "is-success");
    el.connectFeedback.classList.add(isError ? "is-error" : "is-success");
  }

  /* -------------------- Connect AI Modal -------------------- */

  function openAiModal() {
    el.aiKeyInput.value = state.ai.apiKey || "";
    el.aiModelInput.value = state.ai.model || "openai/gpt-4o-mini";
    el.aiAutoCheck.checked = state.ai.autoSummarize;
    el.aiFeedback.classList.add("hidden");
    el.aiModalBackdrop.classList.remove("hidden");
    el.aiModal.classList.remove("hidden");
    if (!el.aiKeyInput.value) el.aiKeyInput.focus();
    else el.aiModelInput.focus();
  }

  function closeAiModal() {
    el.aiModalBackdrop.classList.add("hidden");
    el.aiModal.classList.add("hidden");
  }

  function showAiFeedback(msg, isError) {
    el.aiFeedback.textContent = msg;
    el.aiFeedback.classList.remove("hidden", "is-error", "is-success");
    el.aiFeedback.classList.add(isError ? "is-error" : "is-success");
  }

  /* -------------------- CSV Export -------------------- */

  function exportFilteredCsv() {
    if (state.filteredRows.length === 0) return;
    const visibleHeaders = getVisibleHeaders();
    const escapeCell = (val) => {
      const s = String(val || "");
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [visibleHeaders.map(escapeCell).join(",")];
    state.filteredRows.forEach((row) => {
      lines.push(visibleHeaders.map((h) => escapeCell(row[h])).join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sheetcanvas-export-${toYmd(Date.now())}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${state.filteredRows.length} rows as CSV`);
  }

  /* -------------------- Event Wiring -------------------- */

  function setActiveView(mode) {
    state.viewMode = mode;
    el.viewTableBtn.classList.toggle("active", mode === "table");
    el.viewSplitBtn.classList.toggle("active", mode === "split");
    el.viewCardsBtn.classList.toggle("active", mode === "cards");
    renderCurrentView();
  }

  function bindEvents() {
    el.themeToggleBtn.addEventListener("click", () => {
      const curr = document.documentElement.getAttribute("data-theme");
      applyTheme(curr === "dark" ? "light" : "dark");
    });

    el.syncNowBtn.addEventListener("click", () => {
      if (state.activeSheetUrl) {
        loadFromGoogleSheet(state.activeSheetUrl, { forceRefresh: true }).catch(() => {});
      } else {
        openConnectModal();
      }
    });

    el.connectSheetBtn.addEventListener("click", openConnectModal);
    el.connectAiBtn.addEventListener("click", openAiModal);
    el.splitAiConnectBtn.addEventListener("click", openAiModal);
    el.drawerAiConnectBtn.addEventListener("click", openAiModal);
    el.sheetModalConnectAiBtn.addEventListener("click", () => {
      closeConnectModal();
      openAiModal();
    });

    el.splitAiRegenBtn.addEventListener("click", () => {
      const row = state.filteredRows.find((r) => r.__rowNumber === state.splitSelectedRowNumber);
      if (row) {
        renderAiPanelForRow(
          row,
          {
            bodyEl: el.splitAiBody,
            dotEl: el.splitAiDot,
            badgeEl: el.splitAiModelBadge,
            regenBtn: el.splitAiRegenBtn,
            connectBtn: el.splitAiConnectBtn
          },
          { forceRefresh: true }
        );
      }
    });

    el.drawerAiRegenBtn.addEventListener("click", () => {
      const row = state.filteredRows[state.activeRowIndexInFiltered];
      if (row) {
        renderAiPanelForRow(
          row,
          {
            bodyEl: el.drawerAiBody,
            dotEl: el.drawerAiDot,
            badgeEl: el.drawerAiModelBadge,
            regenBtn: el.drawerAiRegenBtn,
            connectBtn: el.drawerAiConnectBtn
          },
          { forceRefresh: true }
        );
      }
    });

    el.bannerConnectBtn.addEventListener("click", openConnectModal);
    el.bannerDismissBtn.addEventListener("click", () => {
      el.demoBanner.classList.add("hidden");
    });
    el.errorDismissBtn.addEventListener("click", hideError);

    el.searchInput.addEventListener(
      "input",
      debounce(() => {
        state.searchQuery = el.searchInput.value;
        applyFiltersAndRender();
      }, 140)
    );

    el.viewTableBtn.addEventListener("click", () => setActiveView("table"));
    el.viewSplitBtn.addEventListener("click", () => setActiveView("split"));
    el.viewCardsBtn.addEventListener("click", () => setActiveView("cards"));

    el.columnsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      el.columnsPopover.classList.toggle("hidden");
    });
    el.columnsPopover.addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("click", () => {
      el.columnsPopover.classList.add("hidden");
    });
    el.columnsResetBtn.addEventListener("click", () => {
      state.hiddenCols.clear();
      buildColumnsChecklist();
      renderCurrentView();
    });

    el.densityToggleBtn.addEventListener("click", () => {
      state.tableCompact = !state.tableCompact;
      el.densityToggleBtn.textContent = state.tableCompact ? "Compact" : "Cozy";
      renderCurrentView();
    });

    // Date filter events
    el.datePresetSelect.addEventListener("change", () => {
      state.datePreset = el.datePresetSelect.value;
      el.dateCustomRange.classList.toggle("hidden", state.datePreset !== "custom");
      applyFiltersAndRender();
    });
    el.dateFromInput.addEventListener("change", () => {
      state.dateFrom = el.dateFromInput.value;
      applyFiltersAndRender();
    });
    el.dateToInput.addEventListener("change", () => {
      state.dateTo = el.dateToInput.value;
      applyFiltersAndRender();
    });

    el.sortSelect.addEventListener("change", () => {
      state.sortCol = el.sortSelect.value;
      state.sortDir = state.sortCol === state.schema.dateCol ? "desc" : "asc";
      updateSortDirButton();
      applyFiltersAndRender();
    });

    el.sortDirBtn.addEventListener("click", () => {
      state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
      updateSortDirButton();
      applyFiltersAndRender();
    });

    const resetAllFilters = () => {
      state.searchQuery = "";
      el.searchInput.value = "";
      state.activeFilters = {};
      el.dynamicFilters.querySelectorAll("select").forEach((s) => {
        s.value = "";
      });
      state.datePreset = "all";
      state.dateFrom = "";
      state.dateTo = "";
      el.datePresetSelect.value = "all";
      el.dateCustomRange.classList.add("hidden");
      el.dateFromInput.value = "";
      el.dateToInput.value = "";
      applyFiltersAndRender();
    };

    el.clearFiltersBtn.addEventListener("click", resetAllFilters);
    el.emptyResetBtn.addEventListener("click", resetAllFilters);
    el.exportCsvBtn.addEventListener("click", exportFilteredCsv);

    el.drawerBackdrop.addEventListener("click", closeDrawer);
    el.drawerCloseBtn.addEventListener("click", closeDrawer);
    el.drawerPrevBtn.addEventListener("click", () => {
      if (state.activeRowIndexInFiltered > 0) {
        openDrawer(state.activeRowIndexInFiltered - 1);
      }
    });
    el.drawerNextBtn.addEventListener("click", () => {
      if (state.activeRowIndexInFiltered < state.filteredRows.length - 1) {
        openDrawer(state.activeRowIndexInFiltered + 1);
      }
    });

    el.drawerCopyBtn.addEventListener("click", () => {
      const row = state.filteredRows[state.activeRowIndexInFiltered];
      copyRowToClipboard(row);
    });

    el.drawerShareBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast("Shareable row link copied");
      } catch (_) {}
    });

    el.connectCloseBtn.addEventListener("click", closeConnectModal);
    el.connectModalBackdrop.addEventListener("click", closeConnectModal);
    el.sheetUrlInput.addEventListener("input", () => {
      updateConfigSnippet(el.sheetUrlInput.value);
    });

    el.connectForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const rawUrl = el.sheetUrlInput.value.trim();
      if (!rawUrl) return;
      el.connectSubmitBtn.disabled = true;
      el.connectSubmitBtn.textContent = "Connecting...";
      showConnectFeedback("Fetching live rows from Google Sheets...", false);
      try {
        const res = await loadFromGoogleSheet(rawUrl, { forceRefresh: true });
        try {
          localStorage.setItem(STORAGE_KEYS.sheetUrl, rawUrl);
          setCookie(STORAGE_KEYS.sheetUrl, rawUrl);
        } catch (_) {}
        showConnectFeedback(
          `Connected! Loaded ${res.rows.length} rows and ${res.headers.length} columns.`,
          false
        );
        setTimeout(() => closeConnectModal(), 700);
      } catch (err) {
        showConnectFeedback(err.message || "Unable to load sheet.", true);
      } finally {
        el.connectSubmitBtn.disabled = false;
        el.connectSubmitBtn.textContent = "Connect & Sync";
      }
    });

    el.useDemoBtn.addEventListener("click", () => {
      try {
        localStorage.removeItem(STORAGE_KEYS.sheetUrl);
        deleteCookie(STORAGE_KEYS.sheetUrl);
      } catch (_) {}
      loadDemoMode();
      closeConnectModal();
    });

    el.localCsvInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = window.SheetSync.parseCSV(String(reader.result || ""));
        if (parsed.headers.length === 0) {
          showConnectFeedback("That CSV file appears empty.", true);
          return;
        }
        hydrateDataset(parsed, {
          isDemo: false,
          sheetUrl: "",
          method: "local-csv"
        });
        showToast(`Loaded ${parsed.rows.length} rows from ${file.name}`);
        closeConnectModal();
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    el.copyConfigBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(el.configSnippetCode.textContent);
        showToast("Config snippet copied");
      } catch (_) {}
    });

    // Connect AI modal events
    el.aiCloseBtn.addEventListener("click", closeAiModal);
    el.aiModalBackdrop.addEventListener("click", closeAiModal);
    el.aiKeyToggleBtn.addEventListener("click", () => {
      const isHidden = el.aiKeyInput.type === "password";
      el.aiKeyInput.type = isHidden ? "text" : "password";
      el.aiKeyToggleBtn.textContent = isHidden ? "Hide" : "Show";
    });
    document.querySelectorAll(".preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        el.aiModelInput.value = chip.getAttribute("data-model") || "";
      });
    });
    el.aiForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const key = el.aiKeyInput.value.trim();
      const model = el.aiModelInput.value.trim();
      if (!key || !model) {
        showAiFeedback("Please enter both your OpenRouter API key and model name.", true);
        return;
      }
      saveAiConfig(key, model, el.aiAutoCheck.checked);
      showAiFeedback(`AI Summary connected with ${model}!`, false);
      showToast(`AI Summary enabled (${model})`);
      setTimeout(() => {
        closeAiModal();
        // Refresh currently open drawer or split view immediately
        if (!el.detailDrawer.classList.contains("hidden") && state.activeRowIndexInFiltered >= 0) {
          const row = state.filteredRows[state.activeRowIndexInFiltered];
          if (row) {
            renderAiPanelForRow(row, {
              bodyEl: el.drawerAiBody,
              dotEl: el.drawerAiDot,
              badgeEl: el.drawerAiModelBadge,
              regenBtn: el.drawerAiRegenBtn,
              connectBtn: el.drawerAiConnectBtn
            });
          }
        } else if (state.viewMode === "split" && state.splitSelectedRowNumber !== null) {
          const row = state.filteredRows.find((r) => r.__rowNumber === state.splitSelectedRowNumber);
          if (row) {
            renderAiPanelForRow(row, {
              bodyEl: el.splitAiBody,
              dotEl: el.splitAiDot,
              badgeEl: el.splitAiModelBadge,
              regenBtn: el.splitAiRegenBtn,
              connectBtn: el.splitAiConnectBtn
            });
          }
        }
      }, 450);
    });
    el.aiDisconnectBtn.addEventListener("click", () => {
      saveAiConfig("", "openai/gpt-4o-mini", true);
      state.ai.cache.clear();
      el.aiKeyInput.value = "";
      showAiFeedback("AI key cleared from this browser.", false);
      if (state.viewMode === "split" && state.splitSelectedRowNumber !== null) {
        const row = state.filteredRows.find((r) => r.__rowNumber === state.splitSelectedRowNumber);
        if (row) {
          renderAiPanelForRow(row, {
            bodyEl: el.splitAiBody,
            dotEl: el.splitAiDot,
            badgeEl: el.splitAiModelBadge,
            regenBtn: el.splitAiRegenBtn,
            connectBtn: el.splitAiConnectBtn
          });
        }
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== el.searchInput && !isAnyOverlayOpen()) {
        e.preventDefault();
        el.searchInput.focus();
        return;
      }
      if (e.key === "Escape") {
        el.columnsPopover.classList.add("hidden");
        if (!el.aiModal.classList.contains("hidden")) {
          closeAiModal();
        } else if (!el.connectModal.classList.contains("hidden")) {
          closeConnectModal();
        } else if (!el.detailDrawer.classList.contains("hidden")) {
          closeDrawer();
        }
        return;
      }
      if (!el.detailDrawer.classList.contains("hidden")) {
        if (e.key === "ArrowLeft") el.drawerPrevBtn.click();
        else if (e.key === "ArrowRight") el.drawerNextBtn.click();
      }
    });
  }

  function isAnyOverlayOpen() {
    return (
      !el.detailDrawer.classList.contains("hidden") ||
      !el.connectModal.classList.contains("hidden") ||
      !el.aiModal.classList.contains("hidden")
    );
  }

  /* -------------------- Split View Resizers -------------------- */

  const SPLIT_DEFAULTS = { col1: 270, col3: 380 };

  function loadSplitWidths() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.splitWidths);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Number(parsed.col1) >= 160 && Number(parsed.col3) >= 200) {
          applySplitWidths(Number(parsed.col1), Number(parsed.col3), false);
          return;
        }
      }
    } catch (_) {}
    applySplitWidths(SPLIT_DEFAULTS.col1, SPLIT_DEFAULTS.col3, false);
  }

  function applySplitWidths(col1, col3, persist = true) {
    if (!el.splitContainer) return;
    el.splitContainer.style.setProperty("--split-col1", `${Math.round(col1)}px`);
    el.splitContainer.style.setProperty("--split-col3", `${Math.round(col3)}px`);
    if (persist) {
      try {
        localStorage.setItem(
          STORAGE_KEYS.splitWidths,
          JSON.stringify({ col1: Math.round(col1), col3: Math.round(col3) })
        );
      } catch (_) {}
    }
  }

  function initSplitResizers() {
    loadSplitWidths();

    const attachResizer = (resizerEl, which) => {
      if (!resizerEl) return;

      const getCurrentCols = () => {
        const rect = el.splitContainer.getBoundingClientRect();
        const col1 = el.splitList.getBoundingClientRect().width || SPLIT_DEFAULTS.col1;
        const col3 =
          document.getElementById("split-ai-panel").getBoundingClientRect().width ||
          SPLIT_DEFAULTS.col3;
        return { totalWidth: rect.width, col1, col3 };
      };

      resizerEl.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const startX = e.clientX;
        const { totalWidth, col1: startCol1, col3: startCol3 } = getCurrentCols();
        const minCol1 = 160;
        const minCol2 = 200;
        const minCol3 = 200;
        const resizersWidth = 24;

        resizerEl.classList.add("is-dragging");
        document.body.classList.add("is-resizing-split");

        const onMove = (moveEvent) => {
          const dx = moveEvent.clientX - startX;
          if (which === 1) {
            const maxCol1 = Math.max(minCol1, totalWidth - resizersWidth - startCol3 - minCol2);
            const nextCol1 = Math.min(maxCol1, Math.max(minCol1, startCol1 + dx));
            applySplitWidths(nextCol1, startCol3, false);
          } else {
            const maxCol3 = Math.max(minCol3, totalWidth - resizersWidth - startCol1 - minCol2);
            const nextCol3 = Math.min(maxCol3, Math.max(minCol3, startCol3 - dx));
            applySplitWidths(startCol1, nextCol3, false);
          }
        };

        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          resizerEl.classList.remove("is-dragging");
          document.body.classList.remove("is-resizing-split");
          const final = getCurrentCols();
          applySplitWidths(final.col1, final.col3, true);
        };

        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });

      resizerEl.addEventListener("dblclick", () => {
        applySplitWidths(SPLIT_DEFAULTS.col1, SPLIT_DEFAULTS.col3, true);
        showToast("Split column widths reset");
      });

      resizerEl.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const step = e.shiftKey ? 48 : 20;
        const delta = e.key === "ArrowRight" ? step : -step;
        const { totalWidth, col1, col3 } = getCurrentCols();
        const resizersWidth = 24;
        if (which === 1) {
          const maxCol1 = Math.max(160, totalWidth - resizersWidth - col3 - 200);
          applySplitWidths(Math.min(maxCol1, Math.max(160, col1 + delta)), col3, true);
        } else {
          const maxCol3 = Math.max(200, totalWidth - resizersWidth - col1 - 200);
          applySplitWidths(col1, Math.min(maxCol3, Math.max(200, col3 - delta)), true);
        }
      });
    };

    attachResizer(el.splitResizer1, 1);
    attachResizer(el.splitResizer2, 2);
  }

  function updateTableHScrollUi() {
    if (!el.tableHscrollBar || !el.tableContainer || !el.tableHscrollTrack || !el.tableHscrollThumb) {
      return;
    }
    const tableVisible =
      state.viewMode === "table" &&
      !el.tableContainer.classList.contains("hidden") &&
      state.filteredRows.length > 0;
    if (!tableVisible) {
      el.tableHscrollBar.classList.add("hidden");
      return;
    }

    const clientW = el.tableContainer.clientWidth;
    const scrollW = el.tableContainer.scrollWidth;
    const maxScroll = Math.max(0, scrollW - clientW);
    if (maxScroll <= 2) {
      el.tableHscrollBar.classList.add("hidden");
      return;
    }

    el.tableHscrollBar.classList.remove("hidden");
    const trackW = el.tableHscrollTrack.clientWidth || 1;
    const ratio = clientW / Math.max(1, scrollW);
    const thumbW = Math.max(36, Math.min(trackW, Math.round(trackW * ratio)));
    const maxTravel = Math.max(1, trackW - thumbW);
    const progress = Math.max(0, Math.min(1, el.tableContainer.scrollLeft / maxScroll));
    const thumbLeft = Math.round(maxTravel * progress);

    el.tableHscrollThumb.style.width = `${thumbW}px`;
    el.tableHscrollThumb.style.transform = `translateX(${thumbLeft}px)`;
    el.tableHscrollTrack.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
    if (el.tableHscrollLeft) el.tableHscrollLeft.disabled = el.tableContainer.scrollLeft <= 1;
    if (el.tableHscrollRight) el.tableHscrollRight.disabled = el.tableContainer.scrollLeft >= maxScroll - 1;
  }

  function initTableHorizontalScroller() {
    if (!el.tableHscrollBar || !el.tableContainer || !el.tableHscrollTrack || !el.tableHscrollThumb) {
      return;
    }

    el.tableContainer.addEventListener("scroll", updateTableHScrollUi, { passive: true });
    window.addEventListener("resize", updateTableHScrollUi);

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => updateTableHScrollUi());
      ro.observe(el.tableContainer);
      if (el.dataTable) ro.observe(el.dataTable);
    }

    let dragging = false;
    let startX = 0;
    let startScrollLeft = 0;

    el.tableHscrollThumb.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      startX = e.clientX;
      startScrollLeft = el.tableContainer.scrollLeft;
      el.tableHscrollBar.classList.add("is-dragging");
      try {
        el.tableHscrollThumb.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    el.tableHscrollThumb.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const maxScroll = Math.max(0, el.tableContainer.scrollWidth - el.tableContainer.clientWidth);
      const trackW = el.tableHscrollTrack.clientWidth || 1;
      const thumbW = el.tableHscrollThumb.offsetWidth || 36;
      const maxTravel = Math.max(1, trackW - thumbW);
      const dx = e.clientX - startX;
      el.tableContainer.scrollLeft = Math.max(
        0,
        Math.min(maxScroll, startScrollLeft + (dx * maxScroll) / maxTravel)
      );
    });

    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      el.tableHscrollBar.classList.remove("is-dragging");
    };
    el.tableHscrollThumb.addEventListener("pointerup", endDrag);
    el.tableHscrollThumb.addEventListener("pointercancel", endDrag);

    el.tableHscrollTrack.addEventListener("click", (e) => {
      if (e.target === el.tableHscrollThumb) return;
      const rect = el.tableHscrollTrack.getBoundingClientRect();
      const thumbW = el.tableHscrollThumb.offsetWidth || 36;
      const maxTravel = Math.max(1, rect.width - thumbW);
      const clickPos = Math.max(0, Math.min(maxTravel, e.clientX - rect.left - thumbW / 2));
      const maxScroll = Math.max(0, el.tableContainer.scrollWidth - el.tableContainer.clientWidth);
      el.tableContainer.scrollTo({
        left: (clickPos / maxTravel) * maxScroll,
        behavior: "smooth"
      });
    });

    el.tableHscrollTrack.addEventListener("keydown", (e) => {
      const step = Math.max(120, Math.round(el.tableContainer.clientWidth * 0.25));
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        el.tableContainer.scrollBy({ left: -step, behavior: "smooth" });
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        el.tableContainer.scrollBy({ left: step, behavior: "smooth" });
      }
    });

    const scrollStep = (dir) => {
      const step = Math.max(180, Math.round(el.tableContainer.clientWidth * 0.45));
      el.tableContainer.scrollBy({ left: dir * step, behavior: "smooth" });
    };
    if (el.tableHscrollLeft) el.tableHscrollLeft.addEventListener("click", () => scrollStep(-1));
    if (el.tableHscrollRight) el.tableHscrollRight.addEventListener("click", () => scrollStep(1));
  }

  /* -------------------- Bootstrap -------------------- */

  function init() {
    initTheme();
    loadSavedAiConfig();
    initSplitResizers();
    initTableHorizontalScroller();
    bindEvents();

    if (config.siteTitle) {
      el.siteTitle.textContent = config.siteTitle;
      document.title = config.siteTitle;
    }

    setActiveView(state.viewMode);

    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get("sheet");
    let savedUrl = "";
    try {
      savedUrl =
        localStorage.getItem(STORAGE_KEYS.sheetUrl) ||
        getCookie(STORAGE_KEYS.sheetUrl) ||
        "";
    } catch (_) {}

    const initialUrl = (paramUrl || savedUrl || config.sheetUrl || "").trim();

    if (initialUrl) {
      loadFromGoogleSheet(initialUrl).catch(() => {});
    } else {
      loadDemoMode();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
