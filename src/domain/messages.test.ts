import { describe, expect, it } from "vitest";
import {
  firstMessageParams,
  renderFirstMessage,
} from "@/src/domain/messages";

describe("renderFirstMessage", () => {
  it("fills the approved template", () => {
    expect(renderFirstMessage(["La Espiga", "Vimos algo."])).toBe(
      "Hola, La Espiga. Somos Que te vean y este es un mensaje publicitario. Vimos algo. Si le interesa, le preparamos una muestra sin compromiso. Para no recibir más mensajes, responda BAJA.",
    );
  });
});

const findings = ["Carga lento.", "No usa HTTPS", "Botones chicos", "Cuarto"];

describe("firstMessageParams", () => {
  it("passes the business name as the first parameter", () => {
    const [name] = firstMessageParams({
      name: "Panadería\nLa  Espiga",
      offer: "LANDING",
      findings: [],
    });
    expect(name).toBe("Panadería La Espiga");
  });

  it("mentions at most three of the given findings for a redesign", () => {
    const [, detail] = firstMessageParams({
      name: "X",
      offer: "REDESIGN",
      findings,
    });
    expect(detail).toContain("Carga lento; No usa HTTPS; Botones chicos.");
    expect(detail).not.toContain("Cuarto");
  });

  it("mentions no finding for a landing page", () => {
    const [, detail] = firstMessageParams({
      name: "X",
      offer: "LANDING",
      findings,
    });
    for (const finding of findings) expect(detail).not.toContain(finding);
    expect(detail).toContain("página web");
  });

  it("invents no problem for a redesign without findings", () => {
    const [, detail] = firstMessageParams({
      name: "X",
      offer: "REDESIGN",
      findings: [],
    });
    expect(detail).toBe("Podemos prepararle una nueva versión de su sitio web.");
  });
});
