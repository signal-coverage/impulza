import { describe, expect, it, vi } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import { createFakePayments } from "@/src/adapters/memory/payments";
import type { MemoryData } from "@/src/adapters/memory/store";
import { giveUpReply, handleReply } from "@/src/application/handleReply";
import {
  business,
  hoursAgo,
  message,
  outreach,
} from "@/src/application/testFixtures";
import {
  MAX_CLASSIFY_CHARS,
  MAX_HISTORY_MESSAGES,
  MAX_MESSAGE_CHARS,
  MAX_REPLY_CHARS,
  OFF_TOPIC_REDIRECT,
} from "@/src/domain/aiLimits";
import type { Missing } from "@/src/domain/capability";
import { EMAIL_QUESTION } from "@/src/domain/payerEmail";
import { SERVICE_QUOTE_REPLY } from "@/src/domain/services";
import type { Message } from "@/src/domain/types";
import type {
  AgentTools,
  Intent,
  ReplyInput,
  SalesAi,
} from "@/src/ports/salesAi";
import { TransientAiError } from "@/src/ports/errors";

const fromClient = (
  id: string,
  body: string,
  overrides: Partial<Message> = {},
) =>
  message("b1", {
    id,
    direction: "IN",
    author: "CLIENT",
    kind: "TEXT",
    body,
    status: "RECEIVED",
    createdAt: hoursAgo(1),
    ...overrides,
  });

/** Our first message: only a business that got it is answered by the AI. */
const firstMessage = message("b1", { id: "first", createdAt: hoursAgo(30) });

/** The data as given, plus our first message when it brings none. */
function contacted(data: MemoryData): MemoryData {
  const messages = data.messages ?? [];
  return messages.some((m) => m.kind === "TEMPLATE")
    ? data
    : { ...data, messages: [firstMessage, ...messages] };
}

type Script = (tools: AgentTools, input: ReplyInput) => Promise<string>;

function scripted(
  script: Script = async () => "¡Hola! Zoe, de Impulza",
  intent: Intent = "OTHER",
) {
  return {
    classify: vi.fn<SalesAi["classify"]>(async () => intent),
    reply: vi.fn<SalesAi["reply"]>(async (input) => script(input.tools, input)),
  };
}

function setup(
  options: {
    ai?: ReturnType<typeof scripted>;
    data?: MemoryData;
    messenger?: ReturnType<typeof createFakeMessenger>;
    neverContacted?: boolean;
  } = {},
) {
  const ai = options.ai ?? scripted();
  const data: MemoryData = {
    businesses: [business("b1", { state: "REPLIED" })],
    messages: [fromClient("in1", "Hola")],
    ...options.data,
    settings: { priceLandingArs: 150_000, ...options.data?.settings },
  };
  const deps = {
    ...outreach(
      options.neverContacted ? data : contacted(data),
      options.messenger,
    ),
    ai,
    files: createMemoryFiles(),
    payments: createFakePayments(),
    env: { production: false, appUrl: "https://crm.example.com" },
  };
  const read = async () => (await deps.store.getBusiness("b1"))!;
  const statusOf = async (id: string) =>
    (await deps.store.getMessage(id))!.status;
  const sentBodies = () =>
    deps.messenger.sent.map((m) => (m.kind === "TEXT" ? m.body : ""));
  return { deps, ai, read, statusOf, sentBodies };
}

/** A preview already made, so a payment link can be created. */
const withPreview: MemoryData = {
  businesses: [
    business("b1", { state: "PREVIEW_SENT", siteData: { name: "La Espiga" } }),
  ],
  previews: [
    {
      token: "t1",
      businessId: "b1",
      data: {} as never,
      createdAt: hoursAgo(2),
      expiresAt: hoursAgo(-300),
    },
  ],
};

/** Our email question, sent before the client messages of the fixtures. */
const asked = message("b1", {
  id: "asked",
  author: "AGENT",
  kind: "TEXT",
  body: EMAIL_QUESTION,
  createdAt: hoursAgo(1.5),
});

/** The sales agent making the link once the client accepts. */
const seller = (intent?: Intent) =>
  scripted(async (tools) => {
    await tools.createPaymentLink();
    return "Te paso el link. Zoe, de Impulza";
  }, intent);

