import Link from "next/link";
import { getSiteIdentity } from "@/lib/site-identity";
import { getSetting } from "@/lib/settings";
import { OrnamentRule, type Ornament } from "./fleuron-rule";
import { NAV } from "./nav";
import { getCategories } from "@/lib/categories";
import { getViewer } from "@/lib/viewer";

/** The menu: Posts, Notes (following its category name, hidden if Notes is off), About, and Subscribe for readers without access. */
export async function SiteNav({ className = "" }: { className?: string }) {
  const [cats, viewer] = await Promise.all([getCategories(), getViewer()]);
  const nav = NAV.filter((n) => n.href !== "/notes" || cats.commonplace.enabled).map((n) =>
    n.href === "/notes" ? { ...n, short: cats.commonplace.plural } : n,
  );
  return (
    <nav aria-label="Main" className={`flex flex-wrap justify-center uppercase text-slate ${className}`}>
      {nav.map((n) => (
        <Link key={n.href} href={n.href} className="inline-flex min-h-11 items-center text-slate hover:text-navy">
          {n.short}
        </Link>
      ))}
      {!viewer.hasAccess && (
        <Link href="/subscribe" className="inline-flex min-h-11 items-center text-accent hover:text-navy">
          Subscribe
        </Link>
      )}
    </nav>
  );
}

/** Homepage masthead: name, italic tagline, the navy double rule, and the menu (Dec 10 refresh). */
export async function Masthead() {
  const site = await getSiteIdentity();
  const ornament = await getSetting<Ornament>("masthead_ornament", "none");
  return (
    <header>
      <div className="mx-auto max-w-site px-6 pt-12 text-center">
        <h1 className="m-0 font-display text-[52px] leading-none font-normal tracking-[0.005em] sm:text-[72px] lg:text-[88px]">
          <Link href="/" className="hover:text-navy">
            {site.title}
          </Link>
        </h1>
        {site.tagline && <p className="mx-auto mt-3.5 text-[17px] text-subtle italic sm:text-[19px]">{site.tagline}</p>}
        <OrnamentRule ornament={ornament} className="mt-8" />
        <SiteNav className="mt-2 gap-x-6 text-[13px] tracking-[0.2em] sm:gap-x-12 sm:text-[14px] sm:tracking-[0.22em]" />
      </div>
    </header>
  );
}
