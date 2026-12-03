/**
 * Built-in 250-Row Showcase Dataset
 * Demonstrates how SheetCanvas transforms cramped spreadsheet cells with
 * multi-paragraph descriptions, tags, URLs, and 250+ rows into a clean,
 * readable, searchable web directory without any row limits.
 */
(function (global) {
  "use strict";

  const CATEGORIES = [
    "Engineering",
    "Product Design",
    "Data & AI",
    "Operations",
    "Research",
    "Customer Success"
  ];

  const STATUSES = ["Active", "In Review", "Updated Today", "Priority", "Archived"];

  const TEAMS = [
    "Core Platform",
    "Growth & Web",
    "Applied ML",
    "Design Systems",
    "Enterprise Ops",
    "Developer Experience"
  ];

  const TOPICS = [
    "Automated Workflow Pipeline",
    "Knowledge Base Architecture",
    "Customer Onboarding Playbook",
    "Candidate Evaluation Rubric",
    "Interactive Analytics Dashboard",
    "API Rate-Limit & Caching Guide",
    "Design Token Accessibility Audit",
    "Weekly Metrics Sync Automation",
    "Vendor Procurement Checklist",
    "Prompt Engineering Benchmark",
    "Support Ticket Triage Matrix",
    "Release Readiness Runbook",
    "Field Research Synthesis",
    "Database Migration Strategy",
    "Partner Integration Spec"
  ];

  const OWNERS = [
    "Aarav Mehta",
    "Elena Rostova",
    "Marcus Vance",
    "Priya Nair",
    "Lucas Chen",
    "Sofia Alvarez",
    "Noah Kim",
    "Hannah Brooks"
  ];

  const LONG_NOTES = [
    "Why traditional spreadsheet views break down here:\nThis entry contains multi-paragraph context, acceptance criteria, and edge-case documentation that normally gets clipped inside a single 21px-tall Google Sheets cell.\n\nKey Action Items:\n1. Sync source-of-truth fields daily without manual CSV exports or copy-pasting.\n2. Surface full specification notes cleanly inside a dedicated reading pane with comfortable line length.\n3. Allow team members to filter across 250+ records in under 50 milliseconds with zero pagination lockups.",
    "Detailed Scope & Implementation Context:\nWhen teams maintain living directories in Google Sheets, every row gradually accumulates rich narrative updates—meeting takeaways, stakeholder feedback, rollout constraints, and follow-up links.\n\nIn a standard grid, readers have to double-click cells or drag formula bars just to read three sentences. By rendering long text fields in an adaptive card + slide-over reader layout, the spreadsheet remains the effortless editing backend while visitors get an editorial reading experience.",
    "Operational Rollout Notes:\n• Phase 1: Establish consistent column headers (Title, Category, Status, Owner, Updated Date, Reference Link, Detailed Notes).\n• Phase 2: Publish the sheet as CSV or share read-only link so updates propagate automatically on page load and scheduled refresh.\n• Phase 3: Scale comfortably beyond 100-row no-code limits—supporting 200, 400, or 1,000+ rows with instant client-side search, multi-column sorting, and clean pagination.",
    "Research Findings & Edge Cases:\nUsers reviewing large catalogs rarely want to read everything in a cramped horizontal table. Most visitors scan by Category or Status first, search a keyword, and then open 3–5 specific records to read the complete write-up.\n\nRecommended Workflow: Keep editing rows daily in Google Sheets as usual. Any new rows appended at the bottom or edits made mid-sheet appear automatically on the next sync cycle without touching HTML or re-uploading files."
  ];

  function generateDemoDataset(count = 260) {
    const headers = [
      "Title",
      "Category",
      "Status",
      "Team",
      "Owner",
      "Updated",
      "Reference Link",
      "Detailed Description"
    ];

    const rows = [];
    const baseDate = new Date("2026-11-30T00:00:00Z");

    for (let i = 0; i < count; i++) {
      const cat = CATEGORIES[i % CATEGORIES.length];
      const status = STATUSES[(i * 3) % STATUSES.length];
      const team = TEAMS[(i * 5) % TEAMS.length];
      const topic = TOPICS[i % TOPICS.length];
      const owner = OWNERS[(i * 7) % OWNERS.length];

      const d = new Date(baseDate.getTime() - (i % 90) * 86400000);
      const isoDate = d.toISOString().slice(0, 10);

      const batchNum = Math.floor(i / TOPICS.length) + 1;
      const title = `${topic} #${String(i + 1).padStart(3, "0")}`;
      const note = `${LONG_NOTES[i % LONG_NOTES.length]}\n\nRecord Metadata: Cycle ${batchNum} • Managed by ${owner} (${team}). Last reviewed on ${isoDate}.`;

      rows.push({
        __rowNumber: i + 2,
        Title: title,
        Category: cat,
        Status: status,
        Team: team,
        Owner: owner,
        Updated: isoDate,
        "Reference Link": `https://example.com/directory/item-${i + 1}`,
        "Detailed Description": note
      });
    }

    return {
      headers,
      rows,
      isDemo: true
    };
  }

  global.DemoSheetData = {
    generateDemoDataset
  };
})(window);