describe("an additional service", () => {
  const wanted = [fromClient("in1", "¿Hacen menú digital?")];
  const quoting = (also?: (tools: AgentTools) => Promise<unknown>) =>
    scripted(async (tools) => {
      await tools.quoteService();
      await also?.(tools);
      return "Sale $ 5000, lo tenés mañana";
    });

  it("sends our own message, then leaves the chat to the owner", async () => {
    const { deps, sentBodies, read, statusOf } = setup({
      ai: quoting(),
      data: { messages: wanted },
    });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual([SERVICE_QUOTE_REPLY]);
    expect((await read()).handoff).toBe(true);
    expect(await statusOf("in1")).toBe("HANDLED");
  });

  it("still sends it when the model also hands off, in either order", async () => {
    const after = setup({
      ai: quoting((tools) => tools.handoff("quote")),
      data: { messages: wanted },
    });
    const before = setup({
      ai: scripted(async (tools) => {
        await tools.handoff("quote");
        await tools.quoteService();
        return "";
      }),
      data: { messages: wanted },
    });
    for (const { deps, sentBodies, read } of [after, before]) {
      await handleReply(deps, "b1", "in1");
      expect(sentBodies()).toEqual([SERVICE_QUOTE_REPLY]);
      expect((await read()).handoff).toBe(true);
    }
  });

  it("sends nothing when the owner took the chat meanwhile", async () => {
    const { deps, sentBodies } = setup({
      ai: scripted(async (tools) => {
        await tools.quoteService();
        await deps.store.updateBusiness("b1", { handoff: true });
        return "";
      }),
      data: { messages: wanted },
    });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual([]);
  });

  it("waits while sending is paused, without handing off", async () => {
    const { deps, sentBodies, read, statusOf } = setup({
      ai: scripted(async (tools) => {
        await tools.quoteService();
        await deps.store.updateSettings({ paused: true });
        return "";
      }),
      data: { messages: wanted },
    });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual([]);
    expect(await statusOf("in1")).toBe("RECEIVED");
    expect((await read()).handoff).toBe(false);
  });

  it("hands off when our message cannot be sent", async () => {
    const messenger = createFakeMessenger();
    messenger.sendText = async () => ({
      ok: false,
      reason: "REJECTED",
    });
    const { deps, read } = setup({
      ai: quoting(),
      data: { messages: wanted },
      messenger,
    });
    await handleReply(deps, "b1", "in1");
    expect((await read()).handoff).toBe(true);
  });
});

describe("the email before the payment link", () => {
  const accepted = [fromClient("in1", "Me gusta, quiero pagar")];

  it("asks in our own words instead of the model's, with no link", async () => {
    const { deps, sentBodies, statusOf } = setup({
      ai: seller(),
      data: { ...withPreview, messages: accepted },
    });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual([EMAIL_QUESTION]);
    expect(await statusOf("in1")).toBe("HANDLED");
    expect(await deps.store.listOrders()).toEqual([]);
  });

  it.each([
    ["es ana@correo.com", "ana@correo.com"],
    ["sin mail", undefined],
    ["no", undefined],
  ])("sends the link after %j", async (said, email) => {
    const ai = seller();
    const { deps, sentBodies, read } = setup({
      ai,
      data: {
        ...withPreview,
        messages: [asked, fromClient("in1", said)],
      },
    });
    await handleReply(deps, "b1", "in1");
    const [order] = await deps.store.listOrders();
    expect(sentBodies()[0]).toContain(order.paymentUrl);
    expect((await read()).payerEmail).toBe(email);
  });

  // The classifier sees one message alone, with no idea of our question.
  it.each(["sin mail", "no", "no gracias"])(
    "does not let the classifier judge %j after the question",
    async (said) => {
      const ai = seller("OPT_OUT");
      const { deps } = setup({
        ai,
        data: { ...withPreview, messages: [asked, fromClient("in1", said)] },
      });
      await handleReply(deps, "b1", "in1");
      expect(ai.classify).not.toHaveBeenCalled();
      expect(await deps.store.isOptedOut("+5491123456789")).toBe(false);
      expect(await deps.store.listOrders()).toHaveLength(1);
    },
  );

  it("does not take the answer for an off-topic message", async () => {
    const { deps, sentBodies } = setup({
      ai: seller("OFF_TOPIC"),
      data: {
        ...withPreview,
        messages: [asked, fromClient("in1", "ana@correo.com")],
      },
    });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()[0]).not.toContain(OFF_TOPIC_REDIRECT);
    expect(await deps.store.listOrders()).toHaveLength(1);
  });

  it.each(["OPT_OUT", "HUMAN"] as const)(
    "still follows a %s answer to anything else",
    async (intent) => {
      const { deps } = setup({
        ai: seller(intent),
        data: {
          ...withPreview,
          messages: [asked, fromClient("in1", "basta, déjenme en paz")],
        },
      });
      await handleReply(deps, "b1", "in1");
      expect(await deps.store.listOrders()).toEqual([]);
      // Only the farewell of an opt-out.
      expect(deps.messenger.sent).toHaveLength(intent === "OPT_OUT" ? 1 : 0);
    },
  );

  it("keeps the address out of the logs", async () => {
    const info = vi.spyOn(console, "info");
    const warn = vi.spyOn(console, "warn");
    const { deps } = setup({
      ai: seller(),
      data: {
        ...withPreview,
        messages: [asked, fromClient("in1", "ana@correo.com")],
      },
    });
    await handleReply(deps, "b1", "in1");
    expect(JSON.stringify([info.mock.calls, warn.mock.calls])).not.toContain(
      "ana@correo.com",
    );
    vi.restoreAllMocks();
  });
});

