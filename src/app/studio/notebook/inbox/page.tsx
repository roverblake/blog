import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { db, schema } from "@/db";
import { sourceAuthors } from "@/lib/notebook";
import { getSetting } from "@/lib/settings";
import { dateTime } from "@/lib/dates";
import { zoteroConfigured } from "@/lib/zotero";
import { dismissHighlights, noteFromHighlights } from "../actions";
import { SyncButton } from "../zotero-ui";

export const dynamic = "force-dynamic";

export default async function Inbox() {
  const { highlights, sources } = schema;
  const on = zoteroConfigured();
  const [rows, syncedAt, lastError] = await Promise.all([
    db
      .select({ h: highlights, s: { id: sources.id, title: sources.title, authors: sources.authors, year: sources.year } })
      .from(highlights)
      .innerJoin(sources, eq(sources.id, highlights.sourceId))
      .where(eq(highlights.status, "inbox"))
      .orderBy(asc(sources.title), asc(highlights.createdAt)),
    getSetting<string | null>("zotero_synced_at", null),
    getSetting<string>("zotero_last_error", ""),
  ]);
  const groups = new Map<string, { s: (typeof rows)[number]["s"]; hs: (typeof rows)[number]["h"][] }>();
  for (const r of rows) {
    const g = groups.get(r.s.id) ?? { s: r.s, hs: [] };
    g.hs.push(r.h);
    groups.set(r.s.id, g);
  }

  return (
    <main className="mx-auto max-w-[900px] px-6 py-8">
      <p className="mb-2 text-[14px]">
        <Link href="/studio/notebook" className="text-slate hover:text-ink">← Notebook</Link>
      </p>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="s-h1">Highlights inbox</h1>
        {on && <SyncButton />}
      </div>

      {!on ? (
        <ZoteroSetup />
      ) : (
        <>
          <p className="mb-8 text-[14px] text-slate">
            Highlights you make in Zotero arrive here (it checks about every half hour, or press Sync).
            Tick the ones that belong together and write a literature note from them, in your own words.
            {syncedAt && <> Last synced {dateTime(new Date(syncedAt))}.</>}
          </p>
          {lastError && <p role="alert" className="mb-6 text-[14px] text-[#a03328]">Last automatic sync failed: {lastError}</p>}
          {groups.size === 0 ? (
            <p className="py-10 text-center text-slate italic">The inbox is empty.</p>
          ) : (
            <div className="flex flex-col gap-10">
              {[...groups.values()].map(({ s, hs }) => (
                <form key={s.id} action={noteFromHighlights} className="s-panel">
                  <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
                    <h2>
                      <Link href={`/studio/notebook/sources/${s.id}`} className="writing text-[20px] text-ink italic hover:underline">
                        {s.title}
                      </Link>
                      <span className="ml-2 text-[14px] text-slate">{[sourceAuthors(s), s.year].filter(Boolean).join(", ")}</span>
                    </h2>
                    <span className="text-[13px] text-slate">{hs.length} {hs.length === 1 ? "highlight" : "highlights"}</span>
                  </div>
                  <ul className="flex flex-col gap-1">
                    {hs.map((h) => (
                      <li key={h.id}>
                        <label className="flex cursor-pointer gap-3 rounded-lg px-2 py-2 hover:bg-[var(--ui-hover)]">
                          <input type="checkbox" name="h" value={h.id} className="mt-1.5 h-4 w-4 flex-none accent-[var(--color-navy)]" />
                          <span className="min-w-0 flex-1">
                            {h.text && (
                              <span className="writing block border-l-2 pl-3 text-[17px] leading-[1.5] text-ink" style={{ borderColor: h.color ?? "var(--ui-border)" }}>
                                {h.text}
                              </span>
                            )}
                            {h.comment && <span className="mt-1 block pl-3 text-[14px] text-body">{h.comment}</span>}
                            {h.page && <span className="mt-1 block pl-3 text-[13px] text-slate">p. {h.page}</span>}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--ui-border)] pt-4">
                    <button type="submit" className="s-btn s-btn-primary">Write a note from ticked</button>
                    <button type="submit" formAction={dismissHighlights} className="s-btn">Dismiss ticked</button>
                  </div>
                </form>
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}

function ZoteroSetup() {
  return (
    <div className="s-panel mt-6 text-[15px] leading-[1.6]">
      <h2 className="s-panel-title">Connect Zotero (about five minutes, no code)</h2>
      <ol className="ml-5 list-decimal space-y-2">
        <li>Sign in at <a className="underline" href="https://www.zotero.org/settings/keys" target="_blank" rel="noreferrer">zotero.org/settings/keys</a>.</li>
        <li>Near the top it says <strong>“Your user ID for use in API calls is …”</strong>. Copy that number.</li>
        <li>Press <strong>Create new private key</strong>. Name it “Blake Johnson site”. Tick <strong>Allow library access</strong> only (leave write access off). Save, and copy the key it shows.</li>
        <li>In Railway, open the web service → <strong>Variables</strong>, and add two: <code>ZOTERO_USER_ID</code> (the number) and <code>ZOTERO_API_KEY</code> (the key). Railway redeploys by itself.</li>
        <li>Come back here and press <strong>Sync with Zotero</strong>.</li>
      </ol>
      <p className="mt-3 text-slate">The site can only read your library. It never changes anything in Zotero.</p>
    </div>
  );
}
