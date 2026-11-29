"use server";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { NOTE_KINDS, noteText, renameLinks, stripWikiLinks, syncLinks, textToDoc } from "@/lib/notebook";
import { derived, uniqueSlug } from "@/lib/post-service";
import { requireAdmin } from "@/lib/session";

const { notes, sources, posts, postNotes, noteLinks } = schema;
const Kind = z.enum(NOTE_KINDS);

/** Quick capture from the Notebook page. Stays on the page so the next thought can follow. */
export async function captureNote(form: FormData) {
  await requireAdmin();
  const text = z.string().max(20000).parse(form.get("text") ?? "").trim();
  if (!text) return;
  const kind = Kind.catch("fleeting").parse(form.get("kind"));
  const content = textToDoc(text);
  const contentText = noteText(content);
  const [row] = await db.insert(notes).values({ kind, content, contentText }).returning({ id: notes.id });
  await syncLinks(row.id, contentText);
  revalidatePath("/studio/notebook");
}

/** New blank note (optionally titled, kind or source preset), opened in the editor. */
export async function newNote(form: FormData) {
  await requireAdmin();
  const title = z.string().max(300).catch("").parse(form.get("title") ?? "").trim();
  const kind = Kind.catch(title ? "permanent" : "fleeting").parse(form.get("kind"));
  const sourceId = z.string().uuid().nullable().catch(null).parse(form.get("sourceId") || null);
  const [row] = await db
    .insert(notes)
    .values({ kind: sourceId ? "literature" : kind, title, sourceId })
    .returning({ id: notes.id });
  if (title) {
    // Notes that already point at [[title]] now find it.
    const pointing = await db
      .select({ id: notes.id, text: notes.contentText })
      .from(notes)
      .where(sql`${notes.contentText} ilike ${"%[[" + title.replace(/[%_\\]/g, "\\$&") + "]]%"}`);
    for (const p of pointing) await syncLinks(p.id, p.text);
  }
  redirect(`/studio/notebook/${row.id}`);
}

const SaveInput = z.object({
  title: z.string().max(300),
  kind: Kind,
  sourceId: z.string().uuid().nullable(),
  content: z.object({ type: z.literal("doc") }).passthrough(),
});

export async function saveNote(id: string, input: z.infer<typeof SaveInput>) {
  await requireAdmin();
  const data = SaveInput.parse(input);
  const [before] = await db.select({ title: notes.title }).from(notes).where(eq(notes.id, id));
  if (!before) throw new Error("Note not found");
  const title = data.title.trim();
  if (title) {
    const [clash] = await db
      .select({ id: notes.id })
      .from(notes)
      .where(and(sql`lower(${notes.title}) = ${title.toLowerCase()}`, sql`${notes.id} <> ${id}`))
      .limit(1);
    if (clash) return { error: "Another note already has this title. Titles must be unique so [[links]] know where to go." };
  }
  const contentText = noteText(data.content);
  const [row] = await db
    .update(notes)
    .set({ title, kind: data.kind, sourceId: data.sourceId, content: data.content, contentText })
    .where(eq(notes.id, id))
    .returning({ updatedAt: notes.updatedAt });
  if (before.title !== title) {
    await renameLinks(id, before.title, title);
    if (title) {
      const pointing = await db
        .select({ id: notes.id, text: notes.contentText })
        .from(notes)
        .where(sql`${notes.contentText} ilike ${"%[[" + title.replace(/[%_\\]/g, "\\$&") + "]]%"}`);
      for (const p of pointing) if (p.id !== id) await syncLinks(p.id, p.text);
    }
  }
  const missing = await syncLinks(id, contentText);
  const links = await outgoing(id);
  return { savedAt: row.updatedAt.toISOString(), missing, links };
}

async function outgoing(id: string) {
  return db
    .select({ id: notes.id, title: notes.title })
    .from(noteLinks)
    .innerJoin(notes, eq(notes.id, noteLinks.toNoteId))
    .where(eq(noteLinks.fromNoteId, id))
    .orderBy(asc(notes.title));
}

export async function setArchived(id: string, archived: boolean) {
  await requireAdmin();
  await db.update(notes).set({ archivedAt: archived ? new Date() : null }).where(eq(notes.id, id));
  revalidatePath("/studio/notebook");
  revalidatePath(`/studio/notebook/${id}`);
}

export async function deleteNote(id: string) {
  await requireAdmin();
  await db.delete(notes).where(eq(notes.id, id));
  redirect("/studio/notebook");
}

/** Copy a note into a draft of the public Notes page. The notebook note stays private. */
export async function publishNote(id: string) {
  await requireAdmin();
  const [n] = await db.select().from(notes).where(eq(notes.id, id));
  if (!n) throw new Error("Note not found");
  const content = stripWikiLinks(n.content) as { type: "doc" };
  const slug = await uniqueSlug(n.title ? n.title : `note-${Date.now().toString(36)}`);
  const [row] = await db
    .insert(posts)
    .values({ type: "commonplace", slug, title: stripWikiLinks(n.title), content, ...derived(content), emailLists: [] })
    .returning({ id: posts.id });
  await db.insert(postNotes).values({ postId: row.id, noteId: id }).onConflictDoNothing();
  redirect(`/studio/posts/${row.id}`);
}

/* Sources ------------------------------------------------------------ */

const SourceInput = z.object({
  title: z.string().trim().min(1).max(500),
  authors: z.string().max(1000),
  year: z.string().max(20),
  itemType: z.enum(["book", "article", "other"]).catch("book"),
  url: z.string().max(1000),
  citation: z.string().max(2000),
});

