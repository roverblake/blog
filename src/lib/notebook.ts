import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { docToText } from "@/lib/content/text";
import type { Doc } from "@/lib/content/types";

const { notes, noteLinks, sources } = schema;

export { NOTE_KINDS, KIND_LABEL, KIND_HINT, type NoteKind } from "./notebook-kinds";

const WIKI = /\[\[([^\[\]\n]{1,200})\]\]/g;

/** Titles written as [[Title]] in a note's text. */
export function wikiTitles(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(WIKI)) out.add(m[1].trim());
  return [...out].filter(Boolean);
}

/** [[Title]] becomes plain "Title" (used when a note leaves the private notebook). */
export function stripWikiLinks<T>(doc: T): T {
  return JSON.parse(JSON.stringify(doc).replace(WIKI, "$1")) as T;
}

/** What a note is called in lists: its title, or its first words. */
export function noteLabel(n: { title: string; contentText: string }): string {
  if (n.title.trim()) return n.title.trim();
  const first = n.contentText.trim().split("\n")[0] ?? "";
  return first.length > 90 ? `${first.slice(0, 88).trimEnd()}…` : first;
}

export function sourceAuthors(s: { authors: { first?: string; last?: string; name?: string }[] }): string {
  return s.authors
    .map((a) => a.name ?? [a.first, a.last].filter(Boolean).join(" "))
    .filter(Boolean)
    .join(", ");
}

export function sourceLabel(s: { title: string; year: string | null; authors: { first?: string; last?: string; name?: string }[] }): string {
  const who = sourceAuthors(s);
  return [who, s.title].filter(Boolean).join(", ") + (s.year ? ` (${s.year})` : "");
}

export function noteText(content: unknown): string {
  return docToText(content as Doc);
}

/** Rebuild the link rows for one note from the [[Title]]s in its text. Returns titles with no note yet. */
export async function syncLinks(noteId: string, text: string): Promise<string[]> {
  const titles = wikiTitles(text);
  await db.delete(noteLinks).where(eq(noteLinks.fromNoteId, noteId));
  if (!titles.length) return [];
  const lower = titles.map((t) => t.toLowerCase());
  const found = await db
    .select({ id: notes.id, title: notes.title })
    .from(notes)
    .where(inArray(sql`lower(${notes.title})`, lower));
  const targets = found.filter((f) => f.id !== noteId);
  if (targets.length) {
    await db
      .insert(noteLinks)
      .values(targets.map((t) => ({ fromNoteId: noteId, toNoteId: t.id })))
      .onConflictDoNothing();
  }
  const have = new Set(found.map((f) => f.title.toLowerCase()));
  return titles.filter((t) => !have.has(t.toLowerCase()));
}

/** After a rename, rewrite [[Old]] as [[New]] in every note that links here. */
export async function renameLinks(noteId: string, oldTitle: string, newTitle: string) {
  if (!oldTitle.trim() || oldTitle === newTitle) return;
  const from = await db
    .select({ id: notes.id, content: notes.content })
    .from(noteLinks)
    .innerJoin(notes, eq(notes.id, noteLinks.fromNoteId))
    .where(eq(noteLinks.toNoteId, noteId));
  const esc = (s: string) => JSON.stringify(s).slice(1, -1);
  const pattern = new RegExp(`\\[\\[\\s*${esc(oldTitle.trim()).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\]\\]`, "gi");
  for (const n of from) {
    const json = JSON.stringify(n.content);
    const next = json.replace(pattern, `[[${esc(newTitle.trim())}]]`);
    if (next === json) continue;
    const content = JSON.parse(next);
    await db.update(notes).set({ content, contentText: noteText(content) }).where(eq(notes.id, n.id));
  }
  if (!newTitle.trim()) {
    await db.delete(noteLinks).where(and(eq(noteLinks.toNoteId, noteId)));
  }
}

export async function listSources() {
  return db.select().from(sources).orderBy(sources.title);
}

/** Plain text (blank-line separated) to a document. */
export function textToDoc(text: string) {
  const paras = text.replace(/\r/g, "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return {
    type: "doc",
    content: paras.map((p) => ({
      type: "paragraph",
      content: p.split("\n").flatMap((line, i) => [
        ...(i ? [{ type: "hardBreak" }] : []),
        ...(line ? [{ type: "text", text: line }] : []),
      ]),
    })),
  };
}
