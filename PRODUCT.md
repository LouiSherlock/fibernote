# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who write and keep personal notes in Markdown, especially users who want math formulas, diagrams, and AI help while writing. They record ideas, organize them into folders and tags, retrieve them later, and sometimes share a read-only copy. This audience is inferred from the product's functionality; no customer research is documented.

## Product Purpose

云笺 · Fibernote is a cloud Markdown note space for personal knowledge. It combines a focused writing surface, folder and tag organization, search, trash recovery, import/export, read-only sharing, themes, and an AI assistant that can both answer questions and execute real note operations within permissions. Success means a note can move from a quick draft to organized, reusable, and shareable knowledge without leaving the workspace.

## Positioning

An AI note assistant that does not stop at chat: in Edit mode it can call real note tools (create, read, append, replace, search, list, move, pin, tag, restore, and open notes) while Ask mode stays read-only. Notes, conversations, attachments, and permissions are kept distinct so the user controls what the assistant can see and change.

## Operating Context

Used in a browser on desktop and mobile. Desktop uses a multi-column workspace (navigation, note list, editor, optional AI panel); mobile uses a single-column layout with drawers and sheets. Users write in Markdown with live preview, KaTeX math, and Mermaid diagrams, then organize with folders, tags, pinning, and search. AI runs in an independent threaded panel with explicit note attachment, ask/edit modes, model selection, document attachments, and image attachments for vision models.

## Product Specification

### Accounts and Workspace

- Email and password accounts have separate workspaces, notes, folders, tags, AI conversations, and client-side query caches.
- Notes are accessible only to their owners. The product does not support inviting other accounts as note collaborators.
- Each account has a non-deletable, non-renamable "默认笔记" folder. New notes created from "全部笔记" go there.
- "全部笔记" is a virtual view of all non-deleted notes in the signed-in user's folders; it supports opening, searching, batch operations, and note creation.
- Users can create, rename, and delete custom folders. Deleting a custom folder moves its notes to "默认笔记". Folder names are case-insensitively unique per account.
- Users can create, rename, and delete tags; deleting a tag removes it from notes without deleting those notes. Tags can filter the workspace and be managed from the sidebar context menu (or a touch drawer).
- The note list supports title and body search across folders, grouped search results, pinning, and sorting pinned notes first, then by update time.
- Per-note actions include rename, move, tag, pin, share, export, trash, and batch operations. Batch move and delete affect only the current user's notes.
- Sidebar folders and tags show note counts. The list width is adjustable on desktop and becomes a single-column layout on mobile.

### Markdown Writing and Preview

- The editor is based on CodeMirror and supports edit/preview modes, a Markdown formatting toolbar, KaTeX math, and Mermaid diagrams.
- Notes are saved manually or with Ctrl/Cmd+S. The UI shows saved and unsaved states and confirms before leaving a note with unsaved changes.
- Desktop has an expanded writing mode. The AI assistant can read the current editor draft, including unsaved content, when the user attaches the note.

### Trash

- Deleting a note moves it to the trash; users can restore notes, permanently delete one note, or empty the trash.
- Trash actions are limited to restore, permanent delete, and export. Permanent deletion and emptying the trash cannot be undone.

### Import and Export

- Batch import supports `.md`, `.markdown`, `.txt`, and `.docx`, with a 10 MB per-file limit. Word files are converted to Markdown on the server; embedded images are discarded.
- Imported notes go to the current folder, or to "默认笔记" when importing from "全部笔记".
- Notes can be exported as Markdown, Word (`.docx`), or PDF, and their Markdown can be copied.
- Word exports embed rendered math formulas as images. PDF output is black and white.

### Read-only Sharing

- Sharing can be disabled, public by link, or protected by a password. Recipients do not need an account and can only read the share page.
- Share passwords are six case-sensitive ASCII letters or digits and are stored as scrypt hashes. The owner can view and copy the plaintext password.
- The owner can copy a regular link, a password link (`?q=...`), or the password itself. A password link attempts to unlock automatically and removes the `q` parameter after successful unlock.
- Links can expire after 1 hour, 1 day, 7 days, 1 month, or a custom time. Owners can set a custom suffix of 3–64 letters, digits, hyphens, or underscores.
- Share reads and unlock requests are rate-limited. Shared pages do not support editing, comments, or collaboration.

### AI Assistant

#### Experience and conversations

- The top-bar AI Assistant opens a resizable right-side panel on desktop (default 520 px, range 360–760 px; width is remembered) and a bottom sheet on mobile.
- Users can select a server-approved model and choose Ask or Edit mode. Provider keys remain server-side, and AI requests are rate-limited.
- The editor is locked while generation and tool execution are in progress to prevent concurrent draft changes.
- Conversations are independent of notes and saved per account. Opening the panel starts a new empty conversation; history loads in the background and can be opened from a separate history view.
- Users can switch or delete historical conversations. Deletion also cleans up associated messages, attachments, and stored image objects.
- Conversation titles are derived from the first user message. Conversations save after a turn, when the panel unmounts, or when the page is hidden. Historical image URLs are re-signed when loading a conversation.

#### Note context and modes

