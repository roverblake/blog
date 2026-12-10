import { getListOptions, getNewsletterCopy } from "@/lib/newsletter-copy";
import { SubscribeForm } from "./subscribe-form";

/**
 * Newsletter box: a quiet, centred signup under the navy double rule, on the page itself
 * (Dec 10 refresh). Wording and choices are edited in Studio → Settings (Nov 25 amendment).
 */
export async function NewsletterBox() {
  const [copy, options] = await Promise.all([getNewsletterCopy(), getListOptions()]);
  const lists = options.filter((o) => o.show);
  if (!lists.length) return null;
  return (
    <section
      id="subscribe"
      aria-labelledby="newsletter-heading"
      className="mx-auto box-border flex w-full max-w-reading scroll-mt-6 flex-col items-center gap-3 border-t-[3px] border-double border-navy pt-10 text-center"
    >
      <div className="kicker">{copy.label}</div>
      <h2 id="newsletter-heading" className="m-0 font-display text-[26px] leading-[1.2] font-normal sm:text-[28px]">
        {copy.heading}
      </h2>
      {copy.body && <p className="m-0 max-w-[520px] text-[18px] leading-normal text-subtle italic">{copy.body}</p>}
      <SubscribeForm compact lists={lists} buttonLabel={copy.button} className="mt-2 w-full max-w-[480px]" />
    </section>
  );
}
