/** A technical failure is told to the owner and leaves the chat to Zoe. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import { createFakePayments } from "@/src/adapters/memory/payments";
import { handleReply } from "@/src/application/handleReply";
import type { OwnerAlert, ReplyFailure } from "@/src/application/ownerAlerts";
import { enqueuePending } from "@/src/application/replyQueue";
import {
  business,
  hoursAgo,
  message,
  outreach,
} from "@/src/application/testFixtures";
import { MAX_REPLY_CHARS } from "@/src/domain/aiLimits";
import type { Missing } from "@/src/domain/capability";
import { NotConfiguredError } from "@/src/ports/errors";
import type { SalesAi } from "@/src/ports/salesAi";

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const fromClient = (id: string, body: string, hours = 1) =>
  message("b1", {
    id,
    direction: "IN",
    author: "CLIENT",
    kind: "TEXT",
    body,
    status: "RECEIVED",
    createdAt: hoursAgo(hours),
  });

const noKeys: Missing = {
  search: [],
  send: [],
  reply: [],
  payments: [],
  templates: [],
  alerts: [],
};

function setup(
  options: {
    reply?: SalesAi["reply"];
    messenger?: ReturnType<typeof createFakeMessenger>;
    missing?: Partial<Missing>;
  } = {},
) {
  const raised: OwnerAlert[] = [];
  const ai = {
    classify: vi.fn<SalesAi["classify"]>(async () => "OTHER"),
    reply: vi.fn<SalesAi["reply"]>(options.reply ?? (async () => "¡Hola!")),
  };
  const deps = {
    ...outreach(
      {
        businesses: [business("b1", { state: "REPLIED" })],
        messages: [
          message("b1", { createdAt: hoursAgo(30) }),
          fromClient("in1", "Hola"),
        ],
      },
      options.messenger,
    ),
    ai,
    files: createMemoryFiles(),
    payments: createFakePayments(),
    env: { production: false, appUrl: "https://crm.example.com" },
    alerts: {
      send: vi.fn(async (alert: OwnerAlert) => {
        raised.push(alert);
      }),
    },
    missing: () => ({ ...noKeys, ...options.missing }),
    jobs: {
      inboundMessage: vi.fn(async () => {}),
      deliverOrder: vi.fn(async () => {}),
    },
  };
  const handoff = async () => (await deps.store.getBusiness("b1"))!.handoff;
  const statusOf = async (id: string) =>
    (await deps.store.getMessage(id))!.status;
  return { deps, ai, raised, handoff, statusOf };
}

const failed = (reason: string) => ({
  kind: "REPLY_FAILED",
  businessId: "b1",
  reason,
});

const broken: SalesAi["reply"] = async () => {
  throw new Error("credit balance too low");
};

describe("a technical failure", () => {
  const unanswered: Array<[string, Parameters<typeof setup>[0], ReplyFailure]> =
    [
      ["the AI key is missing", { missing: { reply: ["K"] } }, "NO_AI_KEY"],
      [
        "the send keys are missing",
        { missing: { send: ["K"] } },
        "NO_SEND_KEY",
      ],
      ["the AI fails", { reply: broken }, "AI_ERROR"],
      ["the reply is empty", { reply: async () => "  " }, "BAD_REPLY"],
      [
        "the reply is too long",
        { reply: async () => "a".repeat(MAX_REPLY_CHARS + 1) },
        "BAD_REPLY",
      ],
      [
        "the reply has a link of its own",
        { reply: async () => "Mirá www.otro.com" },
        "BAD_REPLY",
      ],
    ];

  it.each(unanswered)(
    "emails the owner and keeps the chat when %s",
    async (_, options, reason) => {
      const { deps, raised, handoff, statusOf } = setup(options);
      await handleReply(deps, "b1", "in1");
      expect(deps.messenger.sent).toEqual([]);
      expect(raised).toEqual([failed(reason)]);
      expect(await handoff()).toBe(false);
      expect(await statusOf("in1")).toBe("RECEIVED");
    },
  );

  it("answers the next message together with the unanswered ones", async () => {
    const { deps, ai } = setup();
    ai.reply.mockImplementationOnce(broken);
    await handleReply(deps, "b1", "in1");
    await deps.store.insertMessage(fromClient("in2", "¿Estás?", 0));
    const [, , second] = await deps.store.listMessages({ businessId: "b1" });
    await handleReply(deps, "b1", second.id);
    expect(ai.classify).toHaveBeenLastCalledWith("Hola\n¿Estás?");
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it.each([
    [
      "WhatsApp refuses the reply",
      () => createFakeMessenger(() => ({ ok: false, reason: "REJECTED" })),
    ],
    [
      "WhatsApp is not configured",
      () =>
        createFakeMessenger(() => {
          throw new NotConfiguredError("WhatsApp Cloud API");
        }),
    ],
  ])("leaves the message waiting when %s", async (_, messenger) => {
    const { deps, raised, handoff, statusOf } = setup({
      messenger: messenger(),
    });
    await handleReply(deps, "b1", "in1");
    expect(raised).toEqual([failed("NOT_SENT")]);
    expect(await handoff()).toBe(false);
    expect(await statusOf("in1")).toBe("RECEIVED");
  });

  // It may have left: answering again could say it twice.
  it("does not answer again after a send nobody confirmed", async () => {
    const { deps, raised, handoff, statusOf } = setup({
      messenger: createFakeMessenger(() => {
        throw new Error("timeout");
      }),
    });
    await handleReply(deps, "b1", "in1");
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toHaveLength(1);
    expect(raised).toEqual([failed("NOT_SENT")]);
    expect(await handoff()).toBe(false);
    expect(await statusOf("in1")).toBe("HANDLED");
  });

  it("is retried once per recovery run, which queues nothing else", async () => {
    const { deps, handoff } = setup({ reply: broken });
    await handleReply(deps, "b1", "in1");
    await enqueuePending(deps);
    expect(deps.jobs.inboundMessage.mock.calls).toEqual([["b1", "in1"]]);
    await handleReply(deps, "b1", "in1");
    expect(deps.jobs.inboundMessage).toHaveBeenCalledTimes(1);
    expect(await handoff()).toBe(false);
  });

  it("still hands off a quoted service that the AI broke after", async () => {
    const { deps, handoff } = setup({
      reply: async ({ tools }) => {
        await tools.quoteService();
        throw new Error("overloaded");
      },
    });
    await handleReply(deps, "b1", "in1");
    expect(await handoff()).toBe(true);
  });

  it("sends nothing the model wrote after a tool failed", async () => {
    const { deps, raised, handoff } = setup({
      reply: async ({ tools }) => {
        await tools.saveBusinessData({ name: "La Espiga" });
        await tools.renderPreview();
        return "¡Listo, ya tenés tu muestra!";
      },
    });
    deps.store.insertPreview = async () => {
      throw new Error("database down");
    };
    await handleReply(deps, "b1", "in1");
    expect(deps.messenger.sent).toEqual([]);
    expect(raised).toEqual([failed("AI_ERROR")]);
    expect(await handoff()).toBe(false);
  });
});
