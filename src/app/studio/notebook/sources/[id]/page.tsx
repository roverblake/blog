import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { KIND_LABEL, noteLabel, sourceAuthors } from "@/lib/notebook";
import { deleteSource, newNote, startReview, updateSource } from "../../actions";
import { SourceFields } from "../../source-form";
import { ConfirmButton } from "./confirm-button";

export const dynamic = "force-dynamic";

export default async function SourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { sources, notes } = schema;
  const [s] = await db.select().from(sources).where(eq(sources.id, id));
  if (!s) notFound();
  const rows = await db
    .select({ id: notes.id, title: notes.title, contentText: notes.contentText, kind: notes.kind })
    .from(notes)
    .where(eq(notes.sourceId, id))
    .orderBy(asc(notes.createdAt));
  const lit = rows.filter((r) => r.kind === "literature").length;

  return (
    <main className="mx-auto max-w-[900px] px-6 py-8">
      <p className="mb-2 text-[14px]">
        <Link href="/studio/notebook/sources" className="text-slate hover:text-ink">← Sources</Link>
      </p>
      <h1 className="writing mb-1 font-display text-[34px] leading-[1.2] text-ink italic">{s.title}</h1>
      <p className="mb-6 text-[15px] text-slate">{[sourceAuthors(s), s.year].filter(Boolean).join(", ")}</p>

      <div className="mb-8 flex flex-wrap gap-2">
        <form action={newNote}>
          <input type="hidden" name="sourceId" value={s.id} />
          <button type="submit" className="s-btn s-btn-primary">New literature note</button>
        </form>
        <form action={startReview.bind(null, s.id)}>
          <button
            type="submit"
            className="s-btn"
            disabled={lit === 0}
            title={lit ? "Starts an essay draft with your literature notes copied in, in the order you wrote them." : "Write a literature note first."}
          >
            Start a review draft
          </button>
        </form>
      </div>

      <h2 className="s-panel-title">Notes on this source</h2>
      {rows.length === 0 ? (
        <p className="mb-10 text-slate italic">None yet.</p>
      ) : (
        <ul className="mb-10 divide-y divide-[var(--ui-border)]">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/studio/notebook/${r.id}`} className="flex items-baseline gap-3 rounded-lg px-3 py-3 hover:bg-[var(--ui-hover)]">
                <span className={`s-kind s-kind-${r.kind}`}>{KIND_LABEL[r.kind]}</span>
                <span className="min-w-0 flex-1 truncate text-ink">{noteLabel(r) || <span className="text-slate italic">Empty note</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <details className="s-panel">
        <summary className="cursor-pointer text-[15px] font-semibold text-ink">Edit details</summary>
        <form action={updateSource.bind(null, s.id)} className="mt-4 flex flex-col gap-4">
          <SourceFields s={s} />
          <div className="flex items-center justify-between">
            <button type="submit" className="s-btn s-btn-primary">Save</button>
          </div>
        </form>
        <form action={deleteSource.bind(null, s.id)} className="mt-4 border-t border-[var(--ui-border)] pt-4">
          <ConfirmButton message="Delete this source? Its notes stay, without a source.">Delete source</ConfirmButton>
        </form>
      </details>
    </main>
  );
}
