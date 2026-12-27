import { describe, expect, it } from "vitest";
import { accessFor, readAccess } from "@/src/server/auth";
import { readEnv } from "@/src/server/env";

// These run against the shipped module. The smoke test swaps it in its own
// copy of the app (e2e/serve.mjs), never here.

const clerk = {
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk",
  CLERK_SECRET_KEY: "sk",
};

describe("accessFor", () => {
  const env = readEnv({ ...clerk, OWNER_CLERK_USER_ID: "user_1" });

  it("lets the owner in", () => {
    expect(accessFor(env, "user_1")).toEqual({
      state: "owner",
      userId: "user_1",
    });
  });

  it("forbids any other signed-in user", () => {
    expect(accessFor(env, "user_2")).toEqual({
      state: "forbidden",
      userId: "user_2",
    });
  });

  it("knows when nobody is signed in", () => {
    expect(accessFor(env, null)).toEqual({ state: "signed-out" });
  });

  it("forbids everybody while the owner id is missing", () => {
    expect(accessFor(readEnv(clerk), "user_1").state).toBe("forbidden");
  });

  it.each([
    ["development", {}],
    ["production", {}],
    ["test", {}],
    ["development", { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk" }],
    ["development", { CLERK_SECRET_KEY: "sk" }],
  ])("lets nobody in without both Clerk keys (%s, %o)", (mode, keys) => {
    const env = readEnv({
      NODE_ENV: mode,
      OWNER_CLERK_USER_ID: "user_1",
      ...keys,
    });
    expect(accessFor(env, "user_1")).toEqual({ state: "unconfigured" });
    expect(accessFor(env, null)).toEqual({ state: "unconfigured" });
  });
});

describe("readAccess", () => {
  it("denies without keys, without asking Clerk", async () => {
    const env = readEnv({ NODE_ENV: "development" });
    await expect(readAccess(env)).resolves.toEqual({ state: "unconfigured" });
  });
});
