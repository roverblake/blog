"use client";

import type { JSONContent } from "@tiptap/core";
import { Extension } from "@tiptap/core";
import { Placeholder } from "@tiptap/extensions";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { addNoteToDraft, deleteNote, newNote, publishNote, saveNote, setArchived, setHub, writeFollowUp } from "../actions";
import { EmDash } from "@/components/editor/extensions";
import { KIND_HINT, KIND_LABEL, NOTE_KINDS, type NoteKind } from "@/lib/notebook-kinds";

type Initial = { id: string; title: string; kind: NoteKind; sourceId: string | null; content: JSONContent; archived: boolean; isHub: boolean };
type Ref = { id: string; title: string };

const WIKI = /\[\[([^\[\]\n]{1,200})\]\]/g;

function wikiDecorations(doc: PMNode) {
  const decos: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    for (const m of node.text.matchAll(WIKI)) {
      const from = pos + (m.index ?? 0);
      decos.push(Decoration.inline(from, from + m[0].length, { class: "wiki-link", "data-title": m[1].trim(), title: "Click to open" }));
    }
  });
  return DecorationSet.create(doc, decos);
}

/** Shows [[Title]] as a link inside the editor; a click opens that note (Shift-click to place the cursor instead). */
function WikiLinks(open: (title: string) => boolean) {
  return Extension.create({
    name: "wikiLinks",
    addProseMirrorPlugins() {
      return [
        new Plugin({
          key: new PluginKey("wikiLinks"),
          state: {
            init: (_, { doc }) => wikiDecorations(doc),
            apply: (tr, old) => (tr.docChanged ? wikiDecorations(tr.doc) : old),
          },
          props: {
            decorations(state) {
              return this.getState(state);
            },
            handleClick(_view, _pos, event) {
              const el = (event.target as HTMLElement).closest?.(".wiki-link") as HTMLElement | null;
              if (el && !event.shiftKey && !event.altKey && event.button === 0) {
                // Let the [[ suggestions finish if the link is still being typed.
                if (open(el.dataset.title ?? "")) return true;
              }
              return false;
            },
          },
        }),
      ];
    },
  });
}

type Suggest = { query: string; items: string[]; index: number; top: number; left: number } | null;

