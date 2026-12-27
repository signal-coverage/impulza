import { describe, expect, it } from "vitest";
import { argentinaDateKey, startOfArgentinaDay } from "@/src/domain/schedule";

describe("startOfArgentinaDay", () => {
  it("returns Argentina midnight for a UTC time on the next calendar day", () => {
    expect(startOfArgentinaDay(new Date("2026-12-28T01:00:00Z"))).toEqual(
      new Date("2026-12-27T03:00:00Z"),
    );
  });

  it("starts a new day at 03:00 UTC", () => {
    expect(startOfArgentinaDay(new Date("2026-12-28T03:00:00Z"))).toEqual(
      new Date("2026-12-28T03:00:00Z"),
    );
  });
});

describe("argentinaDateKey", () => {
  it("formats the Argentina calendar date", () => {
    expect(argentinaDateKey(new Date("2027-01-01T02:59:00Z"))).toBe(
      "2026-12-31",
    );
  });
});
