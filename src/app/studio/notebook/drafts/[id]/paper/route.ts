import { buildDocx, type Run } from "@/lib/docx";
import { draftDoc, draftSources, invertName } from "@/lib/drafts";
import { requireAdmin } from "@/lib/session";
import { getSiteIdentity } from "@/lib/site-identity";

export const dynamic = "force-dynamic";

/** Download a draft as a Word file: notes in order, then a bibliography of their sources. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
  const built = await draftDoc(id, { noteTitles: false });
  if (!built) return new Response("Not found", { status: 404 });
  const srcs = await draftSources(built.noteIds);
  // Chicago-style bibliography: Last, First, and First Last. Title. Translated by …. Edition, Year.
  const bibliography: Run[][] = srcs.map((s) => {
    const names = s.authors.map((a) => a.name ?? [a.first, a.last].filter(Boolean).join(" ")).filter(Boolean);
    const role = (n: string) => n.match(/\((tr|ed)\.\)$/)?.[1];
    const plain = (n: string) => n.replace(/\s*\([^)]*\)$/, "");
    const authors = names.filter((n) => !role(n)).map(plain);
    const trs = names.filter((n) => role(n) === "tr").map(plain);
    const eds = names.filter((n) => role(n) === "ed").map(plain);
    const list = (xs: string[]) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")}, and ${xs[xs.length - 1]}`);
    const runs: Run[] = [];
    const lead = authors.length ? list([invertName(authors[0]), ...authors.slice(1)]) : eds.length ? `${list([invertName(eds[0]), ...eds.slice(1)])}, ed.` : "";
    if (lead) runs.push({ text: `${lead.replace(/\.$/, "")}. ` });
    if (s.itemType === "article") runs.push({ text: `“${s.title}.” ` });
    else runs.push({ text: s.title, italic: true }, { text: ". " });
    if (trs.length) runs.push({ text: `Translated by ${list(trs)}. ` });
    if (eds.length && authors.length) runs.push({ text: `Edited by ${list(eds)}. ` });
    const tail = [s.citation, s.year].filter(Boolean).join(", ");
    if (tail) runs.push({ text: `${tail}.` });
    if (s.url) runs.push({ text: ` ${s.url}` });
    return runs;
  });
  const title = built.draft.title.replace(/^Draft:\s*/, "") || "Untitled";
  const bytes = buildDocx({ title, author: (await getSiteIdentity()).title, doc: built.doc, bibliography });
  const file = title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 80) || "paper";
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="${file.replace(/[^\x20-\x7e]/g, "")}.docx"; filename*=UTF-8''${encodeURIComponent(file)}.docx`,
    },
  });
}
