import { describe, expect, it } from "vitest";
import { asksForDeletion, asksToStop } from "@/src/domain/deletionRequest";

describe("asksForDeletion", () => {
  it.each([
    // The words the privacy policy tells clients to send.
    "Quiero que borren mis datos",
    "quiero que BORREN MIS DATOS por favor.",
    "Borrá mis datos",
    "Elimina mi número",
    "eliminen mi información",
    "Solicito la supresión de mis datos personales",
    "Pido el borrado de mis datos",
    "mis datos, bórrenlos",
    "Hola. Quiero que borren mi conversación y todo",
    "borren mis datos, no quiero la página",
  ])("sees it in %j", (text) => {
    expect(asksForDeletion(text)).toBe(true);
  });

  it.each([
    "borrá la foto",
    "Eliminá ese servicio, por favor",
    "Te paso mis datos: Calle 123",
    "Borrá mi número de la página",
    "eliminá mi teléfono del sitio",
    "Mi número está en el borrador",
    "no me borres la muestra",
    "¿Qué hacen con mis datos?",
    "",
  ])("sees none in %j", (text) => {
    expect(asksForDeletion(text)).toBe(false);
  });
});

describe("asksToStop", () => {
  it.each([
    "Borren mis datos y no me escriban más",
    "no me manden mensajes, borren mis datos",
    "Dame de baja y borrá mis datos",
    "No quiero recibir más mensajes. Eliminen mi número",
    "no me contacten",
  ])("sees it inside %j", (text) => {
    expect(asksToStop(text)).toBe(true);
  });

  it.each(["Borren mis datos", "¿Me escriben mañana?", "no tengo web"])(
    "sees none in %j",
    (text) => {
      expect(asksToStop(text)).toBe(false);
    },
  );
});
