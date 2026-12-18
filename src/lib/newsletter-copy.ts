import "server-only";
import { getSetting } from "@/lib/settings";

export type NewsletterCopy = { label: string; heading: string; body: string; button: string };

export const DEFAULT_COPY: NewsletterCopy = {
  label: "Newsletter",
  heading: "Read along, free",
  body: "New writing by email, and the full archive to read. Free.",
  button: "Subscribe",
};

// Earlier wording that talked about choosing between two newsletters. If it is
// still saved, show the current default instead (Dec 18: one newsletter).
const RETIRED: Partial<Record<keyof NewsletterCopy, string>> = {
  label: "Newsletters",
  body: "Choose what arrives in your inbox. Subscribers can read every essay and the full archive.",
};

/** Wording for the newsletter box, as edited in Studio → Settings. */
export async function getNewsletterCopy(): Promise<NewsletterCopy> {
  const saved = await getSetting<Partial<NewsletterCopy>>("newsletterCopy", {});
  // An empty label, heading or button falls back to the default; an empty
  // description is allowed (it hides the description).
  const pick = (k: keyof NewsletterCopy) => {
    const v = saved[k];
    if (typeof v !== "string" || v.trim() === RETIRED[k]) return DEFAULT_COPY[k];
    return v.trim() || k === "body" ? v.trim() : DEFAULT_COPY[k];
  };
  return { label: pick("label"), heading: pick("heading"), body: pick("body"), button: pick("button") };
}
