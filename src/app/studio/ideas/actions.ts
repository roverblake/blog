"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { derived, uniqueSlug } from "@/lib/post-service";
import { requireAdmin } from "@/lib/session";

const { ideas, posts, outlines, postNotes } = schema;
const Type = z.enum(["essay", "commonplace", "parish_letter", "sermon"]);

export async function addIdea(form: FormData) {
  await requireAdmin();
  const title = z.string().trim().max(300).parse(form.get("title") ?? "");
  if (!title) return;
  const description = z.string().trim().max(2000).catch("").parse(form.get("description") ?? "") || null;
  // New ideas go to the top.
  const rows = await db.select({ id: ideas.id, position: ideas.position }).from(ideas).where(eq(ideas.stage, "ideas"));
  for (const r of rows) await db.update(ideas).set({ position: r.position + 1 }).where(eq(ideas.id, r.id));
  await db.insert(ideas).values({ title, description, position: 0 });
  revalidatePath("/studio/ideas");
}

export async function updateIdea(id: string, form: FormData) {
  await requireAdmin();
  const title = z.string().trim().min(1).max(300).parse(form.get("title"));
  const description = z.string().trim().max(2000).catch("").parse(form.get("description") ?? "") || null;
  await db.update(ideas).set({ title, description }).where(eq(ideas.id, id));
  revalidatePath("/studio/ideas");
}

export async function deleteIdea(id: string) {
  await requireAdmin();
  await db.delete(ideas).where(eq(ideas.id, id));
  revalidatePath("/studio/ideas");
}

export async function reorderIdeas(ids: string[]) {
  await requireAdmin();
  for (const [i, id] of z.array(z.string().uuid()).max(500).parse(ids).entries()) {
    await db.update(ideas).set({ position: i }).where(eq(ideas.id, id));
  }
  revalidatePath("/studio/ideas");
}

/** Gather notes for an idea: opens (or makes) a Draft board with the idea's title. */
export async function gatherNotes(id: string) {
  await requireAdmin();
  const [idea] = await db.select().from(ideas).where(eq(ideas.id, id));
  if (!idea) throw new Error("Idea not found");
  let outlineId = idea.outlineId;
  if (!outlineId) {
    const [o] = await db.insert(outlines).values({ title: idea.title }).returning({ id: outlines.id });
    outlineId = o.id;
    await db.update(ideas).set({ outlineId }).where(eq(ideas.id, id));
  }
  redirect(`/studio/notebook/drafts/${outlineId}`);
}

/** Start writing: makes the post (from the idea's Draft board, if it has one) and opens the editor. */
export async function startWriting(id: string, form: FormData) {
  await requireAdmin();
  const type = Type.catch("essay").parse(form.get("type"));
  const [idea] = await db.select().from(ideas).where(eq(ideas.id, id));
  if (!idea) throw new Error("Idea not found");
  if (idea.postId) redirect(`/studio/posts/${idea.postId}`);

  let content: { type: "doc"; content: unknown[] } = { type: "doc", content: [{ type: "paragraph" }] };
  let noteIds: string[] = [];
  if (idea.outlineId) {
    const { draftDoc } = await import("@/lib/drafts");
    const built = await draftDoc(idea.outlineId, { noteTitles: false });
    if (built && built.noteIds.length) {
      content = built.doc;
      noteIds = built.noteIds;
    }
  }
  const slug = await uniqueSlug(idea.title);
  const [post] = await db
    .insert(posts)
    .values({
      type,
      slug,
      title: idea.title,
      summary: idea.description,
      content,
      ...derived(content),
      emailLists: type === "parish_letter" ? ["parish"] : type === "essay" ? ["essays"] : [],
    })
    .returning({ id: posts.id });
  if (noteIds.length) await db.insert(postNotes).values(noteIds.map((noteId) => ({ postId: post.id, noteId }))).onConflictDoNothing();
  if (idea.outlineId) await db.update(outlines).set({ postId: post.id }).where(eq(outlines.id, idea.outlineId));
  await db.update(ideas).set({ postId: post.id, stage: "drafting" }).where(eq(ideas.id, id));
  redirect(`/studio/posts/${post.id}`);
}
