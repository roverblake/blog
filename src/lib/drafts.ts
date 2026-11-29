import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { stripWikiLinks } from "@/lib/notebook";

const { outlines, outlineItems, notes, noteLinks, sources } = schema;

export type DraftItem = {
  id: string;
  position: number;
  text: string;
  noteId: string | null;
  noteTitle: string | null;
  noteText: string | null;
  noteKind: "fleeting" | "literature" | "permanent" | null;
};

export async function getDraft(id: string) {
  const [d] = await db.select().from(outlines).where(eq(outlines.id, id));
  if (!d) return null;
  const items: DraftItem[] = await db
    .select({
      id: outlineItems.id,
      position: outlineItems.position,
      text: outlineItems.text,
      noteId: outlineItems.noteId,
      noteTitle: notes.title,
      noteText: notes.contentText,
      noteKind: notes.kind,
    })
    .from(outlineItems)
    .leftJoin(notes, eq(notes.id, outlineItems.noteId))
    .where(eq(outlineItems.outlineId, id))
    .orderBy(asc(outlineItems.position), asc(outlineItems.createdAt));
  return { ...d, items };
}

type Block = { type: string; [k: string]: unknown };

/** The draft as one document: section headings (h2), each note's title as a smaller heading (h3), then its text. */
export async function draftDoc(id: string, opts: { noteTitles: boolean }) {
  const d = await getDraft(id);
  if (!d) return null;
  const ids = d.items.map((i) => i.noteId).filter(Boolean) as string[];
  const rows = ids.length ? await db.select({ id: notes.id, title: notes.title, content: notes.content }).from(notes).where(inArray(notes.id, ids)) : [];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const blocks: Block[] = [];
  for (const it of d.items) {
    if (!it.noteId) {
      if (it.text.trim()) blocks.push({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: it.text.trim() }] });
      continue;
    }
    const n = byId.get(it.noteId);
    if (!n) continue;
    if (opts.noteTitles && n.title.trim()) blocks.push({ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: stripWikiLinks(n.title.trim()) }] });
    blocks.push(...(((stripWikiLinks(n.content) as { content?: Block[] }).content) ?? []));
  }
  return { draft: d, doc: { type: "doc" as const, content: blocks.length ? blocks : [{ type: "paragraph" }] }, noteIds: ids };
}

/** Sources behind a draft: those of its notes, and of the notes linked to or from them. */
export async function draftSources(noteIds: string[]) {
  if (!noteIds.length) return [];
  // Linked in either direction: a permanent note may cite a literature note, or be cited by one.
  const [out, back] = await Promise.all([
    db.select({ id: noteLinks.toNoteId }).from(noteLinks).where(inArray(noteLinks.fromNoteId, noteIds)),
    db.select({ id: noteLinks.fromNoteId }).from(noteLinks).where(inArray(noteLinks.toNoteId, noteIds)),
  ]);
  const all = [...new Set([...noteIds, ...out.map((l) => l.id), ...back.map((l) => l.id)])];
  const rows = await db
    .selectDistinct({ id: sources.id, title: sources.title, authors: sources.authors, year: sources.year, citation: sources.citation, url: sources.url, itemType: sources.itemType })
    .from(notes)
    .innerJoin(sources, eq(sources.id, notes.sourceId))
    .where(inArray(notes.id, all));
  return rows.sort((a, b) => sortName(a).localeCompare(sortName(b)));
}

function sortName(s: { authors: { name?: string; last?: string }[]; title: string }) {
  const a = s.authors[0];
  const name = a?.last ?? a?.name ?? "";
  return (name.split(" ").pop() || s.title).toLowerCase();
}

/** "Chadwick, Henry" from "Henry Chadwick"; single names and "(tr.)" roles left as they are. */
export function invertName(name: string): string {
  const m = name.match(/^(.*?)(\s*\([^)]*\))?$/)!;
  const parts = m[1].trim().split(/\s+/);
  if (parts.length < 2) return name;
  const last = parts.pop()!;
  return `${last}, ${parts.join(" ")}${m[2] ?? ""}`;
}
