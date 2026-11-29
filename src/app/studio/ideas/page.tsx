import { asc, desc, eq, isNull, sql } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/db";
import { dateTime, shortDate } from "@/lib/dates";
import { CATEGORY_ORDER, getCategories } from "@/lib/categories";
import { addIdea } from "./actions";
import { IdeaColumn } from "./idea-column";

export const dynamic = "force-dynamic";

export default async function IdeaBoard() {
  const { ideas, posts } = schema;
  const cats = await getCategories();
  const TYPE_LABEL = Object.fromEntries(CATEGORY_ORDER.map((t) => [t, cats[t].singular])) as Record<string, string>;
  const typeOptions = CATEGORY_ORDER.filter((t) => cats[t].enabled).map((t) => ({ value: t, label: cats[t].singular }));
  const [ideaRows, drafting, ready, published] = await Promise.all([
    db
      .select({
        id: ideas.id,
        title: ideas.title,
        description: ideas.description,
        outlineId: ideas.outlineId,
        notes: sql<number>`(select count(*)::int from "outline_items" oi where oi."outline_id" = "ideas"."outline_id" and oi."note_id" is not null)`,
      })
      .from(ideas)
      .where(isNull(ideas.postId))
      .orderBy(asc(ideas.position), desc(ideas.createdAt)),
    db
      .select({ id: posts.id, title: posts.title, type: posts.type, wordCount: posts.wordCount, updatedAt: posts.updatedAt })
      .from(posts)
      .where(eq(posts.status, "draft"))
      .orderBy(desc(posts.updatedAt)),
    db
      .select({ id: posts.id, title: posts.title, type: posts.type, publishAt: posts.publishAt })
      .from(posts)
      .where(eq(posts.status, "scheduled"))
      .orderBy(asc(posts.publishAt)),
    db
      .select({ id: posts.id, title: posts.title, type: posts.type, publishedAt: posts.publishedAt })
      .from(posts)
      .where(eq(posts.status, "published"))
      .orderBy(desc(posts.publishedAt))
      .limit(5),
  ]);
  const realDrafts = drafting.filter((d) => d.title.trim() || d.wordCount > 0);
  const emptyDrafts = drafting.length - realDrafts.length;

  return (
    <main className="mx-auto max-w-[1280px] px-6 py-8">
      <h1 className="s-h1 mb-2">Ideas</h1>
      <p className="mb-6 text-[14px] text-slate">
        Jot an idea, drag ideas into the order you want to write them, then press Start writing. Everything after that follows your posts by itself.
      </p>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <section aria-labelledby="col-ideas" className="flex flex-col gap-3">
          <h2 id="col-ideas" className="s-col-title">Idea <span>{ideaRows.length}</span></h2>
          <form action={addIdea} className="s-panel flex flex-col gap-2 p-3">
            <label htmlFor="idea-title" className="sr-only">New idea</label>
            <input id="idea-title" name="title" required className="s-input" placeholder="A new idea…" />
            <label htmlFor="idea-desc" className="sr-only">One line about it (optional)</label>
            <input id="idea-desc" name="description" className="s-input text-[14px]" placeholder="One line about it (optional)" />
            <button type="submit" className="s-btn self-start">Add idea</button>
          </form>
          <IdeaColumn ideas={ideaRows} types={typeOptions} />
        </section>

        <section aria-labelledby="col-drafting" className="flex flex-col gap-3">
          <h2 id="col-drafting" className="s-col-title">Drafting <span>{realDrafts.length}</span></h2>
          {realDrafts.map((d) => (
            <Link key={d.id} href={`/studio/posts/${d.id}`} className="s-card">
              <span className="block font-semibold text-ink">{d.title || <span className="text-slate italic">Untitled</span>}</span>
              <span className="mt-1 block text-[13px] text-slate">
                {TYPE_LABEL[d.type]} · {d.wordCount.toLocaleString()} words · edited {shortDate(d.updatedAt)}
              </span>
            </Link>
          ))}
          {realDrafts.length === 0 && <p className="s-empty">Nothing being written.</p>}
          {emptyDrafts > 0 && (
            <Link href="/studio?status=draft" className="text-[13px] text-slate hover:text-ink">
              + {emptyDrafts} empty {emptyDrafts === 1 ? "draft" : "drafts"} in Posts
            </Link>
          )}
        </section>

        <section aria-labelledby="col-ready" className="flex flex-col gap-3">
          <h2 id="col-ready" className="s-col-title">Ready <span>{ready.length}</span></h2>
          {ready.map((d) => (
            <Link key={d.id} href={`/studio/posts/${d.id}`} className="s-card">
              <span className="block font-semibold text-ink">{d.title || "Untitled"}</span>
              <span className="mt-1 block text-[13px] text-slate">
                {TYPE_LABEL[d.type]} · goes out {d.publishAt ? dateTime(d.publishAt) : "soon"}
              </span>
            </Link>
          ))}
          {ready.length === 0 && <p className="s-empty">Nothing scheduled. Use Schedule… in the editor.</p>}
        </section>

        <section aria-labelledby="col-published" className="flex flex-col gap-3">
          <h2 id="col-published" className="s-col-title">Published <span className="sr-only">latest 5</span></h2>
          {published.map((d) => (
            <Link key={d.id} href={`/studio/posts/${d.id}`} className="s-card">
              <span className="block font-semibold text-ink">{d.title || "Untitled"}</span>
              <span className="mt-1 block text-[13px] text-slate">
                {TYPE_LABEL[d.type]} · {d.publishedAt ? shortDate(d.publishedAt) : ""}
              </span>
            </Link>
          ))}
          {published.length === 0 && <p className="s-empty">Nothing yet.</p>}
          <Link href="/studio?status=published" className="text-[13px] text-slate hover:text-ink">All published posts →</Link>
        </section>
      </div>
    </main>
  );
}
