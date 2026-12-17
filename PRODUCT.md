# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who write and keep personal notes in Markdown, especially users who want math formulas, diagrams, and AI help while writing. They record ideas, organize them into folders and tags, retrieve them later, and sometimes share a read-only copy. (Source: `PRODUCE.md`; no separate user interview was possible in this headless subagent run, so this is treated as repository-confirmed rather than newly confirmed.)

## Product Purpose

云笺 · Fibernote is a cloud Markdown note space for personal knowledge. It combines a focused writing surface, folder and tag organization, search, trash recovery, import/export, read-only sharing, themes, and an AI assistant that can both answer questions and execute real note operations within permissions. Success means a note can move from a quick draft to organized, reusable, and shareable knowledge without leaving the workspace.

## Positioning

An AI note assistant that does not stop at chat: in Edit mode it can call real note tools (create, read, append, replace, search, list, move, pin, tag, restore, and open notes) while Ask mode stays read-only. Notes, conversations, attachments, and permissions are kept distinct so the user controls what the assistant can see and change.

## Operating Context

Used in a browser on desktop and mobile. Desktop uses a multi-column workspace (navigation, note list, editor, optional AI panel); mobile uses a single-column layout with drawers and sheets. Users write in Markdown with live preview, KaTeX math, and Mermaid diagrams, then organize with folders, tags, pinning, and search. AI runs in an independent threaded panel with explicit note attachment, ask/edit modes, model selection, document attachments, and image attachments for vision models.

## Capabilities and Constraints

Confirmed functionality from `PRODUCE.md` and `README.md`:

- Markdown editor based on CodeMirror; edit/preview toggle; format toolbar; KaTeX formulas; Mermaid diagrams; manual save and Cmd/Ctrl+S; unsaved-change prompts; expanded writing mode.
- Organization: virtual "全部笔记" view, a non-deletable "默认笔记" folder per account, custom folders, tags, pinning, title/body search grouped across folders, trash with restore, permanent delete, and empty trash.
- AI assistant: right-side panel with adjustable width on desktop and bottom sheet on mobile; ask and edit modes; per-account conversation history; explicit attachment of the current note plus up to 8 other notes; 22 note tool names defined in `src/lib/ai/note-tools.ts`; browser-side tool execution with tool results returned to the model.
- AI inputs: current-note live draft via `aiNoteRef`; document attachments (`.md`, `.markdown`, `.txt`, `.docx`, up to 4, 10 MB each, 30000 characters each); image attachments (PNG/JPEG/WebP, up to 4, 10 MB each) stored in a private object bucket and served through 7-day signed URLs.
- Import/export: batch import `.md`, `.markdown`, `.txt`, `.docx` (10 MB per file; Word images ignored); export Markdown, Word (`.docx`, formulas embedded as images), or PDF (black and white); copy Markdown.
- Read-only sharing: off, public, or password-protected (6-character password hashed with scrypt); expiry (1 hour, 1 day, 7 days, 1 month, or custom); custom link suffix; rate limits; read-only share page.
- Themes: eight registered themes (`fibernote`, `parchment`, `midnight`, `blossom`, `butter`, `neutral`, `stone`, `gothic`) with light/dark/system modes except Gothic (dark only); theme changes colors, radius, fonts, motion, and control shape.
- Account and security: Better Auth email/password; per-account data and query cache isolation; owner/editor/viewer permission model; provider key stays server-side; AI and share endpoints rate-limited.

Current boundaries: no multiplayer real-time co-editing or conflict merging; AI requires an OpenAI-compatible provider; no OCR (Word images ignored); PDF export is black and white; share pages are read-only without comments or collaboration.

## Brand Commitments

- Name: 云笺 · Fibernote; in-product copy and interface language are Simplified Chinese.
- Tagline: "记录灵感，让想法有迹可循。"
- Voice: calm, direct, personal, and making-oriented; avoid hype and invented claims.
- Existing mark: notebook-and-pen icon (`NotebookPen` from `lucide-react`) paired with the 云笺 wordmark in the login brand mark and the product name in the top navigation.
- Existing visual system: Astryx themes, local Alibaba PuHuiTi body font, rounded controls, theme tokens. No dedicated DESIGN.md existed before this task; an About page may establish its own persuasive surface while keeping product facts and Chinese copy consistent.

## Evidence on Hand

- `PRODUCE.md` — product overview, features, workflows, security, boundaries, and principles (dated 2026-12-16).
- `README.md` — features, stack, environment, theme table, and repository instructions.
- `src/lib/ai/note-tools.ts` — canonical list of 22 AI note tool names.
- `src/components/notes/ai/ai-empty-state.tsx`, `src/components/notes/ai-assistant-panel.tsx` — AI panel behavior and motion language.
- `src/components/forms/brand-illustration.tsx`, `src/components/forms/login-view.tsx` — existing brand illustration and login composition.
- No customer logos, testimonials, traffic numbers, pricing, or benchmark data exist in the repository; do not fabricate them.

## Product Principles

1. Content first: the interface serves reading, writing, and organizing rather than decoration.
2. Predictable operations: destructive or irreversible actions are explicit and confirmed.
3. AI stays controllable: attachment, mode, and tool execution are chosen or confirmed by the user.
4. Cloud reliability: notes, conversations, attachments, and share settings persist across sessions and devices.
5. Consistent across devices: desktop and mobile share one visual and interaction language.

## Accessibility & Inclusion

The product copy states that primary operations provide accessibility labels and keyboard support; interface language is Simplified Chinese. Motion on any new surface must respect `prefers-reduced-motion` and keep meaning available without animation. (Repository evidence: `PRODUCE.md` section 4.8 and existing motion guards in `src/components/notes/ai-assistant-panel.tsx` and `src/app/globals.css`.)

## Open Decisions

- The About page is a new public marketing surface; no dedicated brand palette, display face, or About-page layout has been approved by a human in this run. The direction contract in the surface brief is an inferred proposal grounded in the existing product and will be disclosed as such.
