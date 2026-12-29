import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DeleteConsequences } from "@/src/ui/business/DeleteConsequences";
import { SelectionBar } from "@/src/ui/pipeline/SelectionBar";

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const bar = (props: Partial<Parameters<typeof SelectionBar>[0]> = {}) =>
  renderToStaticMarkup(
    <SelectionBar
      total={23}
      shown={10}
      selected={0}
      losable={0}
      all={false}
      some={false}
      ready
      progress={null}
      onAll={() => {}}
      onClear={() => {}}
      onMarkLost={() => {}}
      onDelete={() => {}}
      {...props}
    />,
  );

describe("DeleteConsequences wording", () => {
  const read = (count: number) =>
    textOf(
      renderToStaticMarkup(
        <DeleteConsequences count={count} undelivered={0} payable={0} />,
      ).replace(/<!-- -->/g, ""),
    );

  it("reads as one sentence for one business and for several", () => {
    expect(read(1)).toContain("This deletes their phone number,");
    expect(read(2)).toContain(
      "This deletes, for each of these 2 businesses, their phone number,",
    );
  });
});

describe("SelectionBar", () => {
  it("says what selecting all covers", () => {
    const text = textOf(bar());
    expect(text).toContain("Select all 23 matching");
    expect(text).toContain("including those not shown yet");
    expect(textOf(bar({ total: 4, shown: 4 }))).not.toContain("not shown");
  });

  it("offers no action until something is selected", () => {
    expect(textOf(bar())).not.toMatch(/Delete|lost/);
  });

  it("states how many each action reaches", () => {
    const text = textOf(bar({ selected: 3, losable: 2, some: true }));
    expect(text).toContain("3 selected");
    expect(text).toContain("Mark 2 lost");
    expect(text).toContain("Delete 3");
    expect(text).toContain("1 cannot be marked lost");
  });

  it("disables marking lost when none can be", () => {
    const html = bar({ selected: 1, losable: 0, some: true });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[^<]*Mark 0 lost/);
  });

  it("shows how far a running action got", () => {
    const text = textOf(
      bar({
        selected: 3,
        some: true,
        progress: { verb: "Deleting", done: 1, total: 3 },
      }),
    );
    expect(text).toContain("Deleting 2 of 3");
  });
});

describe("DeleteConsequences", () => {
  const consequences = (count: number, undelivered = 0, payable = 0) =>
    textOf(
      renderToStaticMarkup(
        <DeleteConsequences
          count={count}
          undelivered={undelivered}
          payable={payable}
        />,
      ),
    );

  it("says what one deletion takes", () => {
    const text = consequences(1);
    expect(text).toContain("their phone number, the conversation");
    expect(text).toContain("It cannot be undone.");
    expect(text).toContain("opt-out list");
    expect(text).toContain("Payment records are kept.");
    expect(text).not.toContain("paid");
    expect(text).not.toContain("payment link");
  });

  it("says the same for several, with the count", () => {
    const text = consequences(3);
    expect(text).toContain("each of these 3 businesses");
    expect(text).toContain("the conversation");
    expect(text).toContain("It cannot be undone.");
    expect(text).toContain("opt-out list");
  });

  it("warns about paid and payable ones", () => {
    expect(consequences(1, 1)).toContain(
      "They have paid and the site has not been delivered.",
    );
    expect(consequences(1, 0, 1)).toContain(
      "A payment link you already sent can still be paid",
    );
    expect(consequences(3, 1, 2)).toContain("1 of them has paid");
    expect(consequences(3, 1, 2)).toContain("2 of them have a payment link");
  });
});
