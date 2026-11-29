import "server-only";
import { cache } from "react";
import { getSetting } from "@/lib/settings";
import { TYPE_LABEL, TYPE_PLURAL, TYPE_PATH } from "@/lib/urls";
import type { posts } from "@/db/schema";

export type PostType = (typeof posts.$inferSelect)["type"];
export type Category = { type: PostType; singular: string; plural: string; enabled: boolean; path: string };
export type Categories = Record<PostType, Category>;

/** Order shown in Settings and menus. */
export const CATEGORY_ORDER: PostType[] = ["essay", "parish_letter", "commonplace", "sermon"];

type Saved = Partial<Record<PostType, { singular?: string; plural?: string; enabled?: boolean }>>;

/**
 * Category names and on/off switches, from Settings → Categories.
 * The web addresses (/essays, /letters, /notes, /sermons) stay fixed so links never break.
 */
export const getCategories = cache(async (): Promise<Categories> => {
  const saved = await getSetting<Saved>("categories", {});
  const out = {} as Categories;
  for (const t of CATEGORY_ORDER) {
    const s = saved[t] ?? {};
    out[t] = {
      type: t,
      singular: s.singular?.trim() || TYPE_LABEL[t],
      plural: s.plural?.trim() || TYPE_PLURAL[t],
      // Sermons are reserved until switched on.
      enabled: s.enabled ?? t !== "sermon",
      path: TYPE_PATH[t],
    };
  }
  return out;
});

export async function enabledTypes(): Promise<PostType[]> {
  const c = await getCategories();
  return CATEGORY_ORDER.filter((t) => c[t].enabled);
}

export async function labelOf(t: PostType): Promise<string> {
  return (await getCategories())[t].singular;
}
