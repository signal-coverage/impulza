import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NotAuthorized } from "@/src/ui/auth/NotAuthorized";
import { SetupNotice } from "@/src/ui/auth/SetupNotice";

describe("SetupNotice", () => {
  it("names the variables that open the panel", () => {
    const html = renderToStaticMarkup(<SetupNotice />);
    expect(html).toContain("Que te vean");
    // The document is in Spanish; these screens say what language they are in.
    expect(html).toContain('lang="en"');
    for (const name of [
      "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
      "CLERK_SECRET_KEY",
      "OWNER_CLERK_USER_ID",
    ]) {
      expect(html).toContain(name);
    }
  });
});

describe("NotAuthorized", () => {
  it("shows the user their own id, the variable and a way out", () => {
    const html = renderToStaticMarkup(
      <NotAuthorized userId="user_2abc">
        <button>Sign out</button>
      </NotAuthorized>,
    );
    expect(html).toContain("Not authorized");
    expect(html).toContain("user_2abc");
    expect(html).toContain("OWNER_CLERK_USER_ID=user_2abc");
    expect(html).toContain("<button>Sign out</button>");
  });
});
