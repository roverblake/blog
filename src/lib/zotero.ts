import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSetting, setSetting } from "@/lib/settings";

const { sources, highlights } = schema;
// ZOTERO_API_URL only exists for local testing against a stand-in server.
const API = process.env.ZOTERO_API_URL?.trim() || "https://api.zotero.org";

export function zoteroConfigured(): boolean {
  return !!(process.env.ZOTERO_USER_ID?.trim() && process.env.ZOTERO_API_KEY?.trim());
}

function base() {
  return `${API}/users/${encodeURIComponent(process.env.ZOTERO_USER_ID!.trim())}`;
}

type ZCreator = { creatorType: string; firstName?: string; lastName?: string; name?: string };
type ZData = {
  key: string;
  version: number;
  itemType: string;
  parentItem?: string;
  title?: string;
  creators?: ZCreator[];
  date?: string;
  url?: string;
  publisher?: string;
  place?: string;
  publicationTitle?: string;
  edition?: string;
  ISBN?: string;
  DOI?: string;
  annotationType?: string;
  annotationText?: string;
  annotationComment?: string;
  annotationColor?: string;
  annotationPageLabel?: string;
};
type ZItem = { key: string; version: number; data: ZData; meta?: { parsedDate?: string } };

export class ZoteroError extends Error {}

async function zget(path: string): Promise<Response> {
  const res = await fetch(`${base()}${path}`, {
    headers: { "Zotero-API-Key": process.env.ZOTERO_API_KEY!.trim(), "Zotero-API-Version": "3" },
    cache: "no-store",
  });
  if (res.status === 403) throw new ZoteroError("Zotero refused the key. Check ZOTERO_USER_ID and ZOTERO_API_KEY, and that the key can read your library.");
  if (res.status === 429) throw new ZoteroError("Zotero asked us to slow down. Try again in a few minutes.");
  if (!res.ok) throw new ZoteroError(`Zotero answered with an error (${res.status}).`);
  return res;
}

async function allPages(path: string): Promise<{ items: ZItem[]; version: number }> {
  const items: ZItem[] = [];
  let start = 0;
  let version = 0;
  for (let guard = 0; guard < 100; guard++) {
    const sep = path.includes("?") ? "&" : "?";
    const res = await zget(`${path}${sep}format=json&limit=100&start=${start}`);
    version = Number(res.headers.get("Last-Modified-Version") ?? version);
    const page = (await res.json()) as ZItem[];
    items.push(...page);
    const total = Number(res.headers.get("Total-Results") ?? items.length);
    start += page.length;
    if (!page.length || start >= total) break;
  }
  return { items, version };
}

async function byKeys(keys: string[]): Promise<ZItem[]> {
  const out: ZItem[] = [];
  for (let i = 0; i < keys.length; i += 50) {
    const chunk = keys.slice(i, i + 50);
    const res = await zget(`/items?itemKey=${chunk.join(",")}&format=json&limit=50`);
    out.push(...((await res.json()) as ZItem[]));
  }
  return out;
}

const ROLE: Record<string, string> = { editor: "ed.", translator: "tr.", seriesEditor: "ser. ed." };

export function sourceFromZotero(item: ZItem) {
  const d = item.data;
  const authors = (d.creators ?? []).map((c) => {
    const name = c.name ?? [c.firstName, c.lastName].filter(Boolean).join(" ");
    return { name: ROLE[c.creatorType] ? `${name} (${ROLE[c.creatorType]})` : name };
  }).filter((a) => a.name);
  const year = item.meta?.parsedDate?.slice(0, 4) ?? d.date?.match(/\d{4}/)?.[0] ?? null;
  const citation =
    [d.publicationTitle, d.edition && `${d.edition} ed.`, d.place, d.publisher].filter(Boolean).join(", ") || null;
  return {
    zoteroKey: item.key,
    itemType: d.itemType === "book" || d.itemType === "bookSection" ? "book" : /article/i.test(d.itemType) ? "article" : "other",
    title: d.title?.trim() || "Untitled",
    authors,
    year,
    url: d.url || (d.DOI ? `https://doi.org/${d.DOI}` : null),
    citation,
    raw: d,
  };
}

