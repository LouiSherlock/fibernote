# Repository instructions

## Commands and structure
- `npm run dev`, `npm run build`, `npm run lint`, and `npm test` are the package scripts. Run a focused test like `npm test -- src/lib/share-link.test.ts`; there is no typecheck script (`npx tsc --noEmit`).
- This is a single Next.js App Router app: routes and API handlers live in `src/app`, UI in `src/components`, shared logic in `src/lib`, and Drizzle schemas in `src/db`.
- Database URLs are read from `DATABASE_URL_POOLED` or `DATABASE_URL`; auth also requires `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` (see `.env.example`). For schema changes, update `src/db`, generate and review a migration with `npm run db:generate`, then apply with `npm run db:migrate`. Migration SQL is tracked in `drizzle/`.

<!-- ASTRYX:START -->
## Astryx UI and generated theme (v0.7.22)
- For a new page, use `npx astryx build "<idea>"` to choose a template, then `npx astryx template <name> <path>`; when editing an existing page, keep its composition. Prefer Astryx components and theme tokens over raw `<div>`/`<span>` markup or hardcoded styles.
- Check component APIs with `npx astryx component <Name>`: text props commonly use `label`, boolean props use `is*`/`has*`, and inputs use `value` plus `onChange`.
- Edit `src/themes/fibernote/fibernoteTheme.ts` for theme changes; regenerate theme outputs with `npx astryx theme build src/themes/fibernote/fibernoteTheme.ts` instead of editing generated theme files by hand.
<!-- ASTRYX:END -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
