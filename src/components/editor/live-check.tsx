"use client";

import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEffect, useRef, useState } from "react";
import { addDictionaryWord } from "@/app/studio/actions";
import { clearLintCache, findIssues, getLinter, ignoredIssues, type Issue } from "./grammar-panel";

/**
 * Spelling and grammar underlines as you write. Harper (rule-based, runs in
 * the browser, nothing sent anywhere) checks the post a moment after typing
 * stops. Spelling is underlined in red, grammar and style in navy. Clicking
 * an underlined word opens a small menu to fix it on the spot.
 */

const liveCheckKey = new PluginKey<DecorationSet>("liveCheck");

export const LiveCheck = Extension.create({
  name: "liveCheck",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: liveCheckKey,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const issues = tr.getMeta(liveCheckKey) as Issue[] | undefined;
            if (issues) {
              return DecorationSet.create(
                tr.doc,
                issues
                  .filter((i) => i.to > i.from)
                  .map((i) =>
                    Decoration.inline(
                      i.from,
                      i.to,
                      { class: i.kind === "Spelling" ? "grammar-mark" : "grammar-mark grammar-mark-style" },
                      { issue: i, inclusiveStart: false, inclusiveEnd: false },
                    ),
                  ),
              );
            }
            return tr.docChanged ? set.map(tr.mapping, tr.doc) : set;
          },
        },
        props: {
          decorations: (state) => liveCheckKey.getState(state),
        },
      }),
    ];
  },
});

type Open = { issue: Issue; from: number; to: number; left: number; top: number };

export function LiveCheckMenu({ editor, dictionary }: { editor: Editor; dictionary: string[] }) {
  const [open, setOpen] = useState<Open | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const runRef = useRef<() => void>(() => {});

  // Check after typing pauses, and once when the editor opens.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const run = async () => {
      try {
        const linter = await getLinter(dictionary);
        if (cancelled || editor.isDestroyed) return;
        const doc = editor.state.doc;
        const issues = await findIssues(editor, linter, ignoredIssues);
        if (cancelled || editor.isDestroyed || editor.state.doc !== doc) return; // text changed meanwhile
        editor.view.dispatch(editor.state.tr.setMeta(liveCheckKey, issues).setMeta("addToHistory", false));
      } catch (e) {
        console.error(e);
      }
    };
    runRef.current = run;
    const onUpdate = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (!transaction.docChanged) return;
      setOpen(null);
      clearTimeout(timer);
      timer = setTimeout(run, 800);
    };
    timer = setTimeout(run, 300);
    editor.on("update", onUpdate);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      editor.off("update", onUpdate);
    };
  }, [editor, dictionary]);

  // Click an underlined word to open the menu.
  useEffect(() => {
    const dom = editor.view.dom as HTMLElement;
    const onClick = (e: MouseEvent) => {
      if (e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!(e.target as HTMLElement).closest?.(".grammar-mark")) return;
      const at = editor.view.posAtCoords({ left: e.clientX, top: e.clientY });
      const set = liveCheckKey.getState(editor.state);
      if (!at || !set) return;
      const deco = set.find(at.pos, at.pos)[0] ?? set.find(Math.max(0, at.pos - 1), at.pos + 1)[0];
      if (!deco) return;
      const end = editor.view.coordsAtPos(deco.to);
      const start = editor.view.coordsAtPos(deco.from);
      setOpen({
        issue: deco.spec.issue as Issue,
        from: deco.from,
        to: deco.to,
        left: Math.min(start.left, window.innerWidth - 340),
        top: Math.max(start.bottom, end.bottom) + 6,
      });
    };
    dom.addEventListener("click", onClick);
    return () => dom.removeEventListener("click", onClick);
  }, [editor]);

  // Close on Escape, outside click or scroll.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (menuRef.current?.contains(t) || t.closest?.(".grammar-mark")) return;
      setOpen(null);
    };
    const onScroll = () => setOpen(null);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  if (!open) return null;
  const { issue } = open;
  const typed = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = String(new FormData(e.currentTarget).get("fix") ?? "");
    if (v.trim() && v !== issue.problem) fix({ text: v, remove: false });
  };

  const fix = (s: { text: string; remove: boolean }) => {
    const { to } = open;
    let { from } = open;
    // A suggestion that removes a word should also take the extra space with it.
    if (s.remove && editor.state.doc.textBetween(Math.max(0, from - 1), from) === " ") from -= 1;
    editor.chain().focus().insertContentAt({ from, to }, s.remove ? "" : s.text).run();
    setOpen(null);
  };
  const ignore = () => {
    ignoredIssues.add(issue.key);
    setOpen(null);
    runRef.current();
  };
  const addWord = async () => {
    const word = issue.problem.trim();
    setOpen(null);
    await addDictionaryWord(word);
    const linter = await getLinter(dictionary);
    await linter.importWords([word]);
    clearLintCache();
    runRef.current();
  };

  return (
    <div
      ref={menuRef}
      role="dialog"
      aria-label={issue.kind === "Spelling" ? "Spelling suggestion" : "Grammar suggestion"}
      className="check-menu"
      style={{ left: open.left, top: open.top }}
    >
      <p className="check-menu-msg">{issue.message}</p>
      {issue.suggestions.length > 0 && (
        <div className="check-menu-fixes">
          {issue.suggestions.map((s, i) => (
            <button key={i} type="button" className="check-menu-fix" onClick={() => fix(s)}>
              {s.remove ? "Remove it" : s.text || "(remove)"}
            </button>
          ))}
        </div>
      )}
      <form className="check-menu-own" onSubmit={typed}>
        <input name="fix" key={issue.key} defaultValue={issue.problem} aria-label="Change to" autoComplete="off" spellCheck={false} />
        <button type="submit">Change</button>
      </form>
      <div className="check-menu-actions">
        <button type="button" onClick={ignore}>Ignore</button>
        {issue.kind === "Spelling" && (
          <button type="button" onClick={addWord}>Add to dictionary</button>
        )}
      </div>
    </div>
  );
}
