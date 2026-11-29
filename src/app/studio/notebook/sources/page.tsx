import { eq, sql } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/db";
import { sourceAuthors } from "@/lib/notebook";
import { createSource } from "../actions";
import { SourceFields } from "../source-form";
import { zoteroConfigured } from "@/lib/zotero";
import { ZoteroSearch } from "../zotero-ui";

export const dynamic = "force-dynamic";

export default async function Sources() {
  const { sources, notes } = schema;
  const rows = await db
    .select({
      id: sources.id,
      title: sources.title,
      authors: sources.authors,
      year: sources.year,
      n: sql<number>`count(${notes.id})::int`,
    })
    .from(sources)
    .leftJoin(notes, eq(notes.sourceId, sources.id))
    .groupBy(sources.id)
    .orderBy(sources.title);

  return (
    <main className="mx-auto max-w-[900px] px-6 py-8">
      <p className="mb-2 text-[14px]">
        <Link href="/studio/notebook" className="text-slate hover:text-ink">← Notebook</Link>
      </p>
      <h1 className="s-h1 mb-6">Sources</h1>

      {rows.length === 0 ? (
        <p className="mb-8 text-slate italic">No sources yet. Add the book or article you’re reading below.</p>
      ) : (
        <ul className="mb-10 divide-y divide-[var(--ui-border)]">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/studio/notebook/sources/${r.id}`} className="flex items-baseline gap-3 rounded-lg px-3 py-3 hover:bg-[var(--ui-hover)]">
                <span className="min-w-0 flex-1">
                  <span className="writing text-[18px] text-ink italic">{r.title}</span>
                  <span className="ml-2 text-[14px] text-slate">
                    {[sourceAuthors({ authors: r.authors }), r.year].filter(Boolean).join(", ")}
                  </span>
                </span>
                <span className="flex-none text-[13px] text-slate">
                  {r.n} {r.n === 1 ? "note" : "notes"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {zoteroConfigured() && (
        <section className="s-panel mb-6">
          <h2 className="s-panel-title">Add from Zotero</h2>
          <ZoteroSearch />
        </section>
      )}

      {!zoteroConfigured() && (
        <p className="mb-4 text-[14px] text-slate">
          Use Zotero? <Link href="/studio/notebook/inbox" className="underline hover:text-ink">Connect it</Link> to add sources and highlights from your library.
        </p>
      )}
      <section id="add" className="s-panel">
        <h2 className="s-panel-title">{zoteroConfigured() ? "Or add one by hand" : "Add a source"}</h2>
        <form action={createSource} className="flex flex-col gap-4">
          <SourceFields />
          <div>
            <button type="submit" className="s-btn s-btn-primary">Add source</button>
          </div>
        </form>
      </section>
    </main>
  );
}
