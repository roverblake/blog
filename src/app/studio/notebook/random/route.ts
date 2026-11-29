import { and, eq, isNull, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/session";

export const dynamic = "force-dynamic";

/** "Random note": a permanent note picked at random, for rediscovery. */
export async function GET() {
  await requireAdmin();
  const { notes } = schema;
  const [n] = await db
    .select({ id: notes.id })
    .from(notes)
    .where(and(eq(notes.kind, "permanent"), isNull(notes.archivedAt)))
    .orderBy(sql`random()`)
    .limit(1);
  redirect(n ? `/studio/notebook/${n.id}` : "/studio/notebook");
}
