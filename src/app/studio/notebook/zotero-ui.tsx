"use client";

import { useEffect, useState, useTransition } from "react";
import { addFromZotero, findInZotero, syncZoteroNow } from "./actions";

export function SyncButton({ label = "Sync with Zotero" }: { label?: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <span className="inline-flex items-center gap-3">
      <button type="button" className="s-btn" disabled={pending} onClick={() => start(async () => setMsg(await syncZoteroNow()))}>
        {pending ? "Syncing…" : label}
      </button>
      {msg && (
        <span role="status" className={`text-[14px] ${msg.ok ? "text-slate" : "text-[#a03328]"}`}>
          {msg.message}
        </span>
      )}
    </span>
  );
}

type Hit = { key: string; title: string; year: string | null; authors: { name: string }[] };

/** Search box: find a book or article in Zotero and add it as a source. */
export function ZoteroSearch() {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => {
      setBusy(true);
      const r = await findInZotero(q);
      setHits(r.items as Hit[]);
      setErr(r.error);
      setBusy(false);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div>
      <label htmlFor="zsearch" className="s-label">
        Find in Zotero
      </label>
      <input id="zsearch" value={q} onChange={(e) => setQ(e.target.value)} className="s-input" placeholder="Title, author or year" autoComplete="off" />
      {err && <p className="mt-2 text-[14px] text-[#a03328]">{err}</p>}
      {busy && <p className="mt-2 text-[14px] text-slate">Searching…</p>}
      {hits.length > 0 && (
        <ul className="mt-2 divide-y divide-[var(--ui-border)]">
          {hits.map((h) => (
            <li key={h.key} className="flex items-baseline gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="writing text-[17px] text-ink italic">{h.title}</span>
                <span className="ml-2 text-[14px] text-slate">{[h.authors.map((a) => a.name).join(", "), h.year].filter(Boolean).join(", ")}</span>
              </span>
              <form action={addFromZotero.bind(null, h.key)}>
                <button type="submit" className="s-btn min-h-8">
                  Add
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {!busy && !err && q.trim().length >= 2 && hits.length === 0 && <p className="mt-2 text-[14px] text-slate">Nothing found in Zotero.</p>}
    </div>
  );
}
