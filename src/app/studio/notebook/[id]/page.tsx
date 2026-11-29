import { asc, desc, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db, schema } from "@/db";
import { listSources, noteLabel, sourceLabel, wikiTitles } from "@/lib/notebook";
import { NoteEditor } from "./note-editor";

export const dynamic = "force-dynamic";

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { notes, noteLinks, postNotes, posts, outlines, outlineItems } = schema;
  const [note] = await db.select().from(notes).where(eq(notes.id, id));
  if (!note) notFound();

  const [srcs, titles, out, back, pubs, drafts, inDrafts] = await Promise.all([
    listSources(),
    db.select({ id: notes.id, title: notes.title }).from(notes).orderBy(asc(notes.title)),
    db
      .select({ id: notes.id, title: notes.title })
      .from(noteLinks)
      .innerJoin(notes, eq(notes.id, noteLinks.toNoteId))
      .where(eq(noteLinks.fromNoteId, id))
      .orderBy(asc(notes.title)),
    db
      .select({ id: notes.id, title: notes.title, contentText: notes.contentText, kind: notes.kind })
      .from(noteLinks)
      .innerJoin(notes, eq(notes.id, noteLinks.fromNoteId))
      .where(eq(noteLinks.toNoteId, id))
      .orderBy(desc(notes.updatedAt)),
    db
      .select({ id: posts.id, title: posts.title, status: posts.status, type: posts.type })
      .from(postNotes)
      .innerJoin(posts, eq(posts.id, postNotes.postId))
      .where(eq(postNotes.noteId, id)),
    db.select({ id: outlines.id, title: outlines.title }).from(outlines).orderBy(desc(outlines.updatedAt)),
    db
      .select({ id: outlines.id, title: outlines.title })
      .from(outlineItems)
      .innerJoin(outlines, eq(outlines.id, outlineItems.outlineId))
      .where(eq(outlineItems.noteId, id)),
  ]);
  const have = new Set(titles.map((t) => t.title.toLowerCase()));
  const missing = wikiTitles(note.contentText).filter((t) => !have.has(t.toLowerCase()));

  return (
    <NoteEditor
      key={note.id}
      initial={{
        id: note.id,
        title: note.title,
        kind: note.kind,
        sourceId: note.sourceId,
        content: note.content as never,
        archived: !!note.archivedAt,
        isHub: note.isHub,
      }}
      sources={srcs.map((s) => ({ id: s.id, label: sourceLabel(s) }))}
      titles={titles.filter((t) => t.title && t.id !== note.id).map((t) => t.title)}
      links={out}
      missing={missing}
      backlinks={back.map((b) => ({ id: b.id, label: noteLabel(b), kind: b.kind, snippet: snippet(b.contentText, note.title) }))}
      publicVersions={pubs}
      drafts={drafts.filter((d) => !inDrafts.some((x) => x.id === d.id))}
      inDrafts={inDrafts}
    />
  );
}

/** The line of the linking note that mentions this one. */
function snippet(text: string, title: string): string {
  const line = text.split("\n").find((l) => title && l.toLowerCase().includes(`[[${title.toLowerCase()}]]`)) ?? text.split("\n")[0] ?? "";
  return line.length > 200 ? `${line.slice(0, 198)}…` : line;
}
