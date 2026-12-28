import { describe, expect, it } from "vitest";
import {
  clip,
  INBOUND_LIMITS,
  MAX_HISTORY_CHARS,
  MAX_HISTORY_MESSAGES,
  OFF_TOPIC_REDIRECT,
  overLimit,
  recentWithin,
} from "@/src/domain/aiLimits";
import { isOptOutText } from "@/src/domain/optOut";

const now = new Date("2026-12-27T15:00:00Z");
const minutesAgo = (minutes: number) =>
  new Date(now.getTime() - minutes * 60_000);

describe("clip", () => {
  it("leaves a short text as it is", () => {
    expect(clip("hola", 10)).toBe("hola");
  });

  it("keeps the start and the end of a long one, where a request may be", () => {
    const text = `empieza ${"x".repeat(5_000)} no me escriban`;
    const clipped = clip(text, 400);
    expect(clipped.length).toBeLessThanOrEqual(400);
    expect(clipped.startsWith("empieza")).toBe(true);
    expect(clipped.endsWith("no me escriban")).toBe(true);
    expect(clipped).toContain("[...]");
  });
});

describe("recentWithin", () => {
  const items = (count: number, body = "a") =>
    Array.from({ length: count }, (_, id) => ({ id, body }));

  it("keeps the newest messages up to the count limit", () => {
    const kept = recentWithin(items(MAX_HISTORY_MESSAGES + 5));
    expect(kept).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(kept[0].id).toBe(5);
  });

  it("drops the oldest until the text fits", () => {
    const body = "x".repeat(1_000);
    const kept = recentWithin(items(60, body));
    expect(kept).toHaveLength(MAX_HISTORY_CHARS / 1_000);
    expect(kept.at(-1)?.id).toBe(59);
  });

  it("never drops the newest one", () => {
    const body = "x".repeat(MAX_HISTORY_CHARS + 1);
    expect(recentWithin(items(2, body)).map((m) => m.id)).toEqual([1]);
  });
});

describe("overLimit", () => {
  const limits = [
    { ms: 60 * 60_000, max: 3 },
    { ms: 24 * 60 * 60_000, max: 5 },
  ];

  it("counts only what falls inside each window", () => {
    const hourly = [1, 2, 3].map(minutesAgo);
    expect(overLimit(hourly, now, limits)).toBe(false);
    expect(overLimit([...hourly, minutesAgo(4)], now, limits)).toBe(true);
  });

  it("applies the longer window too", () => {
    const spread = [2, 3, 4, 5, 6].map((hours) => minutesAgo(hours * 60));
    expect(overLimit(spread, now, limits)).toBe(false);
    expect(overLimit([...spread, minutesAgo(420)], now, limits)).toBe(true);
  });

  it("leaves room for a client who sends many short messages", () => {
    // 12 services, 5 about hours and address, 20 photos and 20 of chat.
    const burst = Array.from({ length: 57 }, () => minutesAgo(5));
    expect(overLimit(burst, now, INBOUND_LIMITS)).toBe(false);
  });
});

describe("the off-topic redirect", () => {
  it("is short, in voseo and signed", () => {
    expect(OFF_TOPIC_REDIRECT.length).toBeLessThan(200);
    expect(OFF_TOPIC_REDIRECT).toContain("página web");
    expect(OFF_TOPIC_REDIRECT).toContain("Si querés");
    expect(OFF_TOPIC_REDIRECT).toContain("Zoe, de Impulza");
    expect(isOptOutText(OFF_TOPIC_REDIRECT)).toBe(false);
  });
});
