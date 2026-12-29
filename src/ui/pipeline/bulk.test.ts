import { describe, expect, it } from "vitest";
import type { BusinessMatch } from "@/src/application/businessViews";
import {
  describeBulk,
  runBulk,
  summarize,
  withSelected,
} from "@/src/ui/pipeline/bulk";

const match = (
  id: string,
  state: BusinessMatch["state"] = "CONTACTED",
  orderStatus: BusinessMatch["orderStatus"] = null,
): BusinessMatch => ({ id, label: `Business ${id}`, state, orderStatus });

const matching = [
  match("a"),
  match("b", "PAID", "PAID"),
  match("c", "PREVIEW_SENT", "PENDING"),
  match("d", "OPTED_OUT"),
];

describe("what is selected", () => {
  it("adds and removes one without touching the rest", () => {
    const one = withSelected(new Set(["a"]), "b", true);
    expect([...one]).toEqual(["a", "b"]);
    expect([...withSelected(one, "a", false)]).toEqual(["b"]);
    expect([...one]).toEqual(["a", "b"]);
  });

  it("counts only businesses that still match", () => {
    const summary = summarize(matching, new Set(["a", "gone"]));
    expect(summary.chosen.map((m) => m.id)).toEqual(["a"]);
    expect(summary).toMatchObject({ all: false, some: true });
  });

  it("knows when everything matching is selected", () => {
    const every = new Set(["a", "b", "c", "d"]);
    expect(summarize(matching, every)).toMatchObject({
      all: true,
      some: false,
    });
    expect(summarize([], new Set())).toMatchObject({
      all: false,
      some: false,
    });
  });

  it("marks lost only those that can be", () => {
    const { losable } = summarize(matching, new Set(["a", "b", "c", "d"]));
    expect(losable.map((m) => m.id)).toEqual(["a", "c"]);
  });

  it("says what deleting would take from paying clients", () => {
    const summary = summarize(matching, new Set(["a", "b", "c"]));
    expect(summary).toMatchObject({ undelivered: 1, payable: 1 });
  });
});

describe("runBulk", () => {
  const items = [match("a"), match("b"), match("c")];

  it("goes on after a failure and says which one failed and why", async () => {
    const done: string[] = [];
    const progress: number[] = [];
    const result = await runBulk(
      items,
      async (id) => {
        if (id === "b") throw new Error("Blob is down");
        done.push(id);
      },
      (count) => progress.push(count),
    );
    expect(done).toEqual(["a", "c"]);
    expect(progress).toEqual([0, 1, 2, 3]);
    expect(result).toEqual({
      done: ["a", "c"],
      failed: [{ id: "b", label: "Business b", message: "Blob is down" }],
    });
  });

  it("acts on one at a time", async () => {
    let running = 0;
    let most = 0;
    await runBulk(items, async () => {
      most = Math.max(most, ++running);
      await Promise.resolve();
      running -= 1;
    });
    expect(most).toBe(1);
  });
});

describe("describeBulk", () => {
  it("reports a clean run", () => {
    expect(describeBulk("Deleted", { done: ["a", "b"], failed: [] })).toEqual({
      notice: "Deleted 2 businesses.",
      error: null,
    });
    expect(describeBulk("Marked lost", { done: ["a"], failed: [] })).toEqual({
      notice: "Marked lost 1 business.",
      error: null,
    });
  });

  it("does not pass a partial failure off as success", () => {
    const failed = [{ id: "b", label: "La Espiga", message: "Blob is down." }];
    expect(describeBulk("Deleted", { done: ["a"], failed })).toEqual({
      notice: null,
      error:
        "Deleted 1 of 2. 1 failed and is still selected: La Espiga (Blob is down).",
    });
  });

  it("names the first few failures and counts the others", () => {
    const failed = ["a", "b", "c", "d", "e"].map((id) => ({
      id,
      label: id,
      message: "No",
    }));
    expect(describeBulk("Deleted", { done: [], failed }).error).toBe(
      "Deleted 0 of 5. 5 failed and are still selected: a (No), b (No), c (No) and 2 more.",
    );
  });
});
