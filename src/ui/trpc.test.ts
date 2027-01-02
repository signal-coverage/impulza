import { MutationObserver, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { createQueryClient } from "@/src/ui/trpc";

describe("query client", () => {
  it("shows a change made while a list was loading for the first time", async () => {
    const client = createQueryClient();
    const rows = ["old"];
    const answers: Array<() => void> = [];
    // The answer holds what the server had when it was asked.
    const list = new QueryObserver(client, {
      queryKey: ["list"],
      queryFn: () => {
        const asked = [...rows];
        return new Promise<string[]>((resolve) =>
          answers.push(() => resolve(asked)),
        );
      },
    });
    const stop = list.subscribe(() => {});

    const add = new MutationObserver(client, {
      mutationFn: async () => rows.push("new"),
    }).mutate();
    for (let turn = 0; turn < 3; turn++) {
      await new Promise((resolve) => setTimeout(resolve));
      for (const answer of answers.splice(0)) answer();
    }
    await add;

    expect(list.getCurrentResult().data).toEqual(["old", "new"]);
    stop();
  });
});