export function NoteEditor({
  initial,
  sources,
  titles,
  links: initialLinks,
  missing: initialMissing,
  backlinks,
  publicVersions,
  drafts,
  inDrafts,
}: {
  initial: Initial;
  sources: { id: string; label: string }[];
  titles: string[];
  links: Ref[];
  missing: string[];
  backlinks: { id: string; label: string; kind: NoteKind; snippet: string }[];
  publicVersions: { id: string; title: string; status: string }[];
  drafts: Ref[];
  inDrafts: Ref[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [kind, setKind] = useState<NoteKind>(initial.kind);
  const [sourceId, setSourceId] = useState<string | null>(initial.sourceId);
  const [dirty, setDirty] = useState(0);
  const [state, setState] = useState<"saved" | "saving" | "dirty" | "error">("saved");
  const [error, setError] = useState<string | null>(null);
  const [links, setLinks] = useState(initialLinks);
  const [missing, setMissing] = useState(initialMissing);
  const [suggest, setSuggest] = useState<Suggest>(null);
  const suggestRef = useRef<Suggest>(null);
  suggestRef.current = suggest;
  const linksRef = useRef(links);
  linksRef.current = links;
  const titlesRef = useRef(titles);
  titlesRef.current = titles;

  const openTitle = (t: string) => {
    const hit = linksRef.current.find((l) => l.title.toLowerCase() === t.toLowerCase());
    if (!hit) return false;
    router.push(`/studio/notebook/${hit.id}`);
    return true;
  };
  const openRef = useRef(openTitle);
  openRef.current = openTitle;

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2] }, codeBlock: false, code: false, link: { openOnClick: false } }),
      Placeholder.configure({ placeholder: "Write the note… type [[ to link another note" }),
      WikiLinks((t) => openRef.current(t)),
      EmDash,
    ],
    content: initial.content,
    editorProps: {
      attributes: { class: "article-body note-body", "aria-label": "Note", spellcheck: "true" },
      handleKeyDown(_view, event) {
        const s = suggestRef.current;
        if (!s || !s.items.length) return false;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          const d = event.key === "ArrowDown" ? 1 : -1;
          setSuggest({ ...s, index: (s.index + d + s.items.length) % s.items.length });
          return true;
        }
        if (event.key === "Enter" || event.key === "Tab") {
          pick(s.items[s.index]);
          return true;
        }
        if (event.key === "Escape") {
          setSuggest(null);
          return true;
        }
        return false;
      },
    },
    onUpdate: () => {
      setDirty((n) => n + 1);
      checkSuggest();
    },
    onSelectionUpdate: () => checkSuggest(),
  });
  const editorRef = useRef(editor);
  editorRef.current = editor;

  function checkSuggest() {
    const ed = editorRef.current;
    if (!ed) return;
    const { $from, empty } = ed.state.selection;
    if (!empty) return setSuggest(null);
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, "￼");
    const m = before.match(/\[\[([^\[\]\n]{0,80})$/);
    if (!m) return setSuggest(null);
    // Cursor inside a link that's already finished: no suggestions.
    const rest = $from.parent.textBetween($from.parentOffset, $from.parent.content.size, undefined, "￼");
    if (/^[^\[\]\n]*\]\]/.test(rest)) return setSuggest(null);
    const q = m[1].toLowerCase();
    const items = titlesRef.current
      .filter((t) => t.toLowerCase().includes(q))
      .sort((a, b) => Number(!a.toLowerCase().startsWith(q)) - Number(!b.toLowerCase().startsWith(q)))
      .slice(0, 7);
    const c = ed.view.coordsAtPos($from.pos);
    setSuggest({ query: m[1], items, index: 0, top: c.bottom + 6, left: c.left });
  }

  function pick(t: string) {
    const ed = editorRef.current;
    const s = suggestRef.current;
    if (!ed || !s) return;
    const { $from } = ed.state.selection;
    const to = $from.pos;
    // Replace any rest of the title and closing ]] already typed after the cursor.
    const rest = $from.parent.textBetween($from.parentOffset, $from.parent.content.size, undefined, "￼");
    const tail = rest.match(/^[^\[\]\n]*\]\]/)?.[0].length ?? 0;
    ed.chain().focus().insertContentAt({ from: to - s.query.length, to: to + tail }, `${t}]]`).run();
    setSuggest(null);
  }

  // Autosave a moment after typing stops.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setState("dirty");
    const t = setTimeout(async () => {
      if (!editorRef.current) return;
      setState("saving");
      try {
        const res = await saveNote(initial.id, {
          title,
          kind,
          sourceId,
          content: JSON.parse(JSON.stringify(editorRef.current.getJSON())),
        });
        if ("error" in res && res.error) {
          setError(res.error);
          setState("error");
          return;
        }
        if ("links" in res && res.links && res.missing) {
          setLinks(res.links);
          setMissing(res.missing);
        }
        setError(null);
        setState("saved");
      } catch {
        setError("Couldn't save. Check your connection; it will try again when you type.");
        setState("error");
      }
    }, 900);
    return () => clearTimeout(t);
  }, [dirty, title, kind, sourceId, initial.id]);

  // Leaving the note (a link, the back arrow) before autosave fires: save on the way out.
  const latest = useRef({ title, kind, sourceId, state });
  latest.current = { title, kind, sourceId, state };
  useEffect(() => {
    const ed = editorRef;
    return () => {
      const l = latest.current;
      if (l.state !== "dirty" || !ed.current) return;
      void saveNote(initial.id, { title: l.title, kind: l.kind, sourceId: l.sourceId, content: JSON.parse(JSON.stringify(ed.current.getJSON())) });
    };
  }, [initial.id]);

  const statusText = state === "saving" ? "Saving…" : state === "dirty" ? "Unsaved changes" : state === "error" ? "Not saved" : "Saved";

  return (
    <main className="mx-auto max-w-[760px] px-6 py-6">
      <div className="mb-8 flex flex-wrap items-center gap-3 text-[14px]">
        <Link href="/studio/notebook" className="text-slate hover:text-ink">
          ← Notebook
        </Link>
        <span role="status" className={state === "error" ? "text-[#a03328]" : "text-slate"}>
          {statusText}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <form action={publishNote.bind(null, initial.id)}>
            <button
              type="submit"
              className="s-btn"
              title="Copies this note into a draft for the public Notes page. This private note stays as it is."
            >
              Make a public note
            </button>
          </form>
          <form action={setArchived.bind(null, initial.id, !initial.archived)}>
            <button type="submit" className="s-btn">
              {initial.archived ? "Unarchive" : "Archive"}
            </button>
          </form>
          <form
            action={deleteNote.bind(null, initial.id)}
            onSubmit={(e) => {
              if (!confirm("Delete this note for good? Links to it will stop working.")) e.preventDefault();
            }}
          >
            <button type="submit" className="s-btn s-btn-danger">
              Delete
            </button>
          </form>
        </div>
      </div>

      {initial.archived && <p className="mb-4 text-[14px] text-slate italic">This note is archived.</p>}

      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="kind" className="s-label">
            Kind
          </label>
          <select id="kind" value={kind} onChange={(e) => setKind(e.target.value as NoteKind)} className="s-select w-auto">
            {NOTE_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-[240px] flex-1">
          <label htmlFor="source" className="s-label">
            Source {kind === "literature" ? "" : <span className="font-normal text-slate">(optional)</span>}
          </label>
          <div className="flex gap-2">
            <select id="source" value={sourceId ?? ""} onChange={(e) => setSourceId(e.target.value || null)} className="s-select">
              <option value="">None</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            {sourceId ? (
              <Link href={`/studio/notebook/sources/${sourceId}`} className="s-btn">
                Open
              </Link>
            ) : (
              <Link href="/studio/notebook/sources#add" className="s-btn">
                Add source
              </Link>
            )}
          </div>
        </div>
      </div>
      <p className="-mt-3 mb-6 text-[13px] text-slate">{KIND_HINT[kind]}</p>

      <label htmlFor="note-title" className="sr-only">
        Title
      </label>
      <textarea
        id="note-title"
        rows={1}
        value={title}
        onChange={(e) => setTitle(e.target.value.replace(/\n/g, ""))}
        placeholder={kind === "fleeting" ? "Title (optional)" : "Title"}
        className="writing mb-2 w-full resize-none border-0 bg-transparent pb-[0.1em] font-display text-[34px] leading-[1.2] text-ink outline-none placeholder:text-[#b0b0b0]"
        style={{ fieldSizing: "content" } as React.CSSProperties}
      />
      {error && (
        <p role="alert" className="mb-3 text-[14px] text-[#a03328]">
          {error}
        </p>
      )}

      <EditorContent editor={editor} />

      {suggest && (
        <div
          role="listbox"
          aria-label="Link to a note"
          className="note-suggest fixed z-50 w-[300px] rounded-lg border border-[var(--ui-border)] bg-white p-1 shadow-lg"
          style={{ top: suggest.top, left: suggest.left }}
        >
          {suggest.items.length ? (
            suggest.items.map((t, i) => (
              <button
                key={t}
                type="button"
                role="option"
                aria-selected={i === suggest.index}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(t);
                }}
                className={`block w-full truncate rounded-md px-3 py-1.5 text-left text-[14px] ${i === suggest.index ? "bg-[var(--ui-hover)] text-ink" : "text-body"}`}
              >
                {t}
              </button>
            ))
          ) : (
            <p className="px-3 py-1.5 text-[13px] text-slate">
              {suggest.query ? "No note with that title yet. Finish with ]] and you can create it below." : "Start typing a note's title"}
            </p>
          )}
        </div>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-3">
        <form action={writeFollowUp.bind(null, initial.id)}>
          <button
            type="submit"
            className="s-btn"
            disabled={!title.trim() || state !== "saved"}
            title={title.trim() ? "Start a new note that continues this thought, linked back here" : "Give this note a title first"}
          >
            Write a follow-up
          </button>
        </form>
        <label className="flex items-center gap-2 text-[14px] text-body">
          <input
            type="checkbox"
            defaultChecked={initial.isHub}
            onChange={(e) => void setHub(initial.id, e.target.checked)}
            className="h-4 w-4 accent-[var(--color-navy)]"
          />
          Hub <span className="text-slate">(gathers links on one topic; shown at the top of the Notebook)</span>
        </label>
      </div>

      <section className="mt-8 border-t border-[var(--ui-border)] pt-6 text-[14px]">
        {(links.length > 0 || missing.length > 0) && (
          <div className="mb-6">
            <h2 className="s-panel-title">Links to</h2>
            <ul className="flex flex-wrap gap-2">
              {links.map((l) => (
                <li key={l.id}>
                  <Link href={`/studio/notebook/${l.id}`} className="s-chip">
                    {l.title}
                  </Link>
                </li>
              ))}
              {missing.map((t) => (
                <li key={t}>
                  <form action={newNote} className="inline">
                    <input type="hidden" name="title" value={t} />
                    <button type="submit" className="s-chip s-chip-missing" title="No note has this title yet">
                      {t} · Create
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}

        <h2 className="s-panel-title">Linked from</h2>
        {backlinks.length === 0 ? (
          <p className="text-slate">
            {title ? <>No notes link here yet. Write <span className="font-mono text-[13px]">[[{title}]]</span> in another note.</> : "Give this note a title so other notes can link to it."}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {backlinks.map((b) => (
              <li key={b.id}>
                <Link href={`/studio/notebook/${b.id}`} className="block rounded-lg px-3 py-2 hover:bg-[var(--ui-hover)]">
                  <span className="font-medium text-ink">{b.label}</span>
                  {b.snippet && b.snippet !== b.label && <span className="mt-0.5 block text-slate">{b.snippet}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6">
          <h2 className="s-panel-title">Drafts</h2>
          {inDrafts.length > 0 && (
            <p className="mb-2">
              In{" "}
              {inDrafts.map((d, i) => (
                <span key={d.id}>
                  {i > 0 && ", "}
                  <Link href={`/studio/notebook/drafts/${d.id}`} className="text-ink underline">
                    {d.title}
                  </Link>
                </span>
              ))}
            </p>
          )}
          <form action={addNoteToDraft.bind(null, initial.id)} className="flex max-w-[460px] gap-2">
            <label htmlFor="to-draft" className="sr-only">
              Add to a draft
            </label>
            <select id="to-draft" name="draft" defaultValue={drafts[0]?.id ?? "new"} className="s-select">
              {drafts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
              <option value="new">New draft…</option>
            </select>
            <button type="submit" className="s-btn whitespace-nowrap">
              Add to a draft
            </button>
          </form>
          <p className="mt-1 text-[13px] text-slate">Gather notes in order, then start an essay post or a paper.</p>
        </div>

        {publicVersions.length > 0 && (
          <div className="mt-6">
            <h2 className="s-panel-title">Used in posts</h2>
            <ul className="flex flex-col gap-1">
              {publicVersions.map((p) => (
                <li key={p.id}>
                  <Link href={`/studio/posts/${p.id}`} className="text-ink hover:underline">
                    {p.title || "Untitled"}
                  </Link>{" "}
                  <span className={`s-badge s-badge-${p.status}`}>{p.status}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </main>
  );
}
