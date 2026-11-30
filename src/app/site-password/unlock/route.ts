import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { siteUrl } from "@/lib/env";
import { SITE_LOCK_COOKIE, siteLockPassword, siteLockToken } from "@/lib/site-lock";

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(req: Request) {
  const form = await req.formData();
  const typed = String(form.get("password") ?? "");
  let next = String(form.get("next") ?? "/");
  if (!next.startsWith("/") || next.startsWith("//")) next = "/";
  const password = siteLockPassword();
  const site = new URL(siteUrl());
  if (!password) return NextResponse.redirect(new URL(next, site), 303);
  if (!same(typed.trim(), password)) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.redirect(new URL(`/site-password?wrong=1&next=${encodeURIComponent(next)}`, site), 303);
  }
  const res = NextResponse.redirect(new URL(next, site), 303);
  res.cookies.set(SITE_LOCK_COOKIE, await siteLockToken(password), {
    httpOnly: true,
    sameSite: "lax",
    secure: site.protocol === "https:",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  return res;
}
