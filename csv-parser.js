/**
 * RFC-4180 CSV Parser & Google Sheets URL Resolver
 * Handles multiline quoted fields, escaped quotes (""), commas inside cells,
 * and normalizes various Google Sheets URL formats into live fetchable endpoints.
 */
(function (global) {
  "use strict";

  /**
   * Parses raw CSV text into { headers: string[], rows: Object[] }.
   * Properly supports multiline text inside quoted cells (essential for long descriptions).
   */
  function parseCSV(text) {
    if (!text || typeof text !== "string") {
      return { headers: [], rows: [] };
    }

    // Strip UTF-8 BOM if present
    const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

    const matrix = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];

      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(field);
          field = "";
        } else if (ch === "\r") {
          if (clean[i + 1] === "\n") {
            i++;
          }
          row.push(field);
          matrix.push(row);
          row = [];
          field = "";
        } else if (ch === "\n") {
          row.push(field);
          matrix.push(row);
          row = [];
          field = "";
        } else {
          field += ch;
        }
      }
    }

    // Push trailing field/row
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      matrix.push(row);
    }

    // Filter out completely empty rows
    const nonEmpty = matrix.filter((r) =>
      r.some((cell) => String(cell).trim() !== "")
    );

    if (nonEmpty.length === 0) {
      return { headers: [], rows: [] };
    }

    // Build deduplicated headers
    const rawHeaders = nonEmpty[0].map((h, idx) => {
      const trimmed = String(h || "").trim();
      return trimmed || `Column ${idx + 1}`;
    });

    const seen = new Map();
    const headers = rawHeaders.map((h) => {
      const count = seen.get(h) || 0;
      seen.set(h, count + 1);
      return count === 0 ? h : `${h} (${count + 1})`;
    });

    const rows = [];
    for (let r = 1; r < nonEmpty.length; r++) {
      const cells = nonEmpty[r];
      const obj = { __rowNumber: r + 1 };
      for (let c = 0; c < headers.length; c++) {
        obj[headers[c]] = cells[c] !== undefined ? String(cells[c]).trim() : "";
      }
      rows.push(obj);
    }

    return { headers, rows };
  }

  /**
   * Resolves a user-supplied Google Sheets URL (or ID) into candidate endpoints:
   * - csvUrl: direct CSV fetch URL (with cache busting)
   * - jsonpUrl: Google Visualization JSONP endpoint (works even from file:// if sheet is shared)
   * - kind: "published" | "standard" | "generic-csv"
   */
  function resolveSheetEndpoints(input) {
    const raw = String(input || "").trim();
    if (!raw) return null;

    // Case 1: Published URL (/d/e/2PACX-.../pub...)
    const pubMatch = raw.match(
      /https?:\/\/docs\.google\.com\/spreadsheets\/d\/e\/([a-zA-Z0-9_-]+)/
    );
    if (pubMatch) {
      const pubId = pubMatch[1];
      let gid = null;
      const gidMatch = raw.match(/[#&?]gid=(\d+)/);
      if (gidMatch) {
        gid = gidMatch[1];
      }

      const base = `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?output=csv`;
      const csvUrl = gid ? `${base}&gid=${encodeURIComponent(gid)}&single=true` : base;
      return {
        kind: "published",
        csvUrl,
        jsonpUrl: null,
        displayId: pubId.slice(0, 14) + "..."
      };
    }

    // Case 2: Standard sheet URL (/d/<SHEET_ID>/...) or raw Sheet ID
    const stdMatch = raw.match(
      /https?:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/
    );
    const bareIdMatch = !raw.includes("/") && /^[a-zA-Z0-9_-]{20,}$/.test(raw);
    const sheetId = stdMatch ? stdMatch[1] : bareIdMatch ? raw : null;

    if (sheetId) {
      let gid = "0";
      const gidMatch = raw.match(/[#&?]gid=(\d+)/);
      if (gidMatch) {
        gid = gidMatch[1];
      }

      const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(
        gid
      )}`;
      const jsonpBase = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?gid=${encodeURIComponent(
        gid
      )}`;
      return {
        kind: "standard",
        sheetId,
        gid,
        csvUrl,
        jsonpBase,
        displayId: sheetId.slice(0, 12) + "..."
      };
    }

    // Case 3: Any other direct CSV URL
    return {
      kind: "generic-csv",
      csvUrl: raw,
      jsonpBase: null,
      displayId: raw
    };
  }

  /**
   * Converts Google Visualization (gviz) JSON response into { headers, rows }.
   */
  function parseGvizResponse(payload) {
    if (!payload || payload.status === "error") {
      const msg =
        payload && payload.errors && payload.errors[0]
          ? payload.errors[0].detailed_message || payload.errors[0].message
          : "Google Sheet returned an error.";
      throw new Error(msg);
    }

    const table = payload.table;
    if (!table || !Array.isArray(table.cols)) {
      return { headers: [], rows: [] };
    }

    const seen = new Map();
    const headers = table.cols.map((col, idx) => {
      const label = String(col.label || col.id || `Column ${idx + 1}`).trim();
      const count = seen.get(label) || 0;
      seen.set(label, count + 1);
      return count === 0 ? label : `${label} (${count + 1})`;
    });

    const rows = (table.rows || [])
      .map((r, rIdx) => {
        const cells = r.c || [];
        const obj = { __rowNumber: rIdx + 2 };
        let hasValue = false;
        for (let c = 0; c < headers.length; c++) {
          const cell = cells[c];
          let val = "";
          if (cell) {
            val =
              cell.f !== undefined && cell.f !== null
                ? String(cell.f)
                : cell.v !== undefined && cell.v !== null
                ? String(cell.v)
                : "";
          }
          val = val.trim();
          if (val !== "") hasValue = true;
          obj[headers[c]] = val;
        }
        return hasValue ? obj : null;
      })
      .filter(Boolean);

    return { headers, rows };
  }

  /**
   * Fetches Google Sheet data via JSONP (bypasses CORS and works on file://).
   */
  function fetchViaGvizJsonp(jsonpBase, timeoutMs = 12000) {
    return new Promise((resolve, reject) => {
      const cbName = `__sheetCanvasCb_${Date.now()}_${Math.floor(
        Math.random() * 10000
      )}`;
      const script = document.createElement("script");
      let settled = false;

      const cleanup = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        try {
          delete global[cbName];
        } catch (_) {
          global[cbName] = undefined;
        }
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(
          new Error(
            "Timed out waiting for Google Sheets. Make sure the sheet is shared as 'Anyone with the link can view' or published as CSV."
          )
        );
      }, timeoutMs);

      global[cbName] = function (data) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        try {
          resolve(parseGvizResponse(data));
        } catch (err) {
          reject(err);
        }
      };

      script.onerror = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(
          new Error(
            "Could not load Google Sheet. Verify the URL and ensure sharing is public ('Published to web' or 'Anyone with the link')."
          )
        );
      };

      const sep = jsonpBase.includes("?") ? "&" : "?";
      script.src = `${jsonpBase}${sep}tqx=${encodeURIComponent(
        `responseHandler:${cbName}`
      )}&_t=${Date.now()}`;
      document.head.appendChild(script);
    });
  }

  /**
   * Fetches and parses a Google Sheet from a URL or ID.
   * Priority:
   * 1. Node proxy `/api/sheet` (when served by server.js over http/https — zero CORS issues)
   * 2. Direct browser CSV fetch (for static hosting with published CSV links)
   * 3. Google Visualization JSONP fallback (works even from file:// if shared publicly)
   */
  async function loadGoogleSheet(inputUrl, { forceRefresh = false } = {}) {
    const endpoints = resolveSheetEndpoints(inputUrl);
    if (!endpoints) {
      throw new Error("Please provide a valid Google Sheets URL.");
    }

    // 1. Try local/Node proxy `/api/sheet` when running on http/https (skip on static-only hosts like github.io)
    const isStaticHost =
      typeof window !== "undefined" &&
      window.location &&
      /(github\.io|netlify\.app|vercel\.app|pages\.dev)$/i.test(window.location.hostname || "");

    if (
      !isStaticHost &&
      typeof window !== "undefined" &&
      window.location &&
      (window.location.protocol === "http:" || window.location.protocol === "https:")
    ) {
      try {
        const proxyUrl = `/api/sheet?url=${encodeURIComponent(inputUrl)}${
          forceRefresh ? "&refresh=1" : ""
        }`;
        const proxyRes = await fetch(proxyUrl, { cache: "no-store" });
        const contentType = proxyRes.headers.get("content-type") || "";
        if (proxyRes.ok && contentType.includes("text/csv")) {
          const text = await proxyRes.text();
          const parsed = parseCSV(text);
          if (parsed.headers.length > 0) {
            return {
              ...parsed,
              method: "node-proxy",
              endpointLabel: endpoints.displayId
            };
          }
        } else if (contentType.includes("application/json")) {
          const errJson = await proxyRes.json();
          if (errJson && errJson.error) {
            throw new Error(errJson.error);
          }
        }
      } catch (proxyErr) {
        // If `/api/sheet` returned an explicit Google Sheet error (e.g. 403 private sheet), surface it
        if (
          proxyErr &&
          proxyErr.message &&
          proxyErr.message.includes("Google Sheets")
        ) {
          throw proxyErr;
        }
        // Otherwise static hosting without Node server — fall through silently
      }
    }

    // 2. Try direct CSV fetch (works great on Netlify/GitHub Pages & published CSV links)
    if (endpoints.csvUrl) {
      try {
        const sep = endpoints.csvUrl.includes("?") ? "&" : "?";
        const bustUrl = `${endpoints.csvUrl}${sep}_t=${Date.now()}`;
        const res = await fetch(bustUrl, { cache: "no-store" });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        // Guard against HTML login/error pages returned with HTTP 200
        if (
          text.trim().startsWith("<!DOCTYPE html") ||
          text.trim().startsWith("<html")
        ) {
          throw new Error(
            "Google returned an HTML page instead of CSV (the sheet may not be public)."
          );
        }
        const parsed = parseCSV(text);
        if (parsed.headers.length === 0) {
          throw new Error("The spreadsheet appears to be empty.");
        }
        return {
          ...parsed,
          method: "csv-fetch",
          endpointLabel: endpoints.displayId
        };
      } catch (fetchErr) {
        // 3. Fall back to gviz JSONP endpoint if available
        if (endpoints.jsonpBase) {
          const parsed = await fetchViaGvizJsonp(endpoints.jsonpBase);
          return {
            ...parsed,
            method: "gviz-jsonp",
            endpointLabel: endpoints.displayId
          };
        }
        throw fetchErr;
      }
    }

    if (endpoints.jsonpBase) {
      const parsed = await fetchViaGvizJsonp(endpoints.jsonpBase);
      return {
        ...parsed,
        method: "gviz-jsonp",
        endpointLabel: endpoints.displayId
      };
    }

    throw new Error("Unsupported Google Sheet URL format.");
  }

  global.SheetSync = {
    parseCSV,
    resolveSheetEndpoints,
    loadGoogleSheet
  };
})(window);
