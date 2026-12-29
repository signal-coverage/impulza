import { expect, test } from "@playwright/test";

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
    expect(html).toContain(heading);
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
    await figure.getByText("Florería", { exact: true }).click();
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
    await expect(
      page.getByRole("link", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "page");
  });

  expect(errors).toEqual([]);
});

test("fits a phone without scrolling sideways", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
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

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });

  test("opens one step of the accordion at a time", async ({ page }) => {
    await page.goto("/");
    const first = page.getByText("Encontramos tu negocio en la ficha");
    const second = page.getByText("El nombre, lo que hacés, los horarios");
    await expect(first).toBeVisible();
    await expect(second).toBeHidden();

    await page.getByRole("heading", { name: "Le contás de tu negocio" }).click();
    await expect(second).toBeVisible();
    await expect(first).toBeHidden();
  });
});
