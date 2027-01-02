import { describe, expect, it } from "vitest";
import { farewellMessage, isFarewell } from "@/src/domain/farewell";

describe("the farewell to a client who opts out", () => {
  it("thanks them, leaves the door open and gives the website", () => {
    expect(farewellMessage("https://impulza.example/")).toBe(
      "¡Gracias por tu tiempo! No te vamos a escribir más. Podés volver a escribirnos cuando quieras.\nPara más información, entrá a https://impulza.example\nZoe, de Impulza",
    );
  });

  it("has no link line without a website", () => {
    expect(farewellMessage(undefined)).toBe(
      "¡Gracias por tu tiempo! No te vamos a escribir más. Podés volver a escribirnos cuando quieras.\nZoe, de Impulza",
    );
  });

  it("is recognised in the chat history", () => {
    expect(isFarewell(farewellMessage("https://impulza.example"))).toBe(true);
    expect(isFarewell("¡Gracias por tu pago!")).toBe(false);
  });
});
