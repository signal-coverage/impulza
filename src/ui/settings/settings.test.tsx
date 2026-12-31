import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ServiceList } from "@/src/ui/settings/ServiceList";

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

describe("ServiceList", () => {
  const html = renderToStaticMarkup(
    <ServiceList
      blocked={null}
      services={[
        {
          name: "Google Places",
          enables: "",
          purpose: "Finds businesses.",
          configured: true,
          variables: [{ name: "GOOGLE_PLACES_API_KEY", set: true }],
          optional: [],
        },
        {
          name: "Mercado Pago",
          enables: "",
          purpose: "Takes the payments.",
          configured: false,
          variables: [
            { name: "MERCADOPAGO_ACCESS_TOKEN", set: true },
            { name: "MERCADOPAGO_WEBHOOK_SECRET", set: false },
          ],
          optional: [{ name: "MERCADOPAGO_PAYER_EMAIL", set: false }],
        },
      ]}
    />,
  );

  it("gives each service its own row", () => {
    expect(html.match(/<li[^>]*data-service/g)).toHaveLength(2);
  });

  it("shows the state and which variables are missing", () => {
    const [, places, payments] = html.split("data-service");
    expect(textOf(places)).toContain("Configured");
    expect(textOf(places)).toContain("GOOGLE_PLACES_API_KEY Set");
    expect(textOf(payments)).toContain("Not configured");
    expect(textOf(payments)).toContain("MERCADOPAGO_WEBHOOK_SECRET Missing");
    expect(textOf(payments)).toContain(
      "Optional MERCADOPAGO_PAYER_EMAIL Not set",
    );
  });

  // These are of the deployment: serviceKeys.test.tsx has the app's.
  it("has nothing to type or press without keys the app sets", () => {
    expect(html).not.toMatch(/<(input|textarea|select|button)\b/);
  });
});
