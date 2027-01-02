import { describe, expect, it } from "vitest";
import {
  DEFAULT_REPLY_STYLE,
  REPLY_STYLES,
  replyStyleOf,
} from "@/src/domain/replyStyle";

describe("replyStyleOf", () => {
  it("offers three styles, balanced by default", () => {
    expect(REPLY_STYLES).toEqual(["direct", "balanced", "chatty"]);
    expect(DEFAULT_REPLY_STYLE).toBe("balanced");
  });

  it("keeps a known one and falls back for anything else", () => {
    expect(replyStyleOf("chatty")).toBe("chatty");
    expect(replyStyleOf(null)).toBe("balanced");
    expect(replyStyleOf("loud")).toBe("balanced");
  });
});
