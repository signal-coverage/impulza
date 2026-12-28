import { describe, expect, it } from "vitest";
import { isOptOutText } from "@/src/domain/optOut";
import {
  answersNoToEmail,
  awaitingEmail,
  declinesEmail,
  EMAIL_QUESTION,
  emailGiven,
  emailWasAsked,
  isEmail,
} from "@/src/domain/payerEmail";
import type { Message } from "@/src/domain/types";

let seq = 0;
const message = (overrides: Partial<Message>): Message => ({
  id: `m${++seq}`,
  businessId: "b1",
  direction: "IN",
  author: "CLIENT",
  kind: "TEXT",
  body: "hola",
  externalId: null,
  status: "RECEIVED",
  createdAt: new Date(seq * 1000),
  ...overrides,
});
const ours = (body: string, overrides: Partial<Message> = {}) =>
  message({
    direction: "OUT",
    author: "AGENT",
    status: "SENT",
    body,
    ...overrides,
  });
const theirs = (body: string) => message({ body });

const question = () => ours(EMAIL_QUESTION);

describe("isEmail", () => {
  it.each([
    "ana@example.com",
    "ana.perez+web@correo.com.ar",
    "a_b-c%d@sub-domain.example.org",
  ])("accepts %s", (value) => {
    expect(isEmail(value)).toBe(true);
  });

  it.each([
    "ana",
    "ana@",
    "@example.com",
    "ana@localhost",
    "ana@@example.com",
    "ana perez@example.com",
    ".ana@example.com",
    "ana.@example.com",
    "an..a@example.com",
    "ana@example..com",
    "ana@-example.com",
    "ana@example.c",
    "ana@10.0.0.1",
    "ana@example.com\nBcc: x@example.com",
    "<script>@example.com",
    `${"a".repeat(65)}@example.com`,
    `ana@${"b".repeat(250)}.com`,
  ])("refuses %j", (value) => {
    expect(isEmail(value)).toBe(false);
  });
});

describe("the question", () => {
  it("is in voseo, signed, and says how to go on without one", () => {
    expect(EMAIL_QUESTION).toMatch(/compartís/);
    expect(EMAIL_QUESTION).toContain("sin mail");
    expect(EMAIL_QUESTION).toContain("Zoe, de Impulza");
    // Nothing that an incoming message could take as an opt-out.
    expect(isOptOutText(EMAIL_QUESTION)).toBe(false);
  });

  it("counts as asked unless it failed to leave", () => {
    expect(emailWasAsked([])).toBe(false);
    expect(emailWasAsked([ours(EMAIL_QUESTION, { status: "FAILED" })])).toBe(
      false,
    );
    // A preview link may follow it in the same message.
    expect(emailWasAsked([ours(`${EMAIL_QUESTION}\nhttps://x/p/1`)])).toBe(
      true,
    );
  });

  it("is not what a client wrote", () => {
    expect(emailWasAsked([theirs(EMAIL_QUESTION)])).toBe(false);
  });

  it("is being answered while it is the last thing we said", () => {
    expect(awaitingEmail([question(), theirs("un momento")])).toBe(true);
    expect(awaitingEmail([question(), ours("Acá va el link")])).toBe(false);
    expect(awaitingEmail([theirs("hola")])).toBe(false);
  });
});

describe("emailGiven", () => {
  it.each([
    ["ana@example.com", "ana@example.com"],
    ["Es ana@example.com.", "ana@example.com"],
    ["mi mail: <Ana.Perez@Example.com>, gracias", "Ana.Perez@Example.com"],
    ["mailto:ana@example.com", "ana@example.com"],
    ["era vieja@example.com, ahora ana@example.com", "ana@example.com"],
  ])("reads it from %j", (body, expected) => {
    expect(emailGiven([question(), theirs(body)])).toBe(expected);
  });

  it("takes the latest one sent", () => {
    const messages = [
      question(),
      theirs("vieja@example.com"),
      theirs("perdón, es ana@example.com"),
      theirs("gracias"),
    ];
    expect(emailGiven(messages)).toBe("ana@example.com");
  });

  it("finds none in what is not an address", () => {
    expect(
      emailGiven([question(), theirs("no tengo, ana arroba x")]),
    ).toBeNull();
  });

  // An address dictated for the website is not one given for the payment.
  it("ignores what was written before asking, and our own words", () => {
    const messages = [
      theirs("poné contacto@negocio.com.ar en la página"),
      question(),
      ours("zoe@impulza.example"),
    ];
    expect(emailGiven(messages)).toBeNull();
    expect(emailGiven([theirs("ana@example.com")])).toBeNull();
  });
});

describe("saying no", () => {
  it.each([
    "sin mail",
    "Sin email.",
    "no",
    "No, gracias",
    "prefiero no",
    "no tengo mail",
  ])("takes %j as not giving one", (body) => {
    expect(declinesEmail(body)).toBe(true);
  });

  it.each(["baja", "no me escriban más", "no quiero la web"])(
    "does not take %j as only that",
    (body) => {
      expect(declinesEmail(body)).toBe(false);
    },
  );

  // "no" alone usually opts out: here it answers our question.
  it.each(["no", "No gracias"])("reads %j as the answer to it", (body) => {
    expect(answersNoToEmail(body, [theirs("dale"), question()])).toBe(true);
  });

  it("does not when the question is not what is being answered", () => {
    expect(answersNoToEmail("no", [theirs("dale")])).toBe(false);
    expect(answersNoToEmail("no", [question(), ours("Acá va el link")])).toBe(
      false,
    );
  });

  it("opts out on the second no", () => {
    expect(answersNoToEmail("no", [question(), theirs("no")])).toBe(false);
  });

  it("leaves every other opt-out as it is", () => {
    expect(answersNoToEmail("baja", [question()])).toBe(false);
    expect(answersNoToEmail("no me interesa", [question()])).toBe(false);
  });
});
