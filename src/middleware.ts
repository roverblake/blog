import { NextResponse, type NextRequest } from "next/server";
import { SITE_LOCK_COOKIE, siteLockPassword, siteLockToken } from "@/lib/site-lock";

// Paths that stay open while the site is locked: the Studio and sign-in
// (they have their own login), the password page itself, background jobs,
// unsubscribe links, and uploaded media used by the Studio.
const OPEN = [/^\/studio(\/|$)/, /^\/sign-in(\/|$)/, /^\/site-password(\/|$)/, /^\/api\//, /^\/unsubscribe(\/|$)/, /^\/media\//, /^\/video-thumb(\/|$)/];

export async function middleware(req: NextRequest) {
  const password = siteLockPassword();
  if (!password) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (OPEN.some((r) => r.test(pathname))) return NextResponse.next();
  if (req.cookies.get(SITE_LOCK_COOKIE)?.value === (await siteLockToken(password))) {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }
  const url = req.nextUrl.clone();
  url.pathname = "/site-password";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/|favicon|icon|apple-icon|.*\\.(?:woff2?|ttf|otf|png|jpg|jpeg|svg|webp|ico)$).*)"],
};
