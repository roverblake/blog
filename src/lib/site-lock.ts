/**
 * Optional password on the whole public site (for before launch).
 * Set SITE_PASSWORD in Railway to turn it on; delete it to open the site.
 * Works in middleware (edge) and in route handlers.
 */
export const SITE_LOCK_COOKIE = "site_pass";

export function siteLockPassword(): string {
  return (process.env.SITE_PASSWORD ?? "").trim();
}

/** The cookie value that proves the visitor typed the password. */
export async function siteLockToken(password = siteLockPassword()): Promise<string> {
  const data = new TextEncoder().encode(`${password}|${process.env.BETTER_AUTH_SECRET ?? ""}|site-lock`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
