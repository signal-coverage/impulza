import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PendingButton } from "@/src/ui/loading/PendingButton";
import { Busy, ListSkeleton } from "@/src/ui/loading/Skeletons";

const PlusIcon = () => <svg data-testid="plus" />;

describe("PendingButton", () => {
  const button = (pending: boolean) =>
    renderToStaticMarkup(
      <PendingButton pending={pending} icon={<PlusIcon />}>
        Save
      </PendingButton>,
    );

  it("shows its icon and takes presses at rest", () => {
    const html = button(false);
    expect(html).toContain('data-testid="plus"');
    expect(html).not.toContain("data-pending");
    expect(html).not.toContain('data-slot="spinner"');
  });

  it("swaps the icon for a spinner and stops taking presses", () => {
    const html = button(true);
    expect(html).toContain('data-pending="true"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('data-slot="spinner"');
    expect(html).not.toContain('data-testid="plus"');
    // The label stays, so the button keeps its name and its width.
    expect(html).toContain("Save");
  });
});

describe("loading states", () => {
  it("says what is loading to screen readers", () => {
    const html = renderToStaticMarkup(<Busy label="Loading settings" />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Loading settings");
  });

  it("draws the rows that are on the way", () => {
    const html = renderToStaticMarkup(
      <ListSkeleton label="Loading businesses" rows={4} />,
    );
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Loading businesses");
    expect(html.match(/data-row/g)).toHaveLength(4);
  });
});
