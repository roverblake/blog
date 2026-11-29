import { asc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { countWords } from "@/lib/content/text";
import { getDraft, draftSources } from "@/lib/drafts";
import { noteLabel, sourceLabel } from "@/lib/notebook";
import { DraftBoard } from "./draft-board";

export const dynamic = "force-dynamic";

export default async function DraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const d = await getDraft(id);
  if (!d) notFound();
  const { notes, posts } = schema;
  const noteIds = d.items.map((i) => i.noteId).filter(Boolean) as string[];
  const [all, srcs, post] = await Promise.all([
    db.select({ id: notes.id, title: notes.title, contentText: notes.contentText, kind: notes.kind }).from(notes).orderBy(asc(notes.title)),
    draftSources(noteIds),
    d.postId ? db.select({ id: posts.id, title: posts.title, status: posts.status }).from(posts).where(eq(posts.id, d.postId)).then((r) => r[0] ?? null) : null,
  ]);
  const inDraft = new Set(noteIds);
  const kindOrder = { permanent: 0, literature: 1, fleeting: 2 } as const;

  return (
    <DraftBoard
      key={d.id}
      draft={{ id: d.id, title: d.title }}
      items={d.items.map((i) => ({
        id: i.id,
        heading: i.noteId ? null : i.text,
        noteId: i.noteId,
        label: i.noteId ? noteLabel({ title: i.noteTitle ?? "", contentText: i.noteText ?? "" }) : "",
        kind: i.noteKind,
        preview: i.noteId && i.noteTitle ? (i.noteText ?? "").split("\n").filter(Boolean).slice(0, 2).join(" ") : "",
        words: countWords(i.noteText ?? ""),
      }))}
      candidates={all
        .filter((n) => !inDraft.has(n.id) && (n.title.trim() || n.contentText.trim()))
        .sort((a, b) => kindOrder[a.kind] - kindOrder[b.kind])
        .map((n) => ({ id: n.id, label: noteLabel(n) || "Empty note", kind: n.kind }))}
      sources={srcs.map((s) => sourceLabel(s))}
      post={post}
    />
  );
}
