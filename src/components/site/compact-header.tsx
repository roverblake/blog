import Link from "next/link";
import { getSiteIdentity } from "@/lib/site-identity";
import { DoubleRule } from "./fleuron-rule";
import { SiteNav } from "./masthead";

/** Inner-page header: the name, centred, over a short navy double rule and the menu (Dec 10 refresh). */
export async function CompactHeader() {
  const site = await getSiteIdentity();
  return (
    <header>
      <div className="mx-auto max-w-site px-6 pt-8 text-center sm:pt-10">
        <Link href="/" className="font-display text-[28px] leading-none text-ink hover:text-navy sm:text-[32px]">
          {site.title}
        </Link>
        <DoubleRule width="max-w-[300px]" className="mt-3.5" />
        <SiteNav className="mt-1 gap-x-6 text-[13px] tracking-[0.2em] sm:gap-x-10 sm:tracking-[0.22em]" />
      </div>
    </header>
  );
}
