import { describe, expect, it } from "vitest";
import {
  assertTransition,
  canTransition,
  InvalidTransitionError,
} from "@/src/domain/state";
import type { BusinessState } from "@/src/domain/types";

const allowed: Record<BusinessState, BusinessState[]> = {
  NEW: ["CONTACTED", "UNREACHABLE", "REPLIED", "LOST", "OPTED_OUT"],
  CONTACTED: ["REPLIED", "UNREACHABLE", "LOST", "OPTED_OUT"],
  REPLIED: ["PREVIEW_SENT", "LOST", "OPTED_OUT"],
  PREVIEW_SENT: ["PAID", "LOST", "OPTED_OUT"],
  PAID: ["DELIVERED"],
  LOST: ["REPLIED", "OPTED_OUT"],
  UNREACHABLE: [],
  OPTED_OUT: [],
  DELIVERED: [],
};
const states = Object.keys(allowed) as BusinessState[];
const pairs = states.flatMap((from) => states.map((to) => ({ from, to })));

describe("state transitions", () => {
  it.each(pairs)("$from -> $to", ({ from, to }) => {
    expect(canTransition(from, to)).toBe(allowed[from].includes(to));
  });

  it("throws on a forbidden transition", () => {
    expect(() => assertTransition("OPTED_OUT", "CONTACTED")).toThrow(
      InvalidTransitionError,
    );
    expect(() => assertTransition("PREVIEW_SENT", "DELIVERED")).toThrow(
      "PREVIEW_SENT",
    );
  });

  it("accepts an allowed transition", () => {
    expect(() => assertTransition("NEW", "CONTACTED")).not.toThrow();
  });
});
