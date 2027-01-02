import { expect, test, type Page } from "@playwright/test";

// The public website: what Meta reviews, and what a crawler without cookies gets.

for (const [path, heading] of [
  ["/", "Dale impulso a tu negocio"],
  ["/privacy", "Política de privacidad"],
]) {
  test(`serves ${path} to a visitor without cookies`, async ({ request }) => {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["set-cookie"]).toBeUndefined();
    const html = await response.text();
    // A headline may be split in lines: read it without the markup.
    expect(html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ")).toContain(
      heading,
    );
    expect(html).toContain('<html lang="es-AR"');
    expect(html).toContain('<meta name="robots" content="index, follow"');
    expect(html).not.toMatch(/clerk/i);
  });
}

test("keeps crawlers out of the panel and the client links", async ({
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Allow: /\n");
  for (const path of ["/dashboard", "/businesses", "/d/"]) {
    expect(robots).toContain(`Disallow: ${path}\n`);
  }
  // Previews carry a noindex header, which only works if they can be read.
  expect(robots).not.toContain("Disallow: /p/");
});

test("walks from the landing page to the policy, with no way into the panel", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");

  await test.step("the example changes with the trade", async () => {
    const figure = page.getByRole("figure");
    await expect(figure.getByText("Facturas")).toBeVisible();
    await figure.locator("label", { hasText: "Florería" }).click();
    await expect(figure.getByText("Ramos")).toBeVisible();
    await expect(figure.getByText("Facturas")).toBeHidden();
  });

  await test.step("no link leads into the app", async () => {
    await expect(
      page.locator('a[href^="/dashboard"], a[href^="/sign-"]'),
    ).toHaveCount(0);
  });

  await test.step("reach the data deletion instructions", async () => {
    await page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Cómo borrar tus datos" })
      .click();
    await expect(page).toHaveURL(/\/privacy#data-deletion$/);
    await expect(
      page.getByRole("heading", { name: "Cómo borrar tus datos" }),
    ).toBeInViewport();
  });

  await test.step("the panel still opens by its address", async () => {
    await page.goto("/dashboard");
    await expect(page.getByRole("link", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  expect(errors).toEqual([]);
});

test("fits a phone without scrolling sideways", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Measured with things still waiting to slide in from the side.
    if (path === "/") {
      await expect(
        page.locator('[data-reveal-state="waiting"]').first(),
      ).toBeAttached();
    }
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, path).toBe(0);
  }
});

test("serves the brand icons to a visitor without cookies", async ({
  request,
}) => {
  for (const path of ["/favicon.ico", "/icon.svg", "/apple-icon.png"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(200);
  }
});

test("lands each menu link on its section, in the order of the page", async ({
  page,
}) => {
  await page.goto("/");
  const links = page
    .getByRole("navigation", { name: "Principal" })
    .locator('a[href^="/#"]');
  const header = (await page.locator(".site-header").boundingBox())!.height;
  const offsets: number[] = [];

  for (const link of await links.all()) {
    const id = (await link.getAttribute("href"))!.slice(2);
    const section = page.locator(`#${id}`);
    await link.click();
    // The section starts right under the sticky header.
    await expect
      .poll(async () =>
        Math.abs((await section.boundingBox())!.y - header).toFixed(0),
      )
      .toMatch(/^[0-4]$/);
    await expect(link).toHaveAttribute("aria-current", "location");
    offsets.push(await page.evaluate(() => window.scrollY));
  }
  expect(offsets).toHaveLength(3);
  expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
});

test("lands on a section when coming from another page", async ({ page }) => {
  await page.goto("/privacy");
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Valores" })
    .click();
  await expect(page).toHaveURL(/\/#values$/);
  await expect
    .poll(async () => (await page.locator("#values").boundingBox())!.y)
    .toBeLessThan(80);
});

const shiftOf = (element: Element) =>
  getComputedStyle(element).getPropertyValue("--shift");

test("moves as the page is scrolled", async ({ page }) => {
  await page.goto("/");
  const title = page.locator("#values h2");

  await test.step("what is still below waits, then arrives", async () => {
    await expect(title).toHaveAttribute("data-reveal-state", "waiting");
    await title.scrollIntoViewIfNeeded();
    await expect(title).toHaveAttribute("data-reveal-state", "shown");
  });

  await test.step("the strips go round by themselves", async () => {
    const strip = page.locator(".marquee-track").first();
    const position = () =>
      strip.evaluate((element) => getComputedStyle(element).translate);
    const before = await position();
    await expect.poll(position).not.toBe(before);
  });

  await test.step("the photos lag behind the page", async () => {
    await page.evaluate(() =>
      window.scrollTo({ top: 300, behavior: "instant" }),
    );
    await expect
      .poll(() => page.locator(".hero-drift").evaluate(shiftOf))
      // 0.35 of the 300 px scrolled, less the header above the photo.
      .toBe("83px");
  });
});

test("fits the menu to the section being read", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Principal" });
  await expect(menu.locator("[aria-current]")).toHaveCount(0);
  await page
    .locator("#how-it-works")
    .evaluate((section) => section.scrollIntoView({ behavior: "instant" }));
  await expect(menu.locator("[aria-current]")).toHaveText("Cómo funciona");
});

// What slides or wipes into view has its photo by the time it does.
for (const [device, viewport] of [
  ["a computer", { width: 1440, height: 900 }],
  ["a phone", { width: 360, height: 740 }],
] as const) {
  test(`has the photos before they are reached, on ${device}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(
      page.locator('[data-reveal-state="waiting"]').first(),
    ).toBeAttached();
    for (const selector of [
      'ol[aria-label="Pasos"] li:nth-child(3) img',
      'ol[aria-label="Pasos"] li:nth-child(4) img',
      'ul[aria-label="Fotos"] li:last-child img',
    ]) {
      const photo = page.locator(selector);
      // Just below the screen.
      await photo.evaluate((element) => {
        const row = element.closest(".step-shots, .marquee")!;
        const top = row.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({
          top: top - window.innerHeight - 50,
          behavior: "instant",
        });
      });
      await expect
        .poll(
          () =>
            photo.evaluate(
              (element: HTMLImageElement) =>
                element.complete && element.naturalWidth > 0,
            ),
          { timeout: 15_000, message: selector },
        )
        .toBe(true);
    }
  });
}

test("keeps the photos going under the pointer", async ({ page }) => {
  await page.goto("/");
  const track = (strip: string) => page.locator(`${strip} .marquee-track`);
  const stateOf = (element: Element) =>
    getComputedStyle(element).animationPlayState;

  await page.locator(".marquee:has(.tile)").hover();
  expect(await track(".marquee:has(.tile)").evaluate(stateOf)).toBe("running");
  await page.locator(".marquee-pauses").hover();
  expect(await track(".marquee-pauses").evaluate(stateOf)).toBe("paused");
});

/** Nothing on the page is hidden waiting for a scroll or a script. */
const expectAllVisible = async (page: Page) => {
  await expect(page.locator("[data-reveal-state]")).toHaveCount(0);
  const hidden = await page
    .locator("[data-reveal]")
    .evaluateAll(
      (elements) =>
        elements.filter((element) => getComputedStyle(element).opacity !== "1")
          .length,
    );
  expect(hidden).toBe(0);
  await expect(
    page.getByText("Cuando se acredita el pago, te mandamos"),
  ).toBeVisible();
};

test("stands still for a visitor who asked for less motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expectAllVisible(page);
  for (const selector of [".marquee-track", ".hero-image", ".seal-ring"]) {
    await expect(page.locator(selector).first()).toHaveCSS(
      "animation-name",
      "none",
    );
  }
});

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("shows the whole landing page", async ({ page }) => {
    await page.goto("/");
    await expectAllVisible(page);
    // The example chat changes with no script.
    const figure = page.getByRole("figure");
    await figure.locator("label", { hasText: "Florería" }).click();
    await expect(figure.getByText("Ramos")).toBeVisible();
  });
});
