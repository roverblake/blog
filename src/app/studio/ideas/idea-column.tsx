"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { deleteIdea, gatherNotes, reorderIdeas, startWriting, updateIdea } from "./actions";

type Idea = { id: string; title: string; description: string | null; outlineId: string | null; notes: number };

export function IdeaColumn({ ideas: initial, types }: { ideas: Idea[]; types: { value: string; label: string }[] }) {
  const [ideas, setIdeas] = useState(initial);
  useEffect(() => setIdeas(initial), [initial]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [, start] = useTransition();

  if (!ideas.length) return <p className="s-empty">No ideas yet. Add one above.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {ideas.map((it, idx) => (
        <li
          key={it.id}
          draggable={editing !== it.id}
          onDragStart={() => setDragId(it.id)}
          onDragEnd={() => setDragId(null)}
          onDragOver={(e) => {
            e.preventDefault();
            if (!dragId || dragId === it.id) return;
            const from = ideas.findIndex((x) => x.id === dragId);
            const next = [...ideas];
            const [m] = next.splice(from, 1);
            next.splice(idx, 0, m);
            setIdeas(next);
          }}
          onDrop={(e) => {
            e.preventDefault();
            start(() => reorderIdeas(ideas.map((x) => x.id)));
          }}
          className={`s-card cursor-grab ${dragId === it.id ? "opacity-40" : ""}`}
        >
          {editing === it.id ? (
            <form
              action={async (fd) => {
                await updateIdea(it.id, fd);
                setEditing(null);
              }}
              className="flex flex-col gap-2"
            >
              <input name="title" defaultValue={it.title} required className="s-input" aria-label="Idea" autoFocus />
              <textarea name="description" defaultValue={it.description ?? ""} className="s-textarea min-h-[60px] text-[14px]" aria-label="About it" />
              <div className="flex gap-2">
                <button type="submit" className="s-btn s-btn-primary min-h-8">Save</button>
                <button type="button" className="s-btn min-h-8" onClick={() => setEditing(null)}>Cancel</button>
                <button
                  type="button"
                  className="s-btn s-btn-danger ml-auto min-h-8"
                  onClick={() => {
                    if (!confirm("Delete this idea?")) return;
                    setIdeas(ideas.filter((x) => x.id !== it.id));
                    start(() => deleteIdea(it.id));
                  }}
                >
                  Delete
                </button>
              </div>
            </form>
          ) : (
            <>
              <button type="button" onClick={() => setEditing(it.id)} className="block w-full cursor-text text-left" title="Click to edit">
                <span className="block font-semibold text-ink">{it.title}</span>
                {it.description && <span className="writing mt-1 block text-[15px] leading-[1.4] text-body">{it.description}</span>}
              </button>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <form action={startWriting.bind(null, it.id)} className="flex items-center gap-1">
                  <label className="sr-only" htmlFor={`type-${it.id}`}>Kind of post</label>
                  <select id={`type-${it.id}`} name="type" defaultValue={types[0]?.value ?? "essay"} className="s-select min-h-8 w-auto py-0 text-[13px]">
                    {types.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </select>
                  <button type="submit" className="s-btn s-btn-primary min-h-8" title={it.notes ? "Starts the post with your gathered notes, in order" : "Starts a new post with this title"}>
                    Start writing
                  </button>
                </form>
                {it.outlineId ? (
                  <Link href={`/studio/notebook/drafts/${it.outlineId}`} className="text-[13px] text-slate underline hover:text-ink">
                    {it.notes} {it.notes === 1 ? "note" : "notes"} gathered
                  </Link>
                ) : (
                  <form action={gatherNotes.bind(null, it.id)}>
                    <button type="submit" className="text-[13px] text-slate underline hover:text-ink" title="Open a Draft board for this idea, to collect notes in order">
                      Gather notes
                    </button>
                  </form>
                )}
              </div>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