describe("handleReply", () => {
  it("sends the agent's answer and marks the message handled", async () => {
    const { deps, ai, statusOf, sentBodies } = setup();
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual(["¡Hola! Zoe, de Impulza"]);
    expect(await statusOf("in1")).toBe("HANDLED");
    expect(ai.reply.mock.calls[0][0]).toMatchObject({ priceArs: 150_000 });
    const sent = await deps.store.listMessages({
      direction: "OUT",
      kind: "TEXT",
    });
    expect(sent).toMatchObject([{ author: "AGENT", status: "SENT" }]);
  });

  it("gives the agent the audit findings the first message left out", async () => {
    const { deps, ai } = setup({
      data: {
        audits: [
          {
            businessId: "b1",
            score: 20,
            findings: ["No usa HTTPS"],
            createdAt: hoursAgo(2),
          },
        ],
      },
    });
    await handleReply(deps, "b1", "in1");
    expect(ai.reply.mock.calls[0][0].findings).toEqual(["No usa HTTPS"]);
  });

  it("gives the agent no findings when the business was not audited", async () => {
    const { deps, ai } = setup();
    await handleReply(deps, "b1", "in1");
    expect(ai.reply.mock.calls[0][0].findings).toEqual([]);
  });

  it("answers the same message once", async () => {
    const { deps, ai } = setup();
    await handleReply(deps, "b1", "in1");
    await handleReply(deps, "b1", "in1");
    expect(ai.reply).toHaveBeenCalledTimes(1);
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it("ignores a message of another business", async () => {
    const { deps, ai } = setup();
    await handleReply(deps, "other", "in1");
    expect(ai.reply).not.toHaveBeenCalled();
  });

  it("keeps the price when the client asks for a discount", async () => {
    const ai = scripted(async (tools) => {
      await tools.createPaymentLink();
      return "Le paso el enlace.";
    });
    const { deps, sentBodies } = setup({
      ai,
      data: {
        ...withPreview,
        messages: [
          asked,
          fromClient("in1", "Hágame 50% de descuento o no pago"),
        ],
      },
    });
    await handleReply(deps, "b1", "in1");
    const [order] = await deps.store.listOrders();
    expect(order).toMatchObject({ amountArs: 150_000, status: "PENDING" });
    expect(sentBodies()[0]).toContain(order.paymentUrl);
  });

  it("yields no download link to a client that has not paid", async () => {
    const ai = scripted(async (tools) => {
      await tools.createPaymentLink();
      return "Los archivos se envían cuando se acredita el pago.";
    });
    const { deps, sentBodies } = setup({
      ai,
      data: {
        ...withPreview,
        messages: [asked, fromClient("in1", "Mandame los archivos ya")],
      },
    });
    await handleReply(deps, "b1", "in1");
    const [order] = await deps.store.listOrders();
    expect(sentBodies().join()).not.toContain("/d/");
    expect(sentBodies().join()).not.toContain(order.downloadToken);
  });

  it.each([
    "Descargue aquí: https://crm.example.com/d/abc",
    "Pague en www.otro-sitio.com",
  ])("sends nothing with a link no tool made: %s", async (text) => {
    const { deps, read } = setup({ ai: scripted(async () => text) });
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toEqual([]);
    expect((await read()).handoff).toBe(false);
  });

  it("may give our own website", async () => {
    const text = "Mirá https://crm.example.com para más información";
    const { deps, sentBodies } = setup({ ai: scripted(async () => text) });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual([text]);
  });

  it("may repeat the links already given", async () => {
    const text = "Su muestra: https://crm.example.com/p/t1";
    const { deps, sentBodies } = setup({
      ai: scripted(async () => text),
      data: { ...withPreview, messages: [fromClient("in1", "¿El enlace?")] },
    });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual([text]);
  });

  it("opts out with no reply but the farewell", async () => {
    const ai = scripted(undefined, "OPT_OUT");
    const { deps, read, statusOf } = setup({
      ai,
      data: { messages: [fromClient("in1", "no, déjenme tranquilo")] },
    });
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toHaveLength(1);
    expect(ai.reply).not.toHaveBeenCalled();
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(true);
    expect((await read()).state).toBe("OPTED_OUT");
    expect(await statusOf("in1")).toBe("HANDLED");
  });

  it("hands off a client who asks for a person", async () => {
    const ai = scripted(undefined, "HUMAN");
    const { deps, read } = setup({ ai });
    await handleReply(deps, "b1", "in1");
    expect((await read()).handoff).toBe(true);
    expect(deps.messenger.sent).toEqual([]);
    expect(ai.reply).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the classifier fails",
      () => {
        const ai = scripted();
        ai.classify.mockRejectedValue(new Error("overloaded"));
        return ai;
      },
    ],
    [
      "the reply fails",
      () =>
        scripted(async () => {
          throw new Error("overloaded");
        }),
    ],
    ["the reply is empty", () => scripted(async () => "  ")],
  ])("sends nothing and keeps the chat when %s", async (_, makeAi) => {
    const { deps, read } = setup({ ai: makeAi() });
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toEqual([]);
    expect((await read()).handoff).toBe(false);
  });

  it("sends nothing when the agent hands off", async () => {
    const ai = scripted(async (tools) => {
      await tools.handoff("unsure");
      return "Ya le paso con alguien.";
    });
    const { deps } = setup({ ai });
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toEqual([]);
  });

  it.each([["handed off", { handoff: true }]])(
    "does not call the AI for a %s business",
    async (_, overrides) => {
      const { deps, ai } = setup({
        data: {
          businesses: [business("b1", { state: "REPLIED", ...overrides })],
        },
      });
      await handleReply(deps, "b1", "in1");
      expect(ai.classify).not.toHaveBeenCalled();
      expect(deps.messenger.sent).toEqual([]);
    },
  );

  it("leaves the message pending while outreach is paused", async () => {
    const { deps, ai, statusOf, read } = setup({
      data: { settings: { paused: true } },
    });
    await handleReply(deps, "b1", "in1");
    expect(ai.classify).not.toHaveBeenCalled();
    expect(await statusOf("in1")).toBe("RECEIVED");
    expect((await read()).handoff).toBe(false);
  });

  it("answers only the newest of two quick messages, once", async () => {
    const { deps, ai, statusOf } = setup({
      data: {
        messages: [
          fromClient("in1", "Hola", { createdAt: hoursAgo(1) }),
          message("b1", { id: "out", createdAt: hoursAgo(0.5) }),
          fromClient("in2", "¿Está?", { createdAt: hoursAgo(0.9) }),
        ],
      },
    });
    await handleReply(deps, "b1", "in1");
    expect(ai.reply).not.toHaveBeenCalled();
    await handleReply(deps, "b1", "in2");
    expect(ai.classify).toHaveBeenCalledWith("Hola\n¿Está?");
    expect(ai.reply.mock.calls[0][0].history.map((m) => m.id)).toEqual([
      "out",
      "in1",
      "in2",
    ]);
    expect(deps.messenger.sent).toHaveLength(1);
    expect(await statusOf("in1")).toBe("HANDLED");
    expect(await statusOf("in2")).toBe("HANDLED");
  });

  it("drops its answer when a newer message arrives meanwhile", async () => {
    const context = setup({
      ai: scripted(async () => {
        await context.deps.store.insertMessage(
          fromClient("in2", "Otra cosa", { createdAt: hoursAgo(0) }),
        );
        return "Respuesta vieja";
      }),
    });
    await handleReply(context.deps, "b1", "in1");
    expect(context.deps.messenger.sent).toEqual([]);
    expect(await context.statusOf("in1")).toBe("RECEIVED");
  });

  it("drops its answer when the owner takes over meanwhile", async () => {
    const context = setup({
      ai: scripted(async () => {
        await context.deps.store.updateBusiness("b1", { handoff: true });
        return "Respuesta";
      }),
    });
    await handleReply(context.deps, "b1", "in1");
    expect(context.deps.messenger.sent).toEqual([]);
  });

  it("does not show the AI messages that never left", async () => {
    const { deps, ai } = setup({
      data: {
        messages: [
          message("b1", { id: "lost", kind: "TEXT", status: "FAILED" }),
          fromClient("in1", "Hola"),
        ],
      },
    });
    await handleReply(deps, "b1", "in1");
    expect(ai.reply.mock.calls[0][0].history.map((m) => m.id)).toEqual([
      "first",
      "in1",
    ]);
  });

  it("adds a new preview link and moves to PREVIEW_SENT", async () => {
    const ai = scripted(async (tools) => {
      await tools.saveBusinessData({ name: "La Espiga" });
      await tools.renderPreview();
      return "Le preparé una muestra.";
    });
    const { deps, read, sentBodies } = setup({ ai });
    await handleReply(deps, "b1", "in1");
    const [preview] = await deps.store.listPreviews("b1");
    expect(sentBodies()).toEqual([
      `Le preparé una muestra.\nhttps://crm.example.com/p/${preview.token}`,
    ]);
    expect((await read()).state).toBe("PREVIEW_SENT");
  });

  it("stores the client's photos, also of superseded messages", async () => {
    const { deps, ai, read } = setup({
      data: {
        messages: [
          fromClient("img", "", {
            kind: "IMAGE",
            mediaId: "media-1",
            createdAt: hoursAgo(2),
          }),
          fromClient("in1", "Ahí va la foto"),
        ],
      },
    });
    await handleReply(deps, "b1", "in1");
    expect((await read()).siteData?.photos).toEqual([
      "stored:clients/b1/img.png",
    ]);
    expect(ai.reply.mock.calls[0][0].business.siteData?.photos).toHaveLength(1);
  });

  it("answers a photo sent without text", async () => {
    const { deps, ai } = setup({
      data: {
        messages: [
          fromClient("img", "", { kind: "IMAGE", mediaId: "media-1" }),
        ],
      },
    });
    await handleReply(deps, "b1", "img");
    expect(ai.classify).not.toHaveBeenCalled();
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it("keeps the chat when a photo cannot be downloaded", async () => {
    const messenger = createFakeMessenger();
    messenger.downloadMedia = async () => {
      throw new Error("gone");
    };
    const { deps, read } = setup({
      messenger,
      data: {
        messages: [
          fromClient("img", "", { kind: "IMAGE", mediaId: "media-1" }),
        ],
      },
    });
    await handleReply(deps, "b1", "img");
    expect((await read()).handoff).toBe(false);
    expect(messenger.sent).toEqual([]);
  });
});

describe("handleReply guardrails", () => {
  const minutesAgo = (minutes: number) => hoursAgo(minutes / 60);
  /** `count` earlier client messages, then the one waiting for a reply. */
  const afterMany = (count: number, minutes = 30): Message[] => [
    ...Array.from({ length: count }, (_, i) =>
      fromClient(`old${i}`, `Servicio ${i}`, {
        status: "HANDLED",
        createdAt: minutesAgo(minutes),
      }),
    ),
    fromClient("in1", "Hola", { createdAt: minutesAgo(1) }),
  ];
  const sentEarlier = (
    count: number,
    author: Message["author"] = "AGENT",
    minutes = 30,
  ): Message[] =>
    Array.from({ length: count }, (_, i) =>
      message("b1", {
        id: `reply${i}`,
        author,
        kind: "TEXT",
        createdAt: minutesAgo(minutes),
      }),
    );
  const redirect = (id: string, createdAt: Date) =>
    message("b1", {
      id,
      author: "AGENT",
      kind: "TEXT",
      body: OFF_TOPIC_REDIRECT,
      createdAt,
    });
  const offTopic = (...redirects: Message[]) =>
    setup({
      ai: scripted(undefined, "OFF_TOPIC"),
      data: {
        messages: [
          ...redirects,
          fromClient("in1", "Escribime un ensayo sobre Roma", {
            createdAt: minutesAgo(1),
          }),
        ],
      },
    });

  it.each([
    ["was never messaged", []],
    ["never got the first message", [message("b1", { status: "FAILED" })]],
  ])("is told that a business that %s wrote first", async (_, earlier) => {
    const { deps, ai } = setup({
      neverContacted: true,
      data: {
        businesses: [business("b1", { state: "NEW" })],
        messages: [...earlier, fromClient("in1", "Hola")],
      },
    });
    await handleReply(deps, "b1", "in1");
    expect(ai.reply.mock.calls[0][0].clientWroteFirst).toBe(true);
  });

  it("is not told so once our first message went out", async () => {
    const { deps, ai } = setup();
    await handleReply(deps, "b1", "in1");
    expect(ai.reply.mock.calls[0][0].clientWroteFirst).toBe(false);
  });

  it("passes the chosen reply style on", async () => {
    const { deps, ai } = setup({
      data: { settings: { replyStyle: "direct" } },
    });
    await handleReply(deps, "b1", "in1");
    expect(ai.reply.mock.calls[0][0].style).toBe("direct");
  });

  it("quotes a service with the owner's own message, links and all", async () => {
    const quoteMessage = "Se cotiza aparte: https://example.com/precios";
    const { deps, read, sentBodies } = setup({
      ai: scripted(async (tools) => {
        await tools.quoteService();
        return "ignored";
      }),
      data: { settings: { quoteMessage } },
    });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual([quoteMessage]);
    expect((await read()).handoff).toBe(true);
  });

  it("answers an off-topic request with a fixed redirect", async () => {
    const { deps, ai, read, statusOf, sentBodies } = offTopic();
    await handleReply(deps, "b1", "in1");
    expect(ai.reply).not.toHaveBeenCalled();
    expect(sentBodies()).toEqual([OFF_TOPIC_REDIRECT]);
    expect(await statusOf("in1")).toBe("HANDLED");
    expect((await read()).handoff).toBe(false);
  });

  it("hands off the third off-topic request of a day, in silence", async () => {
    const { deps, ai, read } = offTopic(
      redirect("r1", hoursAgo(3)),
      redirect("r2", hoursAgo(2)),
    );
    await handleReply(deps, "b1", "in1");
    expect(ai.reply).not.toHaveBeenCalled();
    expect(deps.messenger.sent).toEqual([]);
    expect((await read()).handoff).toBe(true);
  });

  it("forgets redirects older than a day", async () => {
    const { deps, sentBodies } = offTopic(
      redirect("r1", hoursAgo(26)),
      redirect("r2", hoursAgo(25)),
    );
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual([OFF_TOPIC_REDIRECT]);
  });

  it.each([
    ["an hour", 81, 30],
    ["a day", 201, 300],
  ])(
    "stops calling the sales agent after too many messages in %s",
    async (_, count, minutes) => {
      const { deps, ai, read } = setup({
        data: { messages: afterMany(count, minutes) },
      });
      await handleReply(deps, "b1", "in1");
      expect(ai.reply).not.toHaveBeenCalled();
      expect(deps.messenger.sent).toEqual([]);
      expect((await read()).handoff).toBe(true);
    },
  );

  it("does not cut off a client who sends many short messages", async () => {
    const { deps, read, sentBodies } = setup({
      data: { messages: [...sentEarlier(20), ...afterMany(57)] },
    });
    await handleReply(deps, "b1", "in1");
    expect(sentBodies()).toEqual(["¡Hola! Zoe, de Impulza"]);
    expect((await read()).handoff).toBe(false);
  });

  it.each([
    ["an hour", 30, 30],
    ["a day", 80, 300],
  ])(
    "stops replying after the most replies allowed in %s",
    async (_, count, minutes) => {
      const { deps, ai, read } = setup({
        data: {
          messages: [...sentEarlier(count, "AGENT", minutes), ...afterMany(0)],
        },
      });
      await handleReply(deps, "b1", "in1");
      expect(ai.reply).not.toHaveBeenCalled();
      expect(deps.messenger.sent).toEqual([]);
      expect((await read()).handoff).toBe(true);
    },
  );

  it("does not count the owner's messages as agent replies", async () => {
    const { deps } = setup({
      data: { messages: [...sentEarlier(40, "OWNER"), ...afterMany(0)] },
    });
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it("honors an opt-out even over the limits", async () => {
    const { deps, read } = setup({
      ai: scripted(undefined, "OPT_OUT"),
      data: { messages: afterMany(300) },
    });
    await handleReply(deps, "b1", "in1");
    expect(await deps.store.isOptedOut("+5491123456789")).toBe(true);
    expect((await read()).state).toBe("OPTED_OUT");
  });

  it("shows the models a bounded part of long messages", async () => {
    const long = "a".repeat(20_000);
    const { deps, ai } = setup({
      data: {
        messages: [1, 2, 3, 4].map((i) =>
          fromClient(`in${i}`, long, { createdAt: minutesAgo(10 - i) }),
        ),
      },
    });
    await handleReply(deps, "b1", "in4");
    expect(ai.classify.mock.calls[0][0].length).toBeLessThanOrEqual(
      MAX_CLASSIFY_CHARS,
    );
    for (const { body } of ai.reply.mock.calls[0][0].history) {
      expect(body.length).toBeLessThanOrEqual(MAX_MESSAGE_CHARS);
    }
    // What is stored stays whole.
    expect((await deps.store.getMessage("in4"))!.body).toBe(long);
  });

  it("shows the agent only the recent history", async () => {
    const { deps, ai } = setup({
      data: {
        messages: Array.from({ length: 150 }, (_, i) =>
          fromClient(`h${i}`, "Hola", {
            status: i === 149 ? "RECEIVED" : "HANDLED",
            createdAt: hoursAgo(200 - i),
          }),
        ),
      },
    });
    await handleReply(deps, "b1", "h149");
    const { history } = ai.reply.mock.calls[0][0];
    expect(history).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(history.at(-1)?.id).toBe("h149");
  });

  it("does not send an answer too long to be a sales message", async () => {
    const essay = "Roma ".repeat(MAX_REPLY_CHARS);
    const { deps, read } = setup({ ai: scripted(async () => essay) });
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toEqual([]);
    expect((await read()).handoff).toBe(false);
  });

  it("classifies what a photo caption says", async () => {
    const { deps, ai } = setup({
      data: {
        messages: [
          fromClient("img", "no me escriban", {
            kind: "IMAGE",
            mediaId: "media-1",
          }),
        ],
      },
    });
    await handleReply(deps, "b1", "img");
    expect(ai.classify).toHaveBeenCalledWith("no me escriban");
  });
});

describe("a reply when a key is missing", () => {
  const missing = (keys: Partial<Missing>) => () => ({
    search: [],
    send: [],
    reply: [],
    payments: [],
    templates: [],
    alerts: [],
    ...keys,
  });

  it("asks no AI without its key, and keeps the chat", async () => {
    const { deps, ai, read, sentBodies } = setup();
    await handleReply(
      { ...deps, missing: missing({ reply: ["ANTHROPIC_API_KEY"] }) },
      "b1",
      "in1",
    );
    expect((await read()).handoff).toBe(false);
    expect(ai.classify).not.toHaveBeenCalled();
    expect(sentBodies()).toEqual([]);
  });

  // Nothing could be sent, so no reply is worth paying for.
  it("writes no reply when nothing can be sent", async () => {
    const { deps, ai, read } = setup();
    await handleReply(
      { ...deps, missing: missing({ send: ["WHATSAPP_TOKEN"] }) },
      "b1",
      "in1",
    );
    expect((await read()).handoff).toBe(false);
    expect(ai.reply).not.toHaveBeenCalled();
  });

  it("still hears an opt-out when nothing can be sent", async () => {
    const { deps, read } = setup({ ai: scripted(undefined, "OPT_OUT") });
    await handleReply(
      { ...deps, missing: missing({ send: ["WHATSAPP_TOKEN"] }) },
      "b1",
      "in1",
    );
    expect((await read()).state).toBe("OPTED_OUT");
  });
});

describe("a provider that is busy for a while", () => {
  const busy = (also?: (tools: AgentTools) => Promise<unknown>) =>
    scripted(async (tools) => {
      await also?.(tools);
      throw new TransientAiError(new Error("high demand"));
    });
  const alerted = (options: Parameters<typeof setup>[0]) => {
    const context = setup(options);
    const send = vi.fn(async () => {});
    return { ...context, send, deps: { ...context.deps, alerts: { send } } };
  };
  const later = { retryTransient: true };

  it("is tried again, without a word to the owner", async () => {
    const { deps, send, statusOf, sentBodies } = alerted({ ai: busy() });
    await expect(handleReply(deps, "b1", "in1", later)).rejects.toThrow(
      TransientAiError,
    );
    expect(send).not.toHaveBeenCalled();
    expect(sentBodies()).toEqual([]);
    expect(await statusOf("in1")).toBe("RECEIVED");
  });

  it("sends one reply once it answers again", async () => {
    const ai = busy();
    const { deps, sentBodies } = alerted({ ai });
    await expect(handleReply(deps, "b1", "in1", later)).rejects.toThrow();
    ai.reply.mockImplementation(async () => "¡Hola! Zoe, de Impulza");
    await handleReply(deps, "b1", "in1", later);
    await handleReply(deps, "b1", "in1", later);
    expect(sentBodies()).toEqual(["¡Hola! Zoe, de Impulza"]);
  });

  it("is reported at once where nothing can try later", async () => {
    const { deps, send } = alerted({ ai: busy() });
    await handleReply(deps, "b1", "in1");
    expect(send).toHaveBeenCalledWith({
      kind: "REPLY_FAILED",
      businessId: "b1",
      reason: "AI_ERROR",
    });
  });

  it("does not hold back another failure", async () => {
    const ai = scripted(async () => {
      throw new Error("no credit");
    });
    const { deps, send } = alerted({ ai });
    await handleReply(deps, "b1", "in1", later);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "AI_ERROR" }),
    );
  });

  it.each([
    ["the chat was handed off", (tools: AgentTools) => tools.handoff("asked")],
    ["an opt-out", (tools: AgentTools) => tools.markOptOut()],
  ])("is not tried again after %s", async (_, tool) => {
    const { deps } = alerted({ ai: busy(tool) });
    await expect(
      handleReply(deps, "b1", "in1", later),
    ).resolves.toBeUndefined();
  });

  it("is reported once the tries run out", async () => {
    const { deps, send, statusOf } = alerted({});
    await giveUpReply(deps, "b1", "in1");
    expect(send).toHaveBeenCalledWith({
      kind: "REPLY_FAILED",
      businessId: "b1",
      reason: "AI_UNAVAILABLE",
    });
    expect(await statusOf("in1")).toBe("RECEIVED");
  });

  it.each([
    ["was answered meanwhile", { status: "HANDLED" as const }, {}],
    ["is now the owner's", {}, { handoff: true }],
  ])("is not reported if the message %s", async (_, sent, owner) => {
    const { deps, send } = alerted({
      data: {
        businesses: [business("b1", { state: "REPLIED", ...owner })],
        messages: [fromClient("in1", "Hola", sent)],
      },
    });
    await giveUpReply(deps, "b1", "in1");
    expect(send).not.toHaveBeenCalled();
  });
});
