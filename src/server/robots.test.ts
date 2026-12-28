import { describe, expect, it } from "vitest";
import robots from "@/app/robots";

const rules = [robots().rules].flat();
const [{ userAgent, allow, disallow }] = rules;
const prefixes = [disallow ?? []].flat();
const blocked = (path: string) =>
  prefixes.some((prefix) => path.startsWith(prefix));

describe("robots.txt", () => {
  it("speaks to every crawler", () => {
    expect(rules).toHaveLength(1);
    expect(userAgent).toBe("*");
    expect([allow].flat()).toContain("/");
  });

  // Static assets too: without them a crawler cannot render the pages.
  it.each(["/", "/privacy", "/_next/static/chunks/a.css", "/favicon.ico"])(
    "lets crawlers read %s",
    (path) => expect(blocked(path)).toBe(false),
  );

  it.each([
    "/dashboard",
    "/businesses",
    "/businesses/1",
    "/settings",
    "/sign-in",
    "/sign-up",
    "/setup",
    "/not-authorized",
    "/api/trpc/pipeline.list",
    "/d/some-token",
  ])("keeps crawlers out of %s", (path) => expect(blocked(path)).toBe(true));

  // Previews stay out of search through their noindex header, which a crawler
  // has to be allowed to read.
  it("lets crawlers read a preview", () =>
    expect(blocked("/p/some-token")).toBe(false));
});
