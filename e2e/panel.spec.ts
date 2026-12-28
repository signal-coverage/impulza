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

  expect(errors).toEqual([]);
});
