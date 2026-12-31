import { OWNER_USER_ID } from "@/src/domain/user";
import type { Db } from "@/src/prisma/db";

/**
 * Records the owner's Clerk id. It also creates their row where the migrations
 * did not: a database set up with `db init`.
 */
export async function linkOwner(db: Db, clerkUserId: string): Promise<void> {
  await db.orm.public.User.upsert({
    create: { id: OWNER_USER_ID, role: "ADMIN", clerkUserId },
    update: { clerkUserId },
  });
}
