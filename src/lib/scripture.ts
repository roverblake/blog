import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export type Version = "ESV" | "KJV";
export type Passage = { reference: string; version: Version; paragraphs: string[] };

export const ESV_NOTICE =
  "Scripture quotations marked ESV are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.";

// ESV_API_URL and KJV_API_URL exist only for local testing against stand-in servers.
export function esvAvailable(): boolean {
  return !!process.env.ESV_API_KEY?.trim();
}

export class ScriptureError extends Error {}

/** "jn 3 16-18" → "jn 3:16-18": tidy what was typed before asking the Bible service. */
function tidy(ref: string): string {
  return ref
    .trim()
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^(\d?\s?[A-Za-z. ]+?)\s+(\d+)\s+(\d+)/, "$1 $2:$3")
    .slice(0, 80);
}

function splitParas(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(/\n\s*\n/)
    .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean).join("\n"))
    .filter(Boolean);
}

async function fromEsv(q: string): Promise<Passage> {
  const params = new URLSearchParams({
    q,
    "include-passage-references": "false",
    "include-verse-numbers": "false",
    "include-first-verse-numbers": "false",
    "include-footnotes": "false",
    "include-footnote-body": "false",
    "include-headings": "false",
    "include-short-copyright": "false",
    "include-copyright": "false",
    "indent-paragraphs": "0",
    "indent-poetry": "false",
    "include-selahs": "true",
  });
  const res = await fetch(`${process.env.ESV_API_URL?.trim() || "https://api.esv.org/v3/passage/text/"}?${params}`, {
    headers: { Authorization: `Token ${process.env.ESV_API_KEY!.trim()}` },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) throw new ScriptureError("The ESV service refused the key. Check ESV_API_KEY in Railway.");
  if (!res.ok) throw new ScriptureError("The ESV service didn't answer. Try again in a moment.");
  const data = (await res.json()) as { canonical?: string; passages?: string[] };
  const text = (data.passages ?? []).join("\n\n").trim();
  if (!text || !data.canonical) throw new ScriptureError(`Couldn't find “${q}”. Try a form like John 3:16–18.`);
  return { reference: data.canonical, version: "ESV", paragraphs: splitParas(text) };
}

async function fromKjv(q: string): Promise<Passage> {
  const res = await fetch(`${process.env.KJV_API_URL?.trim() || "https://bible-api.com"}/${encodeURIComponent(q)}?translation=kjv`, { cache: "no-store" });
  if (res.status === 404) throw new ScriptureError(`Couldn't find “${q}”. Try a form like John 3:16–18.`);
  if (!res.ok) throw new ScriptureError("The Bible service didn't answer. Try again in a moment.");
  const data = (await res.json()) as { reference?: string; text?: string; verses?: { text: string }[] };
  const text = (data.verses?.map((v) => v.text.trim()).join(" ") ?? data.text ?? "").replace(/\s+/g, " ").trim();
  if (!text || !data.reference) throw new ScriptureError(`Couldn't find “${q}”.`);
  return { reference: data.reference, version: "KJV", paragraphs: [text] };
}

/** Look up a passage (cached), in the ESV if a key is set, otherwise the King James Version. */
export async function lookupPassage(input: string, version: Version): Promise<Passage> {
  const q = tidy(input);
  if (!/[A-Za-z]/.test(q) || !/\d/.test(q)) throw new ScriptureError("Type a reference like John 3:16 or Psalm 23.");
  const v: Version = version === "ESV" && esvAvailable() ? "ESV" : "KJV";
  const key = `${v}|${q.toLowerCase()}`;
  const [hit] = await db.select().from(schema.scripturePassages).where(eq(schema.scripturePassages.reference, key));
  if (hit) return JSON.parse(hit.text) as Passage;
  const p = v === "ESV" ? await fromEsv(q) : await fromKjv(q);
  await db
    .insert(schema.scripturePassages)
    .values({ reference: key, version: v, text: JSON.stringify(p) })
    .onConflictDoNothing();
  return p;
}

/** True if a document quotes the ESV (a source line ending "(ESV)"), so the notice must be shown. */
export function quotesEsv(doc: unknown): boolean {
  return /\(ESV\)/.test(JSON.stringify(doc ?? ""));
}
