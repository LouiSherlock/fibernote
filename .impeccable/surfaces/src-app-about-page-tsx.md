---
version: 1
slug: "src-app-about-page-tsx"
primary_target: "src/app/about/page.tsx"
related_targets: []
---

# Surface brief: /about

- **Scope:** Public About / product introduction page for 云笺 · Fibernote, linked from nowhere yet and reachable at `/about`.
- **Mode:** Persuade.
- **Audience:** Chinese-speaking individuals who write Markdown notes and want to understand, in one sitting, what 云笺 does and why its AI assistant is different.
- **Job:** Make the product legible and desirable in the first viewport, prove the AI really acts on notes, present the main feature pillars, and lead to `/login` (which sends signed-in users to their workspace).
- **Proof available:** `PRODUCE.md`, `README.md`, 22 note tool names in `src/lib/ai/note-tools.ts`, 8 themes in `src/components/theme/theme-options.ts`, and the existing product UI. No customer counts, testimonials, pricing, or performance benchmarks exist; do not invent them.
- **Constraints:** Chinese interface copy; all CTAs resolve to real routes (`/login`, `/notes`, in-page anchors). Must work at desktop and mobile widths, with keyboard-operable controls, visible default content without JavaScript, and a `prefers-reduced-motion` path.
- **Open decisions:** No human approval of an About-page visual direction was possible in this headless subagent run. The direction below is inferred from the product's stationery/ink identity and is disclosed in the final report. Concept-seed was unavailable because its telemetry prompt cannot be answered by an agent; `seed: none (unavailable)`.

## Direction contract

- **THESIS:** The About page is a risograph proof sheet for a second brain: one sheet travels from a typed note to AI-assisted draft, organized knowledge, and a shared artifact. It refuses the dark-SaaS hero with floating gradient blobs and the equal icon-card feature grid.
- **OWN-WORLD:** Paper white (#F2EFE4) and ink forest (#172117) with a matcha-forest field (#27452B), fluorescent chartreuse marker (#D7F36A), and vermilion registration accents (#F1613A). ZCOOL QingKe HuangYou carries oversized Chinese display type; Alibaba PuHuiTi carries body and UI; code/tool names use the existing code stack. Thin ink rules, crop marks, halftone dots, grain, and cut-paper chips make the system recognizable with the copy removed. The AI section flips to a night-press stage so the chartreuse tool activity reads as light on ink.
- **STORY:** A visitor sees a note already at work in the first viewport, watches the AI attach a live draft, call real tools, and update a note in the workbench, understands five feature pillars (Markdown writing, organization, sharing, import/export, themes), follows a note's four-stage journey on scroll, and ends with one obvious action: start writing in 云笺.
- **FIRST VIEWPORT:** A slim paper nav bar sits above a two-column stage: left 56% holds the stacked ZCOOL headline "把灵感，写成会发生的事。", with a hand-drawn chartreuse swipe under "会发生的事", a compact Chinese promise, and two actions ("开始书写", "看看 AI 能做什么"). Right 44% holds a tilted 3D paper note sheet with live Writing / Formula / Diagram tabs, a chartreuse "AI 正在协作" tool chip, and floating save/attachment marks. A kinetic capability ticker runs along the bottom edge.
- **FORM:** Editorial interactive proof-sheet narrative with one pinned four-stage scroll sequence and one interactive AI workbench. `seed: none (unavailable)` (concept-seed blocked by unanswered telemetry prompt; no position assigned).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance".
