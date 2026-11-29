import Link from "next/link";
import { getSiteIdentity } from "@/lib/site-identity";
import { getSetting } from "@/lib/settings";
import { OrnamentRule, type Ornament } from "./fleuron-rule";
import { NAV } from "./nav";
import { getCategories } from "@/lib/categories";

/** Homepage masthead: name, italic tagline, and a short tapered rule (Nov 25 amendment). */
export async function Masthead() {
  const site = await getSiteIdentity();
  const ornament = await getSetting<Ornament>("masthead_ornament", "none");
  const cats = await getCategories();
  // The Notes link follows its category's name, and disappears if Notes is switched off.
  const nav = NAV.filter((n) => n.href !== "/notes" || cats.commonplace.enabled).map((n) =>
    n.href === "/notes" ? { ...n, short: cats.commonplace.plural } : n,
  );
  return (
    <header>
      <div className="mx-auto max-w-site px-6 pt-12 text-center">
        <h1 className="m-0 font-display text-[52px] leading-none font-normal tracking-[0.01em] sm:text-[72px] lg:text-[88px]">
          <Link href="/" className="hover:text-navy">
            {site.title}
          </Link>
        </h1>
        {site.tagline && <p className="mx-auto mt-3.5 text-[17px] text-subtle italic sm:text-[19px]">{site.tagline}</p>}
        <OrnamentRule ornament={ornament} className="mt-7" />
        <nav aria-label="Main" className="mt-2 flex flex-wrap justify-center gap-x-10 text-[13px] uppercase tracking-[0.2em] text-slate">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="inline-flex min-h-11 items-center text-slate hover:text-navy">
              {n.short}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
