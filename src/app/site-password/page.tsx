import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { siteLockPassword } from "@/lib/site-lock";

export const metadata: Metadata = { title: "Private", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SitePasswordPage({ searchParams }: { searchParams: Promise<{ next?: string; wrong?: string }> }) {
  const { next = "/", wrong } = await searchParams;
  if (!siteLockPassword()) redirect("/");
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-[380px] flex-col justify-center px-6">
      <h1 className="m-0 mb-2 text-center font-serif text-[32px] font-normal">This site is private for now</h1>
      <p className="m-0 mb-6 text-center text-slate">Enter the password to continue.</p>
      <form method="post" action="/site-password/unlock" className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <input
          type="password"
          name="password"
          aria-label="Password"
          autoFocus
          required
          autoComplete="current-password"
          className="border border-ink bg-white px-3 py-2 text-[17px]"
        />
        {wrong && <p className="m-0 text-[15px] text-[#8a2a22]">That password isn&apos;t right.</p>}
        <button type="submit" className="bg-ink px-4 py-2 text-white hover:bg-navy">
          Enter
        </button>
      </form>
    </main>
  );
}
