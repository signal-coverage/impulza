import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { unzipSync } from "fflate";

// Demo mode: in-memory data and fake services. The walk-through in README.md.

/** A listing the fake search returns for this category, with a landing offer. */
const FOUND = "Florería La Esquina";

async function openBusiness(page: Page, show: string, name: string) {
  await page.goto(`/businesses?show=${show}`);
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

async function replyAsClient(page: Page, body: string) {
  await page.getByLabel("Write as the client").fill(body);
  await page.getByRole("button", { name: "Simulate client reply" }).click();
}

test("finds, contacts, sells and delivers in demo mode", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await test.step("add a search target", async () => {
    await page.goto("/settings");
    await page.getByLabel("Category").fill("florería");
    await page.getByLabel("Zone").fill("Almagro");
    await page.getByRole("button", { name: "Add target" }).click();
    await expect(page.getByText("florería · Almagro")).toBeVisible();
  });

  await test.step("find candidates", async () => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Find businesses" }).click();
    // Leaving the page before the answer would cancel the request.
    await expect(
      page.getByText("Found 6 new florería businesses in Almagro."),
    ).toBeVisible();
    await openBusiness(page, "NEW", FOUND);
    await expect(page.getByText("No messages yet.")).toBeVisible();
  });

  await test.step("unpause and send today's messages", async () => {
    await page.goto("/settings");
    await page.getByText("Paused", { exact: true }).click();
    await expect(page.getByText("Sending enabled")).toBeVisible();
    await page.getByRole("button", { name: "Send today's messages" }).click();
    await expect(
      page.getByText(/Contacted [1-9]\d*, unreachable 0\./),
    ).toBeVisible();
  });

  await test.step("long lists show ten at a time", async () => {
    await page.goto("/dashboard");
    const column = page.getByRole("region", { name: "Contacted" });
    await expect(column.getByRole("article")).toHaveCount(10);
    await column.getByRole("button", { name: "Show more" }).click();
    await expect(column.getByRole("article")).toHaveCount(12);
    await expect(column.getByRole("button", { name: /^12 / })).toBeVisible();

    await page.goto("/businesses");
    const rows = page.getByRole("main").getByRole("listitem");
    await expect(rows).toHaveCount(10);
    await page.getByRole("button", { name: "Show more" }).click();
    await expect(rows).toHaveCount(20);
  });

  await test.step("the client replies and gets a preview", async () => {
    await openBusiness(page, "CONTACTED", FOUND);
    await replyAsClient(page, "Hola, me interesa");
    const link = page.getByRole("link", { name: "Open preview" });
    await expect(link).toBeVisible();

    const preview = await page.request.get((await link.getAttribute("href"))!);
    expect(preview.status()).toBe(200);
    expect(preview.headers()["x-robots-tag"]).toContain("noindex");
    expect(await preview.text()).toContain(FOUND);

    // Its security policy still lets it dress itself.
    const view = await page.context().newPage();
    const blocked: string[] = [];
    view.on("console", (entry) => {
      if (entry.text().includes("Content Security Policy")) {
        blocked.push(entry.text());
      }
    });
    await view.goto(preview.url());
    expect(
      await view.evaluate(() => document.styleSheets[0]?.cssRules.length ?? 0),
    ).toBeGreaterThan(0);
    expect(blocked).toEqual([]);
    await view.close();
  });

  await test.step("the client accepts and pays", async () => {
    await replyAsClient(page, "Me gusta, quiero pagar");
    await page.getByRole("button", { name: "Simulate payment" }).click();
    await expect(
      page.getByRole("link", { name: "Download ZIP" }),
    ).toBeVisible();
  });

  await test.step("download the site", async () => {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download ZIP" }).click(),
    ]);
    const files = unzipSync(await readFile((await download.path())!));
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining(["index.html", "styles.css"]),
    );
  });

  await test.step("delete the business", async () => {
    const link = (name: string) =>
      page.getByRole("link", { name }).getAttribute("href");
    const previewPath = (await link("Open preview"))!;
    const zipPath = (await link("Download ZIP"))!;
    const open = page.getByRole("button", { name: "Delete business" });
    const dialog = page.getByRole("alertdialog");

    await open.click();
    await expect(dialog).toContainText("cannot be undone");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("heading", { name: FOUND, level: 1 }),
    ).toBeVisible();

    await open.click();
    await dialog.getByRole("button", { name: "Delete for good" }).click();
    await expect(page).toHaveURL(/\/businesses$/);
    expect((await page.request.get(previewPath)).status()).toBe(404);
    expect((await page.request.get(zipPath)).status()).toBe(404);
  });

  await test.step("the search does not bring it back", async () => {
    await page.goto("/businesses?show=NEW");
    // Each press searches the next target, until it is this one's turn again.
    // All it returns is known, the deleted business included.
    await expect(async () => {
      await page.getByRole("button", { name: "Find businesses" }).click();
      await expect(
        page.getByText("Found 0 new florería businesses in Almagro."),
      ).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 180_000 });
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Businesses" }),
    ).toBeVisible();
    await expect(page.getByText("Loading...")).toBeHidden();
    await expect(
      page.getByRole("link", { name: FOUND, exact: true }),
    ).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});
