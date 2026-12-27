// Stands in for src/server/auth.ts in the smoke test's copy of the app only
// (see serve.mjs): the test has no Clerk keys, so every visitor is the owner.
// The app itself never imports this file.
import type * as shipped from "@/src/server/auth";

const owner = { state: "owner", userId: "smoke-test-owner" } as const;

export const accessFor: typeof shipped.accessFor = () => owner;

export const readAccess: typeof shipped.readAccess = async () => owner;
