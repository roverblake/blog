import { sourceAuthors } from "@/lib/notebook";

type S = { title: string; authors: { first?: string; last?: string; name?: string }[]; year: string | null; itemType: string | null; url: string | null; citation: string | null };

/** Fields for adding or editing a book or article. */
export function SourceFields({ s }: { s?: S }) {
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
      <div>
        <label className="s-label" htmlFor="src-title">Title</label>
        <input id="src-title" name="title" required defaultValue={s?.title} className="s-input" placeholder="Confessions" />
      </div>
      <div>
        <label className="s-label" htmlFor="src-type">Kind</label>
        <select id="src-type" name="itemType" defaultValue={s?.itemType ?? "book"} className="s-select">
          <option value="book">Book</option>
          <option value="article">Article</option>
          <option value="other">Other</option>
        </select>
      </div>
      <div>
        <label className="s-label" htmlFor="src-authors">Author(s) <span className="font-normal text-slate">separate with ;</span></label>
        <input id="src-authors" name="authors" defaultValue={s ? sourceAuthors(s).replace(/, /g, "; ") : ""} className="s-input" placeholder="Augustine; Henry Chadwick (tr.)" />
      </div>
      <div>
        <label className="s-label" htmlFor="src-year">Year</label>
        <input id="src-year" name="year" defaultValue={s?.year ?? ""} className="s-input" placeholder="397" />
      </div>
      <div className="sm:col-span-2">
        <label className="s-label" htmlFor="src-url">Web address <span className="font-normal text-slate">(optional)</span></label>
        <input id="src-url" name="url" type="url" defaultValue={s?.url ?? ""} className="s-input" placeholder="https://" />
      </div>
      <div className="sm:col-span-2">
        <label className="s-label" htmlFor="src-cite">Edition or full citation <span className="font-normal text-slate">(optional)</span></label>
        <input id="src-cite" name="citation" defaultValue={s?.citation ?? ""} className="s-input" placeholder="Oxford World's Classics, 2008" />
      </div>
    </div>
  );
}
