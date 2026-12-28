import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import PublicLayout, {
  metadata as layoutMetadata,
} from "@/app/(public)/layout";
import LandingPage from "@/app/(public)/page";
import PrivacyPage from "@/app/(public)/privacy/page";
import { PREVIEW_DAYS } from "@/src/application/createPreview";
import { isOptOutText } from "@/src/domain/optOut";
import { OPT_OUT_EXAMPLES } from "@/src/ui/site/PrivacyPolicy";

// The public pages work with no Clerk keys and no database: importing either
// Clerk or the container from them fails this file.
vi.mock("@clerk/nextjs", () => {
  throw new Error("a public page imported Clerk");
});
vi.mock("@clerk/nextjs/server", () => {
  throw new Error("a public page imported Clerk");
});
vi.mock("@/src/server/container", () => {
  throw new Error("a public page imported the container");
});

const render = (page: React.ReactNode) =>
  renderToStaticMarkup(<PublicLayout>{page}</PublicLayout>);
const landing = () => render(<LandingPage />);
const privacy = () => render(<PrivacyPage />);

const NO_CONTACT = {
  PUBLIC_LEGAL_NAME: "",
  PUBLIC_CONTACT_EMAIL: "",
  PUBLIC_ADDRESS: "",
};
const CONTACT = {
  PUBLIC_LEGAL_NAME: "Example Company",
  PUBLIC_CONTACT_EMAIL: "hello@example.com",
  PUBLIC_ADDRESS: "Example Street 123",
};
const stub = (values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values)) vi.stubEnv(name, value);
};

afterEach(() => vi.unstubAllEnvs());

describe.each([
  ["landing", landing],
  ["privacy policy", privacy],
])("the %s page", (_, page) => {
  it("leads to the privacy policy and the panel", () => {
    const html = page();
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/privacy#data-deletion"');
    expect(html).toContain('href="/dashboard"');
  });

  it("reads completely without contact details", () => {
    stub(NO_CONTACT);
    const html = page();
    expect(html).toContain(
      "respondé cualquiera de nuestros mensajes de WhatsApp",
    );
    expect(html).not.toContain("mailto:");
    expect(html).not.toContain("<dt");
    expect(html).not.toContain("undefined");
  });

  it("names who is responsible and how to reach them when set", () => {
    stub(CONTACT);
    const html = page();
    expect(html).toContain("Example Company");
    expect(html).toContain("Example Street 123");
    expect(html).toContain('href="mailto:hello@example.com"');
  });
});

describe("public metadata", () => {
  // The root layout hides everything from search engines by default.
  it("lets the public pages be indexed", () => {
    expect(layoutMetadata.robots).toEqual({ index: true, follow: true });
  });
});

describe("the privacy policy", () => {
  it("has a data deletion section reachable by its anchor", () => {
    expect(privacy()).toContain('id="data-deletion"');
  });

  // Deleting keeps the listing's id, so the search does not add it again.
  it("says everything that deleting keeps", () => {
    const [, section] = privacy().split('id="data-deletion"');
    const [deletion] = section.split('id="rights"');
    expect(deletion).toContain("lista de bajas");
    expect(deletion).toContain("identificador de la ficha de Google Maps");
    expect(deletion).toContain("contables o impositivas");
  });

  it("names Argentina's law and its control body", () => {
    const html = privacy();
    expect(html).toContain("25.326");
    expect(html).toContain("Agencia de Acceso a la Información Pública");
  });

  it("names the providers the code sends data to", () => {
    const html = privacy();
    for (const provider of [
      "Meta",
      "WhatsApp",
      "Anthropic",
      "Google",
      "Mercado Pago",
      "Vercel",
      "Neon",
      "Inngest",
      "Resend",
    ]) {
      expect(html).toContain(provider);
    }
    // Clerk only holds the owner's own sign-in.
    expect(html).not.toContain("Clerk");
  });

  it("only offers opt-out messages that really opt a number out", () => {
    const html = privacy();
    expect(OPT_OUT_EXAMPLES.length).toBeGreaterThan(0);
    for (const phrase of OPT_OUT_EXAMPLES) {
      expect(isOptOutText(phrase)).toBe(true);
      expect(html).toContain(phrase);
    }
  });

  it("gives the preview lifetime the product applies", () => {
    expect(privacy()).toContain(`${PREVIEW_DAYS} días`);
  });
});

describe("the landing page", () => {
  it("shows a sample that is labelled as one", () => {
    const html = landing();
    expect(html).toContain("Tu negocio");
    expect(html).toContain("Ejemplo");
  });
});
