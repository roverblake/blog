import {
  and,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/db";
import { shortDate } from "@/lib/dates";
import {
  KIND_LABEL,
  NOTE_KINDS,
  noteLabel,
  sourceLabel,
  type NoteKind,
} from "@/lib/notebook";
import { captureNote, doneWithFleeting, makePermanent, newNote } from "./actions";
import { CaptureBox } from "./capture-box";
import { zoteroConfigured } from "@/lib/zotero";

export const dynamic = "force-dynamic";

export default async function Notebook({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kind?: string; archived?: string }>;
}) {
  const sp = await searchParams;
  const { notes, sources, noteLinks } = schema;
  const kind = NOTE_KINDS.includes(sp.kind as NoteKind)
    ? (sp.kind as NoteKind)
    : null;
  const archived = sp.archived === "1";
  const where: SQL[] = [
    archived ? isNotNull(notes.archivedAt) : isNull(notes.archivedAt),
  ];
  if (kind) where.push(eq(notes.kind, kind));
  if (sp.q) {
    const q = `%${sp.q}%`;
    where.push(or(ilike(notes.title, q), ilike(notes.contentText, q))!);
  }

  const stale = sql`${notes.createdAt} < now() - interval '3 days'`;
  const [rows, counts, [inbox], toProcess, hubs] = await Promise.all([
    db
      .select({
        id: notes.id,
        title: notes.title,
        contentText: notes.contentText,
        kind: notes.kind,
        updatedAt: notes.updatedAt,
        sourceTitle: sources.title,
        sourceYear: sources.year,
        sourceAuthors: sources.authors,
        isHub: notes.isHub,
        backlinks: sql<number>`(select count(*)::int from ${noteLinks} where ${noteLinks.toNoteId} = "notes"."id")`,
        outlinks: sql<number>`(select count(*)::int from ${noteLinks} where ${noteLinks.fromNoteId} = "notes"."id")`,
      })
      .from(notes)
      .leftJoin(sources, eq(sources.id, notes.sourceId))
      .where(and(...where))
      .orderBy(desc(notes.updatedAt))
      .limit(500),
    db
      .select({ kind: notes.kind, n: sql<number>`count(*)::int` })
      .from(notes)
      .where(isNull(notes.archivedAt))
      .groupBy(notes.kind),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.highlights)
      .where(eq(schema.highlights.status, "inbox")),
    db
      .select({ id: notes.id, title: notes.title, contentText: notes.contentText, createdAt: notes.createdAt })
      .from(notes)
      .where(and(eq(notes.kind, "fleeting"), isNull(notes.archivedAt), stale))
      .orderBy(notes.createdAt),
    db
      .select({ id: notes.id, title: notes.title, contentText: notes.contentText })
      .from(notes)
      .where(and(eq(notes.isHub, true), isNull(notes.archivedAt)))
      .orderBy(notes.title),
  ]);
  const count = Object.fromEntries(counts.map((c) => [c.kind, c.n])) as Partial<
    Record<NoteKind, number>
  >;
  const total = counts.reduce((a, c) => a + c.n, 0);
  const tab = (k: NoteKind | null) => {
    const p = new URLSearchParams();
    if (k) p.set("kind", k);
    if (sp.q) p.set("q", sp.q);
    const s = p.toString();
    return `/studio/notebook${s ? `?${s}` : ""}`;
  };

  return (
    <main className="mx-auto max-w-[900px] px-6 py-8">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="s-h1">Notebook</h1>
        <div className="flex items-center gap-2">
          {(zoteroConfigured() || inbox.n > 0) && (
            <Link href="/studio/notebook/inbox" className="s-btn">
              Inbox
              {inbox.n > 0 && (
                <span className="rounded-full bg-[var(--color-navy)] px-1.5 text-[12px] leading-[18px] text-white">
                  {inbox.n}
                </span>
              )}
            </Link>
          )}
          <Link href="/studio/notebook/drafts" className="s-btn">
            Drafts
          </Link>
          <Link href="/studio/notebook/sources" className="s-btn">
            Sources
          </Link>
          <form action={newNote}>
            <input type="hidden" name="kind" value="permanent" />
            <button className="s-btn s-btn-primary" type="submit">
              New note
            </button>
          </form>
        </div>
      </div>
      <p className="mb-6 text-[14px] text-slate">
        Private. Nothing here appears on the site unless you choose “Make a
        public note.”
      </p>

      <CaptureBox action={captureNote} />

      {hubs.length > 0 && (
        <nav aria-label="Hubs" className="mt-6 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[13px] font-medium text-slate">Hubs</span>
          {hubs.map((h) => (
            <Link key={h.id} href={`/studio/notebook/${h.id}`} className="s-chip">
              {noteLabel(h)}
            </Link>
          ))}
        </nav>
      )}

      {!archived && toProcess.length > 0 && (
        <section aria-labelledby="to-process" className="s-panel mt-6 p-4">
          <h2 id="to-process" className="s-panel-title mb-1">
            To process <span className="font-normal text-slate">{toProcess.length}</span>
          </h2>
          <p className="mb-3 text-[13px] text-slate">
            Fleeting notes older than three days. Keep the idea as a permanent note, or let it go.
          </p>
          <ul className="flex flex-col">
            {toProcess.slice(0, 5).map((n) => (
              <li key={n.id} className="flex items-center gap-3 border-t border-[var(--ui-border)] py-2 first:border-0">
                <Link href={`/studio/notebook/${n.id}`} className="min-w-0 flex-1 truncate text-body hover:text-ink">
                  {noteLabel(n) || <span className="text-slate italic">Empty note</span>}
                </Link>
                <span className="flex-none text-[13px] text-slate">{shortDate(n.createdAt)}</span>
                <form action={makePermanent.bind(null, n.id)}>
                  <button type="submit" className="s-btn min-h-8">Make permanent</button>
                </form>
                <form action={doneWithFleeting.bind(null, n.id)}>
                  <button type="submit" className="s-btn min-h-8" title="Moves it to Archived notes">Done</button>
                </form>
              </li>
            ))}
          </ul>
          {toProcess.length > 5 && (
            <p className="mt-2 text-[13px]">
              <Link href="/studio/notebook?kind=fleeting" className="text-slate hover:text-ink">
                {toProcess.length - 5} more →
              </Link>
            </p>
          )}
        </section>
      )}

      <nav
        aria-label="Kinds of note"
        className="mt-8 mb-3 flex flex-wrap items-center gap-1 border-b border-[var(--ui-border)]"
      >
        {[null, ...NOTE_KINDS].map((k) => {
          const active = !archived && kind === k;
          return (
            <Link
              key={k ?? "all"}
              href={tab(k)}
              aria-current={active ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-[14px] font-medium ${active ? "border-ink text-ink" : "border-transparent text-slate hover:text-ink"}`}
            >
              {k ? KIND_LABEL[k] : "All"}{" "}
              <span className="font-normal text-slate">
                {k ? (count[k] ?? 0) : total}
              </span>
            </Link>
          );
        })}
        <Link href="/studio/notebook/random" className="ml-auto px-3 py-2 text-[14px] text-slate hover:text-ink" title="Open a permanent note at random, to rediscover it">
          Random note
        </Link>
        <form role="search" className="py-1">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <label htmlFor="q" className="sr-only">
            Search notes
          </label>
          <input
            id="q"
            name="q"
            defaultValue={sp.q}
            placeholder="Search notes"
            className="s-input min-h-8 w-[200px] text-[14px]"
          />
        </form>
      </nav>

      {rows.length === 0 ? (
        <p className="py-10 text-center text-slate italic">
          {sp.q
            ? "No notes match."
            : archived
              ? "Nothing archived."
              : "No notes yet. Jot one above."}
        </p>
      ) : (
        <ul className="divide-y divide-[var(--ui-border)]">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/studio/notebook/${r.id}`}
                className="block rounded-lg px-3 py-3 hover:bg-[var(--ui-hover)]"
              >
                <div className="flex items-baseline gap-3">
                  <span className={`s-kind s-kind-${r.kind}`}>
                    {KIND_LABEL[r.kind]}
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate text-[16px] ${r.title ? "font-semibold text-ink" : "text-body"}`}
                  >
                    {noteLabel(r) || (
                      <span className="text-slate italic">Empty note</span>
                    )}
                  </span>
                  <span className="flex-none text-[13px] text-slate">
                    {shortDate(r.updatedAt)}
                  </span>
                </div>
                {(() => {
                  const lonely = r.kind === "permanent" && !r.isHub && !!(r.title.trim() || r.contentText.trim()) && r.backlinks === 0 && r.outlinks === 0;
                  const bits = [
                    r.isHub && "Hub",
                    r.sourceTitle && sourceLabel({ title: r.sourceTitle, year: r.sourceYear, authors: r.sourceAuthors ?? [] }),
                    r.backlinks > 0 && `${r.backlinks} ${r.backlinks === 1 ? "note links" : "notes link"} here`,
                  ].filter(Boolean);
                  if (!bits.length && !lonely) return null;
                  return (
                    <div className="mt-1 pl-[92px] text-[13px] text-slate">
                      {bits.join(" · ")}
                      {lonely && <span className="italic">{bits.length ? " · " : ""}Lonely: not linked to any note yet</span>}
                    </div>
                  );
                })()}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-8 text-[14px]">
        <Link
          href={archived ? "/studio/notebook" : "/studio/notebook?archived=1"}
          className="text-slate hover:text-ink"
        >
          {archived ? "← Back to notes" : "Archived notes"}
        </Link>
      </p>
    </main>
  );
}
