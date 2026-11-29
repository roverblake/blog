import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/db";
import { shortDate } from "@/lib/dates";
import { createDraft } from "../actions";

export const dynamic = "force-dynamic";

export default async function Drafts() {
  const { outlines, outlineItems } = schema;
  const rows = await db
    .select({
      id: outlines.id,
      title: outlines.title,
      postId: outlines.postId,
      updatedAt: outlines.updatedAt,
      notes: sql<number>`count(${outlineItems.noteId})::int`,
    })
    .from(outlines)
    .leftJoin(outlineItems, eq(outlineItems.outlineId, outlines.id))
    .groupBy(outlines.id)
    .orderBy(desc(outlines.updatedAt));

  return (
    <main className="mx-auto max-w-[900px] px-6 py-8">
      <p className="mb-2 text-[14px]">
        <Link href="/studio/notebook" className="text-slate hover:text-ink">← Notebook</Link>
      </p>
      <h1 className="s-h1 mb-2">Drafts</h1>
      <p className="mb-6 text-[14px] text-slate">
        Gather permanent notes, put them in order, then start an essay post or download a Word file for a paper.
      </p>

      <form action={createDraft} className="mb-8 flex gap-2">
        <label htmlFor="draft-title" className="sr-only">Title of new draft</label>
        <input id="draft-title" name="title" className="s-input" placeholder="Working title, e.g. Rest and the restless heart" />
        <button type="submit" className="s-btn s-btn-primary">New draft</button>
      </form>

      {rows.length === 0 ? (
        <p className="py-8 text-center text-slate italic">No drafts yet. Start one above, or press “Add to a draft” on any note.</p>
      ) : (
        <ul className="divide-y divide-[var(--ui-border)]">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/studio/notebook/drafts/${r.id}`} className="flex items-baseline gap-3 rounded-lg px-3 py-3 hover:bg-[var(--ui-hover)]">
                <span className="min-w-0 flex-1 truncate text-[16px] font-semibold text-ink">{r.title}</span>
                <span className="flex-none text-[13px] text-slate">
                  {r.notes} {r.notes === 1 ? "note" : "notes"}
                  {r.postId && " · essay started"} · {shortDate(r.updatedAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
