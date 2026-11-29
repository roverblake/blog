"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { KIND_LABEL, type NoteKind } from "@/lib/notebook-kinds";
import { addToDraft, deleteDraft, removeDraftItem, renameDraft, renameDraftItem, reorderDraft, startEssayFromDraft } from "../../actions";

type Item = { id: string; heading: string | null; noteId: string | null; label: string; kind: NoteKind | null; preview: string; words: number };

export function DraftBoard({
  draft,
  items: initialItems,
  candidates,
  sources,
  post,
}: {
  draft: { id: string; title: string };
  items: Item[];
  candidates: { id: string; label: string; kind: NoteKind }[];
  sources: string[];
  post: { id: string; title: string; status: string } | null;
}) {
  const [items, setItems] = useState(initialItems);
  useEffect(() => setItems(initialItems), [initialItems]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [, start] = useTransition();
  const [pick, setPick] = useState("");
  const words = items.reduce((a, i) => a + i.words, 0);
  const hasNotes = items.some((i) => i.noteId);

  function commit(next: Item[]) {
    setItems(next);
    start(() => reorderDraft(draft.id, next.map((i) => i.id)));
  }
  function move(idx: number, d: number) {
    const j = idx + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[idx], next[j]] = [next[j], next[idx]];
    commit(next);
  }

  return (
    <main className="mx-auto max-w-[820px] px-6 py-8">
      <p className="mb-2 text-[14px]">
        <Link href="/studio/notebook/drafts" className="text-slate hover:text-ink">← Drafts</Link>
      </p>
      <label htmlFor="draft-name" className="sr-only">Draft title</label>
      <input
        id="draft-name"
        defaultValue={draft.title}
        onBlur={(e) => e.target.value !== draft.title && start(() => renameDraft(draft.id, e.target.value))}
        className="writing mb-1 w-full border-0 bg-transparent font-display text-[34px] leading-[1.2] text-ink outline-none"
      />
      <p className="mb-6 text-[14px] text-slate">
        {items.filter((i) => i.noteId).length} notes · {words.toLocaleString()} words. Drag to reorder, or use the arrows.
      </p>

      <div className="mb-8 flex flex-wrap gap-2">
        {post ? (
          <Link href={`/studio/posts/${post.id}`} className="s-btn s-btn-primary">Open the essay draft</Link>
        ) : (
          <form action={startEssayFromDraft.bind(null, draft.id)}>
            <button type="submit" className="s-btn s-btn-primary" disabled={!hasNotes} title="Copies these notes, in this order, into a new essay post. Your notes stay as they are.">
              Start an essay post
            </button>
          </form>
        )}
        <a
          href={hasNotes ? `/studio/notebook/drafts/${draft.id}/paper` : undefined}
          aria-disabled={!hasNotes}
          className={`s-btn ${hasNotes ? "" : "pointer-events-none opacity-50"}`}
          title="A Word file: title, your notes in order, and a bibliography from their sources."
        >
          Download for a paper (Word)
        </a>
      </div>

      {items.length === 0 ? (
        <p className="s-panel mb-6 text-center text-slate italic">Empty. Add notes below, or press “Add to a draft” on any note.</p>
      ) : (
        <ol className="mb-6 flex flex-col gap-2">
          {items.map((it, idx) => (
            <li
              key={it.id}
              draggable
              onDragStart={() => setDragId(it.id)}
              onDragEnd={() => setDragId(null)}
              onDragOver={(e) => {
                e.preventDefault();
                if (!dragId || dragId === it.id) return;
                const from = items.findIndex((x) => x.id === dragId);
                const next = [...items];
                const [m] = next.splice(from, 1);
                next.splice(idx, 0, m);
                setItems(next);
              }}
              onDrop={(e) => {
                e.preventDefault();
                commit(items);
              }}
              className={`group flex items-start gap-3 ${it.heading !== null ? "mt-4" : "s-panel p-4"} ${dragId === it.id ? "opacity-40" : ""}`}
            >
              <span aria-hidden className="mt-1 cursor-grab text-slate select-none" title="Drag to reorder">⋮⋮</span>
              <div className="min-w-0 flex-1">
                {it.heading !== null ? (
                  <input
                    aria-label="Section heading"
                    defaultValue={it.heading}
                    onBlur={(e) => e.target.value !== it.heading && start(() => renameDraftItem(draft.id, it.id, e.target.value))}
                    className="w-full border-0 border-b border-[var(--ui-border)] bg-transparent pb-1 text-[13px] font-semibold tracking-[0.06em] text-ink uppercase outline-none"
                  />
                ) : (
                  <>
                    <div className="flex items-baseline gap-3">
                      {it.kind && <span className={`s-kind s-kind-${it.kind}`}>{KIND_LABEL[it.kind]}</span>}
                      <Link href={`/studio/notebook/${it.noteId}`} className="min-w-0 flex-1 truncate font-semibold text-ink hover:underline">
                        {it.label || "Empty note"}
                      </Link>
                      <span className="text-[13px] text-slate">{it.words} w</span>
                    </div>
                    {it.preview && <p className="writing mt-1 line-clamp-2 text-[16px] leading-[1.45] text-body">{it.preview}</p>}
                  </>
                )}
              </div>
              <div className="flex flex-none items-center gap-1 opacity-60 group-hover:opacity-100">
                <button type="button" className="s-btn min-h-7 px-2" aria-label="Move up" onClick={() => move(idx, -1)} disabled={idx === 0}>↑</button>
                <button type="button" className="s-btn min-h-7 px-2" aria-label="Move down" onClick={() => move(idx, 1)} disabled={idx === items.length - 1}>↓</button>
                <button
                  type="button"
                  className="s-btn min-h-7 px-2"
                  aria-label="Remove from draft"
                  title="Remove from this draft (the note itself stays)"
                  onClick={() => {
                    setItems(items.filter((x) => x.id !== it.id));
                    start(() => removeDraftItem(draft.id, it.id));
                  }}
                >
                  ×
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      <div className="s-panel flex flex-col gap-4">
        <form action={addToDraft.bind(null, draft.id)} onSubmit={() => setTimeout(() => setPick(""), 0)} className="flex gap-2">
          <label htmlFor="add-note" className="sr-only">Add a note</label>
          <select id="add-note" name="noteId" value={pick} onChange={(e) => setPick(e.target.value)} className="s-select">
            <option value="">Add a note…</option>
            {(["permanent", "literature", "fleeting"] as const).map((k) => {
              const group = candidates.filter((c) => c.kind === k);
              return group.length ? (
                <optgroup key={k} label={KIND_LABEL[k]}>
                  {group.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </optgroup>
              ) : null;
            })}
          </select>
          <button type="submit" className="s-btn" disabled={!pick}>Add</button>
        </form>
        <form action={addToDraft.bind(null, draft.id)} className="flex gap-2">
          <label htmlFor="add-heading" className="sr-only">Add a section heading</label>
          <input id="add-heading" name="heading" className="s-input" placeholder="Add a section heading, e.g. I. The problem" />
          <button type="submit" className="s-btn">Add</button>
        </form>
      </div>

      <section className="mt-8">
        <h2 className="s-panel-title">Bibliography</h2>
        {sources.length ? (
          <ul className="flex flex-col gap-1 text-[14px] text-body">
            {sources.map((s) => <li key={s}>{s}</li>)}
          </ul>
        ) : (
          <p className="text-[14px] text-slate">
            Built from the sources of these notes and of the notes linked to them. None yet.
          </p>
        )}
      </section>

      <form
        action={deleteDraft.bind(null, draft.id)}
        onSubmit={(e) => {
          if (!confirm("Delete this draft? Your notes stay; only this ordering is removed.")) e.preventDefault();
        }}
        className="mt-12 border-t border-[var(--ui-border)] pt-4"
      >
        <button type="submit" className="s-btn s-btn-danger">Delete draft</button>
      </form>
    </main>
  );
}