- The current note is not attached automatically. The user explicitly attaches it, or selects up to eight other notes in a searchable, folder-grouped picker.
- Attached notes are removable and can be adjusted later. Switching notes detaches the current note but preserves the conversation and other attached notes; switching conversations or starting a new one clears all attachments.
- The request sends attached note IDs and titles, not note bodies. The server verifies ownership; the model reads content through `read_note`. The attached current note returns its live editor draft.
- Ask mode is read-only and exposes `read_note` only when notes are attached. Without attached notes, Ask mode has no tools.
- Edit mode exposes note tools when notes are attached. Without attachments, it still allows tools such as search, create, and restore, but does not expose tools that append to or replace the current note.
- The browser executes the tools and returns results to the model. The UI displays tool status, duration, and errors; a tool wait longer than 60 seconds stops generation with a notice.

#### Note tools and attachments

- The AI tool catalog contains 22 names in `src/lib/ai/note-tools.ts`. Capabilities include creating, reading, searching, listing, opening, moving, pinning, tagging, restoring, deleting, appending to, and replacing notes, plus listing folders and tags.
- Document attachments support `.md`, `.markdown`, `.txt`, and `.docx`, up to four files per request and 10 MB each; converted content is capped at 30,000 characters per file. Word images are ignored. Attachments remain available in the conversation context for follow-up questions.
- Image attachments support PNG, JPEG, and WebP, up to four images per request and 10 MB each. They are stored in a private S3-compatible bucket and provided to the browser and vision model through seven-day signed URLs. Historical images are re-signed on load; deleting a conversation removes its image objects.
- Only vision-capable models can receive images; `PROVIDER_VISION_MODELS` can restrict which models are eligible.

### Interface and Themes

- Desktop uses a multi-column workspace with sidebar, note list, editor, and optional AI panel. Mobile uses a single-column layout with responsive overlays and drawers.
- Sidebar, note-list, and AI-panel widths can be adjusted on desktop. Toasts appear at the upper right and close automatically after 2.5 seconds.
- Eight Astryx themes are available: `fibernote`, `parchment`, `midnight`, `blossom`, `butter`, `neutral`, `stone`, and `gothic`. Gothic is dark-only; the other themes support light, dark, and system modes.
- Themes affect color, radius, fonts, motion, and control shape. Interface copy is Simplified Chinese; primary operations provide accessibility labels and keyboard support.

### Typical Workflows

- **Capture and organize:** open the workspace, create a note in "全部笔记" or a folder, write and save Markdown, organize with folders/tags/pinning, then search for it later.
- **AI-assisted writing:** open the assistant, choose a model and mode, attach notes if needed, submit a question or instruction, then continue or start another conversation from history.
- **Share a note:** configure public or password-protected read-only sharing, set expiry and an optional custom suffix, then send the link (and password, if applicable) to recipients.

### Data, Security, and Boundaries

- Better Auth provides email/password authentication. Neon PostgreSQL stores notes, folders, tags, share settings, and AI conversations.
- AI image attachments use private S3-compatible object storage and signed URLs.
- Note APIs and AI tools enforce owner-only access. Per-account data and conversation history remain isolated.
- AI requires a configured OpenAI-compatible provider. Word import and attachment parsing do not perform OCR; embedded Word images are ignored.
- The product does not support note collaborators, multiplayer real-time editing, or conflict merging. Public/password share links are read-only and do not require an account.
- S3 signed URLs are limited by SigV4 to seven days. Historical conversation images are re-signed on load, but an old URL saved elsewhere expires.
- Import files are limited to 10 MB each. AI document attachments are limited to four files, 10 MB each.

### Product Principles

1. **Content first:** the interface serves reading, writing, and organizing rather than decoration.
2. **Predictable operations:** destructive or irreversible actions are explicit and confirmed.
3. **AI stays controllable:** users choose what to attach, which mode to use, and whether to execute tools.
4. **Cloud reliability:** notes, conversations, attachments, and share settings persist across sessions and devices.
5. **Consistency across devices:** desktop and mobile share one navigation, interaction, and visual language.

## Brand Commitments

- Name: 云笺 · Fibernote; in-product copy and interface language are Simplified Chinese.
- Tagline: "记录灵感，让想法有迹可循。"
- Voice: calm, direct, personal, and making-oriented; avoid hype and invented claims.
- Existing mark: notebook-and-pen icon (`NotebookPen` from `lucide-react`) paired with the 云笺 wordmark in the login brand mark and the product name in the top navigation.
- Existing visual system: Astryx themes, local Alibaba PuHuiTi body font, rounded controls, theme tokens. No dedicated DESIGN.md existed before this task; an About page may establish its own persuasive surface while keeping product facts and Chinese copy consistent.

## Evidence on Hand

- `README.md` — features, stack, environment, theme table, and repository instructions.
- `src/lib/ai/note-tools.ts` — canonical list of 22 AI note tool names.
- `src/components/theme/theme-options.ts` — registered themes and their options.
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

Primary operations provide accessibility labels and keyboard support; interface language is Simplified Chinese. Motion on any new surface must respect `prefers-reduced-motion` and keep meaning available without animation. (Implementation evidence: `src/components/notes/ai-assistant-panel.tsx` and `src/app/globals.css`.)

## Open Decisions

- The About page is a new public marketing surface; no dedicated brand palette, display face, or About-page layout has been approved by a human in this run. The direction contract in the surface brief is an inferred proposal grounded in the existing product and will be disclosed as such.
