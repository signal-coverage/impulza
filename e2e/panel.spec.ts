import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { unzipSync } from "fflate";

// Demo mode: in-memory data and fake services. The walk-through in README.md.

/** A listing the fake search returns for this category, with a landing offer. */
const FOUND = "Florería La Esquina";

async function openBusiness(page: Page, show: string, name: string) {
  await page.goto(`/businesses?show=${show}`);
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

async function addTarget(page: Page, category: string, zone: string) {
  const form = page.getByRole("form", { name: "Add a search target" });
  if (!(await form.isVisible())) {
    await page.getByRole("button", { name: "New target" }).click();
  }
  await form.getByLabel("Category").fill(category);
  await form.getByRole("combobox", { name: "Zone" }).fill(zone);
  // As a person does: with the list of places still open. It hides the rest of
  // the page from queries by role, so the button is found by its markup.
  await form.locator('button[type="submit"]').click();
  await expect(
    page.getByText(`${category} · ${zone}`, { exact: true }),
  ).toBeVisible();
}

/** Where to keep screenshots, when asked to. */
const screenshot = (name: string) =>
  process.env.E2E_SCREENSHOTS
    ? `${process.env.E2E_SCREENSHOTS}/${name}.png`
    : test.info().outputPath(`${name}.png`);

/** Chooses in one of HeroUI's selects: a button that opens a list. */
async function pick(page: Page, select: Locator, option: string) {
  await select.click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function replyAsClient(page: Page, body: string) {
  await page.getByLabel("Write as the client").fill(body);
  await page.getByRole("button", { name: "Simulate client reply" }).click();
}

test("finds, contacts, sells and delivers in demo mode", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await test.step("add a search target", async () => {
    await page.goto("/businesses");
    await addTarget(page, "florería", "Almagro");
    // Never searched, so it is its turn.
    await expect(
      page.getByText("Next search: florería · Almagro"),
    ).toBeVisible();
  });

  await test.step("find candidates", async () => {
    await page.goto("/dashboard/board");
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
    await expect(
      page.getByRole("heading", { name: "Outreach & prices", level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Targets" })).toHaveCount(0);
    await page.getByText("Paused", { exact: true }).click();
    await expect(page.getByText("Sending enabled")).toBeVisible();
    await page.getByRole("button", { name: "Send today's messages" }).click();
    await expect(
      page.getByText(/Contacted [1-9]\d*, unreachable 0\./),
    ).toBeVisible();
  });

  await test.step("long lists show ten at a time", async () => {
    await page.goto("/dashboard/board");
    const column = page.getByRole("region", { name: "Contacted" });
    await expect(column.getByRole("article")).toHaveCount(10);
    await column.getByRole("button", { name: "Show more" }).click();
    await expect(column.getByRole("article")).toHaveCount(12);
    await expect(column.getByRole("button", { name: /^12 / })).toBeVisible();

    await page.goto("/businesses");
    const rows = page
      .getByRole("list", { name: "Businesses" })
      .getByRole("listitem");
    await expect(rows).toHaveCount(10);
    await page.getByRole("button", { name: "Show more" }).click();
    await expect(rows).toHaveCount(20);
  });

  await test.step("filter the list from the toolbar", async () => {
    await page.goto("/businesses");
    const rows = page
      .getByRole("list", { name: "Businesses" })
      .getByRole("listitem");
    const toolbar = page.getByRole("toolbar", { name: "Filters" });
    const targets = page.getByRole("region", { name: "Targets" });
    const category = toolbar.getByRole("button", { name: /Category$/ });
    const zone = toolbar.getByRole("button", { name: /Zone$/ });
    const clear = toolbar.getByRole("button", { name: "Clear filters" });
    const target = targets.getByRole("button", {
      name: /^florería · Almagro/,
    });
    await expect(clear).toBeDisabled();

    await target.click();
    await expect(target).toHaveAttribute("aria-pressed", "true");
    await expect(category).toContainText("florería");
    await expect(zone).toContainText("Almagro");
    await expect(rows).toHaveCount(6);
    await page.getByText("Select all 6 matching").click();
    await expect(page.getByText("6 selected")).toBeVisible();

    // Kept on another tab, where the selection starts empty.
    await page
      .getByRole("navigation", { name: "State" })
      .getByRole("link", { name: /^Contacted/ })
      .click();
    await expect(page).toHaveURL(/show=CONTACTED/);
    await expect(category).toContainText("florería");
    await expect(page.getByText("6 selected")).toBeHidden();
    await expect(
      page.getByRole("link", { name: FOUND, exact: true }),
    ).toBeVisible();

    await pick(page, zone, "Palermo");
    await expect(page.getByText("No businesses match.")).toBeVisible();
    await expect(page.getByText("Select all 0 matching")).toBeVisible();
    await expect(target).toHaveAttribute("aria-pressed", "false");

    await clear.click();
    await expect(category).toContainText("All");
    await expect(rows).toHaveCount(10);
  });

  await test.step("pause, resume and remove a target", async () => {
    await addTarget(page, "bazar", "Boedo");
    const active = page.getByRole("switch", { name: "Search bazar in Boedo" });
    const chip = page
      .getByRole("list", { name: "Search targets" })
      .getByRole("listitem")
      .filter({ hasText: "bazar · Boedo" });
    // The switch itself is off screen: its control takes the press.
    await chip.locator('[data-slot="switch-control"]').click();
    await expect(active).not.toBeChecked();
    await expect(chip).toContainText("Paused");
    await chip.locator('[data-slot="switch-control"]').click();
    await expect(active).toBeChecked();
    await expect(chip).not.toContainText("Paused");
    await page.getByRole("button", { name: "Remove bazar in Boedo" }).click();
    await expect(chip).toHaveCount(0);
  });

  await test.step("choose the look of the site", async () => {
    await openBusiness(page, "CONTACTED", FOUND);
    const design = page.getByRole("button", { name: /Website design$/ });
    await expect(design).toContainText("Automatic");
    await pick(page, design, "Bold");
    await expect(design).toBeEnabled();
    await page.reload();
    await expect(design).toContainText("Bold");
  });

  await test.step("the client replies and gets a preview", async () => {
    await openBusiness(page, "CONTACTED", FOUND);
    await replyAsClient(page, "Hola, me interesa");
    const link = page.getByRole("link", { name: "Open preview" });
    await expect(link).toBeVisible();
    await expect(page.getByText("Latest link: Bold.")).toBeVisible();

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
    // Asked for an email first: no payment to simulate yet.
    await expect(page.getByText(/¿me compartís tu mail\?/)).toBeVisible();
    const pay = page.getByRole("button", { name: "Simulate payment" });
    await expect(pay).toBeHidden();
    await replyAsClient(page, "cliente@example.com");
    await expect(
      page.getByRole("definition").filter({ hasText: "cliente@example.com" }),
    ).toBeVisible();
    await pay.click();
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
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: FOUND, exact: true }),
    ).toHaveCount(0);
  });

  expect(errors).toEqual([]);
});

test("opens a business from anywhere on its row", async ({ page }) => {
  await page.goto("/businesses");
  const row = page
    .getByRole("list", { name: "Businesses" })
    .getByRole("listitem")
    .first();
  const link = row.getByRole("link");
  const href = (await link.getAttribute("href"))!;
  expect(href).toMatch(/^\/businesses\/.+/);

  // The controls of the row do their own thing.
  await row.locator('[data-slot="checkbox-control"]').click();
  await expect(row.getByRole("checkbox")).toBeChecked();
  await row.getByRole("button", { name: /^Actions for / }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(page).toHaveURL(/\/businesses$/);

  const [tab] = await Promise.all([
    page.context().waitForEvent("page"),
    row.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(tab).toHaveURL(new RegExp(`${href}$`));
  await tab.close();
  await expect(page).toHaveURL(/\/businesses$/);

  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${href}$`));

  // The middle of the row is away from its name.
  await page.goto("/businesses");
  await row.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
});

test("marks the focused search without a dark border", async ({ page }) => {
  await page.goto("/businesses");
  await expect(
    page.getByRole("list", { name: "Search targets" }),
  ).toBeVisible();
  const search = page.getByRole("searchbox", {
    name: "Search by business name",
  });
  await search.click();
  await expect(search).toBeFocused();
  await expect(search).toHaveCSS("outline-style", "none");
  // A grey ring around the whole field, never the near-black one.
  const group = page.locator('[data-slot="search-field-group"]');
  await expect(group).toHaveCSS("box-shadow", /rgb\(143, 143, 138\)/);
  await expect(group).not.toHaveCSS("box-shadow", /rgb\(27, 27, 27\)/);
});

test("adds a target tied to a place, with a radius", async ({ page }) => {
  await page.goto("/businesses");
  await page.getByRole("button", { name: "New target" }).click();
  const form = page.getByRole("form", { name: "Add a search target" });
  const category = form.getByRole("textbox", { name: "Category" });
  const zone = form.getByRole("combobox", { name: "Zone" });

  // Neither field shows the browser's or the theme's black outline.
  for (const field of [category, zone]) {
    await field.click();
    await expect(field).toHaveCSS("outline-style", "none");
    await expect(field).toHaveCSS("box-shadow", /rgb\(143, 143, 138\)/);
    await expect(field).not.toHaveCSS("box-shadow", /rgb\(27, 27, 27\)/);
  }

  await category.fill("ferretería");
  await zone.pressSequentially("san mar");
  // Namesakes are told apart by their province.
  const places = page.getByRole("listbox", { name: "Places" });
  await expect(places.getByRole("option")).toHaveCount(3);
  await expect(places).toContainText("Buenos Aires, Argentina");
  await expect(places).toContainText("Mendoza, Argentina");
  await page.screenshot({ path: screenshot("zone-suggestions") });

  await places.getByRole("option", { name: /Mendoza/ }).click();
  await expect(zone).toHaveValue("San Martín, Mendoza, Argentina");
  const name = form.getByRole("textbox", { name: "Zone name" });
  await expect(name).toHaveValue("San mar");

  // Typing over it unties the place.
  await zone.fill("san martin");
  await expect(name).toHaveCount(0);
  await places.getByRole("option", { name: /Mendoza/ }).click();
  await expect(zone).toHaveValue("San Martín, Mendoza, Argentina");
  await name.fill("San Martín");
  await pick(
    page,
    form.getByRole("button", { name: /Search radius$/ }),
    "Within 5 km",
  );
  // The menu has faded out.
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await form.evaluate((node) => node.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: screenshot("target-form") });
  await form.getByRole("button", { name: "Add target" }).click();

  const targets = page.getByRole("list", { name: "Search targets" });
  await expect(targets).toContainText("ferretería · San Martín · 5 km");
  await expect(targets).toContainText("San Martín, Mendoza, Argentina");
  await expect(zone).toHaveValue("");
  await expect(name).toHaveCount(0);
  await page.screenshot({ path: screenshot("target-with-radius") });

  await page
    .getByRole("button", {
      name: "Remove ferretería in San Martín within 5 km",
    })
    .click();
  await expect(targets).not.toContainText("ferretería");
});

test("fits the businesses page on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/businesses");
  await expect(
    page.getByRole("list", { name: "Search targets" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "New target" }).click();
  await expect(
    page.getByRole("form", { name: "Add a search target" }),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

/** How much wider than the screen the page is. */
const overflowOf = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );

test("fits the templates page on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/settings/templates");
  const preview = page.getByRole("button", { name: "Preview First message" });
  await expect(preview).toBeVisible();
  expect(await overflowOf(page)).toBe(0);

  await preview.click();
  await expect(page.getByRole("dialog")).toContainText("Preview of");
  expect(await overflowOf(page)).toBe(0);
});

test("fits the setup page on a phone, loading and loaded", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  // The data never arrives: the loading state stays on screen.
  await page.route("**/api/trpc/**", () => {});
  await page.goto("/welcome");
  await expect(page.getByText("Finish setup")).toBeVisible();
  await expect(page.getByText("Loading services")).toBeAttached();
  expect(await overflowOf(page)).toBe(0);

  await page.unroute("**/api/trpc/**");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Find businesses" }),
  ).toBeVisible();
  expect(await overflowOf(page)).toBe(0);

  // Demo mode saves no keys, so the setup lets anyone through.
  await expect(page.getByText(/[A-Z0-9]+_[A-Z0-9_]+/)).toHaveCount(0);
  await page.getByRole("button", { name: "Go to the panel" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("says why keys cannot be saved in demo mode", async ({ page }) => {
  await page.goto("/settings/services");
  await expect(
    page.getByText(/Demo mode uses sample data and fake services/),
  ).toBeVisible();
  // A password input has no role to find it by.
  await expect(
    page.getByLabel("Anthropic API key", { exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Set Anthropic API key" }),
  ).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Clerk" })).toHaveCount(0);
  await expect(page.getByText(/[A-Z0-9]+_[A-Z0-9_]+/)).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 740 });
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("chooses templates, follows up and resumes in demo mode", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await test.step("choose an approved template", async () => {
    await page.goto("/settings/templates");
    // Its "Preview" button also ends with the purpose.
    const first = page.getByRole("button", {
      name: /(?<!Preview )First message$/,
    });
    await first.click();
    // Only approved ones are offered; the others are just listed.
    await expect(page.getByRole("option", { name: /Promo/ })).toHaveCount(0);
    await page
      .getByRole("option", { name: "Presentacion corta (Español AR)" })
      .click();
    await expect(first).toBeEnabled();
    await expect(page.getByText("Promo (Español AR)")).toBeVisible();
    await expect(page.getByText("In use: First message")).toBeVisible();
    await page.reload();
    await expect(first).toContainText("Presentacion corta (Español AR)");
  });

  await test.step("preview the one in use", async () => {
    await page.getByRole("button", { name: "Preview First message" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(
      "Preview of Presentacion corta (Español AR)",
    );
    await expect(dialog).toContainText("Soy Zoe, de Impulza.");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  await test.step("write a new template", async () => {
    await page.getByRole("button", { name: "New template" }).click();
    const dialog = page.getByRole("dialog", { name: "New template" });
    // Playwright's name match would also take "Example business name".
    const name = dialog.getByRole("textbox", { name: "Name", exact: true });
    const body = dialog.getByRole("textbox", { name: "Body" });
    await name.fill("Presentación corta");
    await body.fill("Hola, {{1}}. ¿Charlamos?");
    await dialog.getByRole("button", { name: "Send for review" }).click();
    await expect(dialog.getByRole("alert")).toContainText("example");

    // A click outside does not throw the text away.
    await page.mouse.click(5, 5);
    await expect(name).toHaveValue("Presentación corta");

    await dialog
      .getByRole("textbox", { name: "Example business name" })
      .fill("Panadería Sol");
    await dialog.getByRole("button", { name: "Send for review" }).click();
    // Refused by the server: the name is taken.
    await expect(dialog.getByRole("alert")).toContainText("already one");
    await expect(body).toHaveValue("Hola, {{1}}. ¿Charlamos?");

    await name.fill("Impulza  prueba nueva");
    await pick(
      page,
      dialog.getByRole("button", { name: /Language$/ }),
      "English US",
    );
    await dialog.getByRole("button", { name: "Send for review" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Prueba nueva (English US)")).toBeVisible();
  });

  await test.step("follow up with a business that never replied", async () => {
    await page.goto("/settings");
    await expect(page.getByLabel(/^Daily cap/)).toBeVisible();
    const paused = page.getByText("Paused", { exact: true });
    if (await paused.isVisible()) await paused.click();
    await expect(page.getByText("Sending enabled")).toBeVisible();
    await page
      .getByText("Follow up with businesses that never replied")
      .click();
    await page.getByLabel(/^Daily cap/).fill("50");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
    await page.getByRole("button", { name: "Send today's messages" }).click();
    await expect(page.getByText(/Followed up [1-9]\d*\./)).toBeVisible();
    // Ferretería El Tornillo, contacted four days ago.
    await page.goto("/businesses/demo-biz-4");
    await expect(page.getByText(/· Follow-up/)).toBeVisible();
  });

  await test.step("resume a chat the client left", async () => {
    // Taller Ruta 9, silent for three days.
    await page.goto("/businesses/demo-biz-7");
    await page.getByRole("button", { name: "Resume chat" }).click();
    await expect(
      page.getByText("Already sent. Waiting for the client to write."),
    ).toBeVisible();
    await expect(page.getByText(/· Resume/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Resume chat" }),
    ).toBeDisabled();
  });

  expect(errors).toEqual([]);
});
