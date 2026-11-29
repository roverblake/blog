"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";

function Save() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="s-btn" disabled={pending}>
      {pending ? "Saving…" : "Save note"}
    </button>
  );
}

/** Quick capture: type, press ⌘↵ (or Save), and the box clears for the next thought. */
export function CaptureBox({ action }: { action: (form: FormData) => Promise<void> }) {
  const form = useRef<HTMLFormElement>(null);
  return (
    <form
      ref={form}
      action={async (fd) => {
        await action(fd);
        form.current?.reset();
      }}
      className="s-panel p-3"
    >
      <label htmlFor="capture" className="sr-only">
        Quick note
      </label>
      <textarea
        id="capture"
        name="text"
        rows={3}
        className="writing w-full resize-y border-0 bg-transparent px-1 text-[18px] leading-[1.5] text-ink outline-none placeholder:text-slate placeholder:italic"
        placeholder="Jot a thought… link other notes with [[Title]]"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            form.current?.requestSubmit();
          }
        }}
      />
      <div className="flex items-center justify-between gap-3 border-t border-[var(--ui-border)] pt-2">
        <label className="flex items-center gap-2 text-[14px] text-slate">
          Save as
          <select name="kind" defaultValue="fleeting" className="s-select min-h-8 w-auto text-[14px]">
            <option value="fleeting">Fleeting</option>
            <option value="literature">Literature</option>
            <option value="permanent">Permanent</option>
          </select>
        </label>
        <div className="flex items-center gap-3">
          <span className="hidden text-[13px] text-slate sm:inline">⌘↵ to save</span>
          <Save />
        </div>
      </div>
    </form>
  );
}