function sourceValues(form: FormData) {
  const d = SourceInput.parse({
    title: form.get("title") ?? "",
    authors: form.get("authors") ?? "",
    year: form.get("year") ?? "",
    itemType: form.get("itemType"),
    url: form.get("url") ?? "",
    citation: form.get("citation") ?? "",
  });
  return {
    title: d.title,
    authors: d.authors.split(/;|\n/).map((a) => a.trim()).filter(Boolean).map((name) => ({ name })),
    year: d.year.trim() || null,
    itemType: d.itemType,
    url: /^https?:\/\//.test(d.url.trim()) ? d.url.trim() : null,
    citation: d.citation.trim() || null,
  };
}

export async function createSource(form: FormData) {
  await requireAdmin();
  const [row] = await db.insert(sources).values(sourceValues(form)).returning({ id: sources.id });
  redirect(`/studio/notebook/sources/${row.id}`);
}

export async function updateSource(id: string, form: FormData) {
  await requireAdmin();
  await db.update(sources).set(sourceValues(form)).where(eq(sources.id, id));
  revalidatePath(`/studio/notebook/sources/${id}`);
}

export async function deleteSource(id: string) {
  await requireAdmin();
  await db.delete(sources).where(eq(sources.id, id));
  redirect("/studio/notebook/sources");
}

/** Start a review draft from a source: its literature notes are copied in, in the order written. */
export async function startReview(sourceId: string) {
  await requireAdmin();
  const [s] = await db.select().from(sources).where(eq(sources.id, sourceId));
  if (!s) throw new Error("Source not found");
  const lit = await db
    .select({ id: notes.id, content: notes.content })
    .from(notes)
    .where(and(eq(notes.sourceId, sourceId), eq(notes.kind, "literature")))
    .orderBy(asc(notes.createdAt));
  const blocks: unknown[] = [];
  lit.forEach((n, i) => {
    if (i) blocks.push({ type: "horizontalRule" });
    blocks.push(...(((stripWikiLinks(n.content) as { content?: unknown[] }).content) ?? []));
  });
  const content = { type: "doc" as const, content: blocks.length ? blocks : [{ type: "paragraph" }] };
  const slug = await uniqueSlug(`review-${s.title}`);
  const [row] = await db
    .insert(posts)
    .values({ type: "essay", slug, title: s.title, kicker: "Review", content, ...derived(content), emailLists: ["essays"] })
    .returning({ id: posts.id });
  if (lit.length) await db.insert(postNotes).values(lit.map((n) => ({ postId: row.id, noteId: n.id }))).onConflictDoNothing();
  redirect(`/studio/posts/${row.id}`);
}

/* Zotero ------------------------------------------------------------- */

export async function syncZoteroNow(): Promise<{ ok: boolean; message: string }> {
  await requireAdmin();
  const { syncZotero, ZoteroError } = await import("@/lib/zotero");
  try {
    const r = await syncZotero();
    revalidatePath("/studio/notebook", "layout");
    const parts = [`${r.added} new ${r.added === 1 ? "highlight" : "highlights"}`];
    if (r.removed) parts.push(`${r.removed} removed`);
    return { ok: true, message: `Synced: ${parts.join(", ")}.` };
  } catch (e) {
    return { ok: false, message: e instanceof ZoteroError ? e.message : "Couldn't reach Zotero. Try again in a minute." };
  }
}

export async function findInZotero(q: string) {
  await requireAdmin();
  const { searchZotero, ZoteroError } = await import("@/lib/zotero");
  const query = z.string().trim().min(2).max(200).safeParse(q);
  if (!query.success) return { items: [], error: null };
  try {
    return { items: await searchZotero(query.data), error: null };
  } catch (e) {
    return { items: [], error: e instanceof ZoteroError ? e.message : "Couldn't reach Zotero." };
  }
}

export async function addFromZotero(key: string) {
  await requireAdmin();
  const { importZoteroItem } = await import("@/lib/zotero");
  const id = await importZoteroItem(z.string().regex(/^[A-Z0-9]{8}$/).parse(key));
  redirect(`/studio/notebook/sources/${id}`);
}

function highlightIds(form: FormData) {
  return form.getAll("h").map(String).filter((v) => /^[0-9a-f-]{36}$/.test(v));
}

/** Turn checked highlights (one source) into a literature note, quoted, ready for your own words. */
export async function noteFromHighlights(form: FormData) {
  await requireAdmin();
  const ids = highlightIds(form);
  if (!ids.length) return;
  const hs = await db.select().from(schema.highlights).where(inArray(schema.highlights.id, ids)).orderBy(asc(schema.highlights.createdAt));
  const sourceId = hs[0].sourceId;
  const blocks: unknown[] = [];
  for (const h of hs) {
    if (h.text) {
      const quote = h.page ? `${h.text} (p. ${h.page})` : h.text;
      blocks.push({ type: "blockquote", content: [{ type: "paragraph", content: [{ type: "text", text: quote }] }] });
    }
    if (h.comment) blocks.push({ type: "paragraph", content: [{ type: "text", text: h.comment }] });
  }
  blocks.push({ type: "paragraph" });
  const content = { type: "doc", content: blocks };
  const [row] = await db
    .insert(notes)
    .values({ kind: "literature", sourceId, content, contentText: noteText(content) })
    .returning({ id: notes.id });
  await db.update(schema.highlights).set({ status: "processed", noteId: row.id }).where(inArray(schema.highlights.id, ids));
  redirect(`/studio/notebook/${row.id}`);
}

export async function dismissHighlights(form: FormData) {
  await requireAdmin();
  const ids = highlightIds(form);
  if (ids.length) await db.update(schema.highlights).set({ status: "dismissed" }).where(inArray(schema.highlights.id, ids));
  revalidatePath("/studio/notebook", "layout");
}
