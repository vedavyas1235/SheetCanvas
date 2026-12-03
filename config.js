/**
 * SheetCanvas Configuration
 * -------------------------
 * Paste your Google Sheet URL below so your live website always loads
 * your spreadsheet automatically without any manual re-uploading.
 */
window.SHEET_CONFIG = {
  // Leave empty ("") to use the built-in 260-row showcase dataset
  // or connect your Google Sheet URL via the "Connect Sheet" button.
  sheetUrl: "",

  // Branding
  siteTitle: "SheetCanvas",
  siteSubtitle: "Live Google Sheets Directory & Long-Form Reader",

  // Default view: "table" (row format), "split", or "cards"
  defaultView: "table",

  // Load all rows without pagination
  defaultPageSize: "all",

  // Auto-refresh interval in minutes (set to 0 to disable background polling)
  autoRefreshMinutes: 5,

  // Optional column overrides (leave null for automatic detection)
  columnOverrides: {
    titleColumn: null,
    dateColumn: null,
    badgeColumns: null,
    longTextColumns: null,
    urlColumns: null
  }
};
