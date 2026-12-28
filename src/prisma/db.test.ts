import { afterEach, describe, expect, it, vi } from "vitest";

import { createDb } from "./db";
import { pinSslMode } from "./sslMode";

const HOST = "postgresql://user:p%40ss@127.0.0.1:1/db";

describe("createDb", () => {
  afterEach(() => vi.restoreAllMocks());

  it("raises no SSL mode warning for the URL the host provides", () => {
    const warn = vi.spyOn(process, "emitWarning").mockImplementation(() => {});

    createDb(`${HOST}?sslmode=require&channel_binding=require`);

    expect(
      warn.mock.calls.filter(([message]) => String(message).includes("SSL")),
    ).toEqual([]);
  });
});

describe("pinSslMode", () => {
  it.each(["prefer", "require", "verify-ca"])(
    "spells out verify-full instead of %s",
    (mode) => {
      expect(
        pinSslMode(`${HOST}?sslmode=${mode}&channel_binding=require`),
      ).toBe(`${HOST}?sslmode=verify-full&channel_binding=require`);
    },
  );

  it.each([
    HOST,
    `${HOST}?sslmode=disable`,
    `${HOST}?sslmode=no-verify`,
    `${HOST}?sslmode=verify-full`,
    `${HOST}?uselibpqcompat=true&sslmode=require`,
  ])("leaves %s as it is", (url) => {
    expect(pinSslMode(url)).toBe(url);
  });
});
