import { redirect } from "next/navigation";
import { connection } from "next/server";
import { gate } from "@/src/server/access";
import { readAccess } from "@/src/server/auth";
import { readEnv } from "@/src/server/env";

/** Returns only for the owner; anyone else is sent where they belong. */
export async function requireOwner(): Promise<void> {
  // The keys and the owner are read per request, never at build time.
  await connection();
  const to = gate(await readAccess(readEnv()));
  if (to) redirect(to);
}
