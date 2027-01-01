import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NotAuthorized } from "@/src/ui/auth/NotAuthorized";
import { SetupNotice } from "@/src/ui/auth/SetupNotice";

const VARIABLE_ID = /\b[A-Z0-9]+(_[A-Z0-9]+)+\b/;

describe("SetupNotice", () => {
  it("names what opens the panel, and no variable", () => {
    const html = renderToStaticMarkup(<SetupNotice />);
    expect(html).toContain("Impulza");
    // The document is in Spanish; these screens say what language they are in.
    expect(html).toContain('lang="en"');
    for (const name of [
      "Clerk publishable key",
      "Clerk secret key",
      "Owner user id",
      "README",
    ]) {
      expect(html).toContain(name);
    }
    expect(html).not.toMatch(VARIABLE_ID);
  });
});

describe("NotAuthorized", () => {
  it("shows the user their own id, what to do with it and a way out", () => {
    const html = renderToStaticMarkup(
      <NotAuthorized userId="user_2abc">
        <button>Sign out</button>
      </NotAuthorized>,
    );
    expect(html).toContain("Not authorized");
    expect(html).toContain("user_2abc");
    expect(html).toContain("owner user id");
    expect(html).toContain("README");
    expect(html.replace("user_2abc", "")).not.toMatch(VARIABLE_ID);
    expect(html).toContain("<button>Sign out</button>");
  });
});
