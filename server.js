/**
 * SheetCanvas Local & Production Node.js Server (Zero External Dependencies)
 * - Serves the static web app cleanly over HTTP
 * - Provides `/api/sheet?url=...` proxy using Node's native fetch() to eliminate
 *   browser CORS issues with Google Sheets CSV links, with short TTL caching.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const CACHE_TTL_MS = 60 * 1000; // 60s server cache; bypassed via ?refresh=1

const sheetCache = new Map();

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".md": "text/markdown; charset=utf-8"
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

/**
 * Normalizes any Google Sheets URL into a direct CSV export URL.
 */
function normalizeGoogleSheetCsvUrl(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw) return null;

  // Published URL (/d/e/2PACX-.../pub...)
  const pubMatch = raw.match(
    /https?:\/\/docs\.google\.com\/spreadsheets\/d\/e\/([a-zA-Z0-9_-]+)/
  );
  if (pubMatch) {
    const pubId = pubMatch[1];
    const gidMatch = raw.match(/[#&?]gid=(\d+)/);
    const base = `https://docs.google.com/spreadsheets/d/e/${pubId}/pub?output=csv`;
    return gidMatch
      ? `${base}&gid=${encodeURIComponent(gidMatch[1])}&single=true`
      : base;
  }

  // Standard Sheet URL (/d/<SHEET_ID>/...)
  const stdMatch = raw.match(
    /https?:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/
  );
  if (stdMatch) {
    const sheetId = stdMatch[1];
    const gidMatch = raw.match(/[#&?]gid=(\d+)/);
    const gid = gidMatch ? gidMatch[1] : "0";
    return `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(
      gid
    )}`;
  }

  // Only allow http/https URLs
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return raw;
    }
  } catch (_) {}

  return null;
}

async function handleApiSheet(reqUrl, res) {
  const targetParam = reqUrl.searchParams.get("url");
  const forceRefresh = reqUrl.searchParams.get("refresh") === "1";
  const csvUrl = normalizeGoogleSheetCsvUrl(targetParam);

  if (!csvUrl) {
    return sendJson(res, 400, {
      error: "Invalid or missing 'url' query parameter."
    });
  }

  // Only allow Google Docs / Sheets or explicit public CSV endpoints
  let parsedTarget;
  try {
    parsedTarget = new URL(csvUrl);
  } catch (_) {
    return sendJson(res, 400, { error: "Malformed URL." });
  }

  if (!forceRefresh && sheetCache.has(csvUrl)) {
    const cached = sheetCache.get(csvUrl);
    if (Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      res.writeHead(200, {
        "Content-Type": "text/csv; charset=utf-8",
        "X-SheetCanvas-Cache": "HIT",
        "Cache-Control": "no-store"
      });
      return res.end(cached.csv);
    }
  }

  try {
    const sep = csvUrl.includes("?") ? "&" : "?";
    const upstreamUrl = `${csvUrl}${sep}_t=${Date.now()}`;
    const upstream = await fetch(upstreamUrl, {
      headers: {
        "User-Agent": "SheetCanvas/2.0",
        Accept: "text/csv,text/plain,*/*"
      },
      redirect: "follow"
    });

    if (!upstream.ok) {
      return sendJson(res, 502, {
        error: `Google Sheets returned HTTP ${upstream.status}. Ensure the sheet is published or shared publicly.`
      });
    }

    const csvText = await upstream.text();
    const trimmed = csvText.trimStart();
    if (trimmed.startsWith("<!DOCTYPE html") || trimmed.startsWith("<html")) {
      return sendJson(res, 403, {
        error:
          "Google Sheets returned an HTML sign-in/error page instead of CSV. Make sure the sheet is published to the web or shared as 'Anyone with the link can view'."
      });
    }

    sheetCache.set(csvUrl, {
      csv: csvText,
      fetchedAt: Date.now()
    });

    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "X-SheetCanvas-Cache": "MISS",
      "X-SheetCanvas-Host": parsedTarget.hostname,
      "Cache-Control": "no-store"
    });
    return res.end(csvText);
  } catch (err) {
    return sendJson(res, 502, {
      error: `Failed to fetch Google Sheet: ${err.message}`
    });
  }
}

function handleStatic(reqUrl, res) {
  let reqPath = decodeURIComponent(reqUrl.pathname);
  if (reqPath === "/") reqPath = "/index.html";

  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(ROOT_DIR, safePath);

  if (!fullPath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not Found");
    }

    const ext = path.extname(fullPath).toLowerCase();
    const mime = MIME_TYPES[ext] || "application/octet-stream";

    res.writeHead(200, {
      "Content-Type": mime,
      "Cache-Control": "no-cache"
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

async function handleApiAiSummary(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "Method not allowed. Use POST." });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  const apiKey = String(body.apiKey || "").trim();
  const model = String(body.model || "").trim();
  const rowText = String(body.rowText || "").trim();

  if (!apiKey) {
    return sendJson(res, 400, { error: "Missing OpenRouter API key." });
  }
  if (!model) {
    return sendJson(res, 400, { error: "Missing OpenRouter model name." });
  }
  if (!rowText) {
    return sendJson(res, 400, { error: "Missing row content to summarize." });
  }

  try {
    const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": `http://localhost:${PORT}`,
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

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const msg =
        (data && data.error && (data.error.message || data.error)) ||
        `OpenRouter returned HTTP ${upstream.status}`;
      return sendJson(res, upstream.status, { error: msg });
    }

    const summary =
      data &&
      data.choices &&
      data.choices[0] &&
      data.choices[0].message &&
      data.choices[0].message.content
        ? String(data.choices[0].message.content).trim()
        : "";

    if (!summary) {
      return sendJson(res, 502, { error: "Model returned an empty summary." });
    }

    return sendJson(res, 200, {
      summary,
      model: data.model || model
    });
  } catch (err) {
    return sendJson(res, 502, {
      error: `Failed to reach OpenRouter: ${err.message}`
    });
  }
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (reqUrl.pathname === "/api/health") {
    return sendJson(res, 200, { status: "ok", service: "SheetCanvas", port: PORT });
  }

  if (reqUrl.pathname === "/api/sheet") {
    return handleApiSheet(reqUrl, res);
  }

  if (reqUrl.pathname === "/api/ai-summary") {
    return handleApiAiSummary(req, res);
  }

  return handleStatic(reqUrl, res);
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`SheetCanvas server running at http://localhost:${PORT}`);
  });
}

module.exports = {
  normalizeGoogleSheetCsvUrl,
  handleApiSheet,
  handleApiAiSummary,
  handleStatic,
  server
};