async function upsertSources(items: ZItem[]): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const it of items) {
    const v = sourceFromZotero(it);
    const [row] = await db
      .insert(sources)
      .values(v)
      .onConflictDoUpdate({ target: sources.zoteroKey, set: { title: v.title, authors: v.authors, year: v.year, url: v.url, citation: v.citation, itemType: v.itemType, raw: v.raw } })
      .returning({ id: sources.id });
    ids.set(it.key, row.id);
  }
  return ids;
}

/** Search the Zotero library (title, author, year) for the "Add from Zotero" box. */
export async function searchZotero(q: string) {
  const res = await zget(`/items/top?q=${encodeURIComponent(q)}&qmode=titleCreatorYear&format=json&limit=12&itemType=-attachment`);
  const items = (await res.json()) as ZItem[];
  return items
    .filter((i) => !["attachment", "note", "annotation"].includes(i.data.itemType))
    .map((i) => ({ key: i.key, ...sourceFromZotero(i), raw: undefined }));
}

/** Bring one Zotero item in as a Source (or update it). Returns the source id. */
export async function importZoteroItem(key: string): Promise<string> {
  const [item] = await byKeys([key]);
  if (!item) throw new ZoteroError("That item is no longer in Zotero.");
  const ids = await upsertSources([item]);
  return ids.get(key)!;
}

/**
 * Pull highlights (and their books or articles) made since the last sync.
 * Highlights land in the Inbox; their items become Sources.
 */
export async function syncZotero(): Promise<{ added: number; updated: number; removed: number }> {
  if (!zoteroConfigured()) throw new ZoteroError("Zotero isn't connected yet.");
  const since = await getSetting<number>("zotero_version", 0);
  const { items: anns, version } = await allPages(`/items?itemType=annotation&since=${since}`);
  const usable = anns.filter((a) => ["highlight", "underline", "note"].includes(a.data.annotationType ?? "") && (a.data.annotationText || a.data.annotationComment));

  // annotation → attachment → book/article
  const attachKeys = [...new Set(usable.map((a) => a.data.parentItem).filter(Boolean) as string[])];
  const attachments = await byKeys(attachKeys);
  const parentOf = new Map(attachments.map((a) => [a.key, a.data.parentItem ?? a.key]));
  const topKeys = [...new Set([...parentOf.values()])];
  // New items are added; known ones refreshed so title changes in Zotero come through.
  const sourceIds = await upsertSources(await byKeys(topKeys));

  let added = 0;
  let updated = 0;
  for (const a of usable) {
    const top = parentOf.get(a.data.parentItem ?? "");
    const sourceId = top ? sourceIds.get(top) : undefined;
    if (!sourceId) continue;
    const vals = {
      text: (a.data.annotationText ?? "").trim(),
      comment: a.data.annotationComment?.trim() || null,
      page: a.data.annotationPageLabel || null,
      color: a.data.annotationColor || null,
    };
    const [existing] = await db.select({ id: highlights.id }).from(highlights).where(eq(highlights.zoteroKey, a.key));
    if (existing) {
      await db.update(highlights).set({ ...vals, sourceId }).where(eq(highlights.id, existing.id));
      updated++;
    } else {
      await db.insert(highlights).values({ ...vals, sourceId, zoteroKey: a.key });
      added++;
    }
  }

  // Highlights deleted in Zotero leave the Inbox (ones already made into notes stay).
  let removed = 0;
  if (since > 0) {
    const res = await zget(`/deleted?since=${since}`);
    const del = ((await res.json()) as { items?: string[] }).items ?? [];
    if (del.length) {
      const gone = await db
        .delete(highlights)
        .where(and(inArray(highlights.zoteroKey, del), eq(highlights.status, "inbox")))
        .returning({ id: highlights.id });
      removed = gone.length;
    }
  }

  await setSetting("zotero_version", version || since);
  await setSetting("zotero_synced_at", new Date().toISOString());
  await setSetting("zotero_last_error", "");
  return { added, updated, removed };
}

/** Called by the cron: syncs at most every 30 minutes. Never throws. */
export async function maybeSyncZotero(): Promise<string> {
  if (!zoteroConfigured()) return "off";
  const last = await getSetting<string | null>("zotero_synced_at", null);
  if (last && Date.now() - new Date(last).getTime() < 30 * 60_000) return "skipped";
  try {
    const r = await syncZotero();
    return `added ${r.added}`;
  } catch (e) {
    await setSetting("zotero_last_error", e instanceof Error ? e.message : String(e));
    return "error";
  }
}
