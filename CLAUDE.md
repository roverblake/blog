# Blake Johnson: literary journal site

Personal writing site: essays, commonplace notes, letters to the parish, later sermons.
Live on Railway at https://blakejohnson.up.railway.app (deploys automatically from `main`).

## Working with Blake

- Blake is **not a developer**. Never ask him to write or edit code. Explain any step he must
  do himself (Railway variables, DNS, accounts) in plain numbered steps with exact names to click.
- Never ask him to screenshot Railway's Variables / Raw Editor: it shows secrets.
- Taste: quiet, restrained, "First Things". Black lines, not brown. No brown or warm tints anywhere,
  including dark mode. Fewer lines. Navy (#1f3a68) is the only accent, used for subtle hover.
  Keep features SIMPLE.
- Show a screenshot before/after visual changes (Playwright against a local build).

## Hard rules

- **No AI writing, rewriting or generation features anywhere.**
- All secrets in environment variables; keep `.env.example` up to date with every new variable.
- No tracking pixels or third-party analytics (Resend open counts are fine).
- **Gated (subscriber-only) text must never be sent to the browser.** Enforce on the server.
- `docs/design-spec.md` is the source of truth for public-site styling. Record every approved change
  as a dated entry in its **Amendments** section, matching the existing format
  (`- **YYYY-MM-DD — Title.** ...`).
- Commit in small steps with clear messages and push to `main`.

## Stack

Next.js 15 (App Router, server actions) · TypeScript · Tailwind v4 (CSS variables in
`src/app/globals.css`) · PostgreSQL + Drizzle (`src/db/schema.ts`, migrations in `drizzle/`,
run on start by `scripts/migrate.mjs`) · Better Auth magic links (ADMIN via `ADMIN_EMAIL`,
SUBSCRIBER) · Resend · TipTap 3 editor · Harper spell/grammar (in-browser, rule-based) ·
fflate (zip/.docx; installing new npm packages has failed before, prefer no new deps).

## Map

- Public site: `src/app/` (`[section]`, `posts`, `archive`, `tags`, `about`, `rss.xml`, ...),
  components in `src/components/site/`.
- Studio (admin, `/studio`): `src/app/studio/` (posts, ideas board, notebook, subscribers, settings,
  export). Studio styles in `src/app/studio/studio.css`, incl. the `.studio[data-theme="dark"]` block.
  Studio greys are neutral (no warm tones) in both themes.
- Editor: `src/components/editor/` (`post-editor.tsx`, `extensions.tsx`, `grammar-panel.tsx`,
  `live-check.tsx` = live underlines + click-to-fix menu with a type-your-own box, `settings-panel.tsx`).
  Autosave + localStorage backup + restore bar; Preview saves first.
- Notebook (Zettelkasten): `src/app/studio/notebook/`, `src/lib/notebook.ts`, `notebook-kinds.ts`
  (client-safe), drafts → Word paper (`src/lib/docx.ts`, `drafts.ts`), Zotero sync (`src/lib/zotero.ts`,
  run from the cron at `src/app/api/cron/publish/route.ts`).
- Categories: `src/lib/categories.ts` (editable in Settings). Masthead ornament: `fleuron-rule.tsx`.
- Scripture lookup: `src/lib/scripture.ts` (ESV with `ESV_API_KEY`, else KJV; ESV notice required).
- Media storage: `src/lib/storage.ts`. Uses an S3 bucket only if the `S3_*` settings are real;
  otherwise `MEDIA_DIR` (Railway volume mounted at `/data`, `MEDIA_DIR=/data/media`).
  Studio shows a banner when storage is misconfigured.
- Site password (pre-launch): `src/middleware.ts` + `src/lib/site-lock.ts` + `src/app/site-password/`.
  On when `SITE_PASSWORD` is set; Studio, sign-in, `/api`, unsubscribe and `/media` stay open.

## Checks before pushing

`npm run typecheck`, `npm run lint`, `npm run build`. Local run needs Postgres and `.env.local`
(see README). `TEST_ADMIN_PASSWORD` enables password sign-in for testing; it must be removed before launch.

## Open items

- Blake to fix image storage in Railway: delete placeholder `S3_*` variables, keep a volume at `/data`
  with `MEDIA_DIR=/data/media`.
- Offered, not yet answered: version history for posts.
- Domain choice (Namecheap) and DNS; `SITE_URL` / `BETTER_AUTH_URL` update after.
- ESV key and Zotero keys are Blake's to add (Settings explains).
- Before launch: remove `TEST_ADMIN_PASSWORD` and `SITE_PASSWORD`, turn on Railway DB backups,
  follow `docs/launch-checklist.md`.
- The liturgy builder is a different project (`roverblake/churchordo`), not this repo.
