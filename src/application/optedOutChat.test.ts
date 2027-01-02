/** From the opt-out to the client writing again, through the real entry points. */
import { describe, expect, it, vi } from "vitest";
import { createMemoryFiles } from "@/src/adapters/memory/files";
import { createFakePayments } from "@/src/adapters/memory/payments";
import type { MemoryData } from "@/src/adapters/memory/store";
import { handleReply } from "@/src/application/handleReply";
import { receiveMessage } from "@/src/application/receiveMessage";
import { pendingReply } from "@/src/application/replyQueue";
import {
  business,
  hoursAgo,
  message,
  outreach,
} from "@/src/application/testFixtures";
import { farewellMessage } from "@/src/domain/farewell";
import type { AgentTools, Intent, SalesAi } from "@/src/ports/salesAi";

const phone = "+5491123456789";
const env = { production: false, appUrl: "https://impulza.example" };
const FAREWELL = farewellMessage(env.appUrl);

function setup(data: MemoryData = {}) {
  let intent: Intent = "OTHER";
  let script: (tools: AgentTools) => Promise<string> = async () =>
    "¡Hola! Zoe, de Impulza";
  const ai = {
    classify: vi.fn<SalesAi["classify"]>(async () => intent),
    reply: vi.fn<SalesAi["reply"]>(async ({ tools }) => script(tools)),
  };
  const deps = {
    ...outreach({
      businesses: [business("b1", { state: "REPLIED" })],
      messages: [message("b1", { createdAt: hoursAgo(30) })],
      ...data,
    }),
    ai,
    files: createMemoryFiles(),
    payments: createFakePayments(),
    env,
  };
  let count = 0;
  const write = async (body: string) => {
    count += 1;
    const received = await receiveMessage(deps, {
      from: phone.slice(1),
      externalId: `wamid.in.${count}`,
      kind: "TEXT",
      body,
    });
    if (received?.reply) {
      await handleReply(deps, received.businessId, received.messageId);
    }
    return received;
  };
  return {
    deps,
    ai,
    write,
    sent: () =>
      deps.messenger.sent.map((m) => (m.kind === "TEXT" ? m.body : "")),
    think: (next: Intent) => {
      intent = next;
    },
    act: (next: typeof script) => {
      script = next;
    },
    lead: async () => (await deps.store.findBusinessByPhone(phone))!,
  };
}

describe("opting out", () => {
  it("says goodbye after a keyword, and blocks the number", async () => {
    const { deps, write, sent, ai } = setup();
    await write("BAJA");
    expect(sent()).toEqual([FAREWELL]);
    expect(await deps.store.isOptedOut(phone)).toBe(true);
    expect(ai.classify).not.toHaveBeenCalled();
  });

  it("says goodbye when the classifier reads it", async () => {
    const { write, sent, think } = setup();
    think("OPT_OUT");
    await write("déjenme tranquilo");
    expect(sent()).toEqual([FAREWELL]);
  });

  it("says goodbye, and nothing else, when the agent marks it", async () => {
    const { write, sent, act } = setup();
    act(async (tools) => {
      await tools.markOptOut();
      return "Chau";
    });
    await write("no va más");
    expect(sent()).toEqual([FAREWELL]);
  });

  it("says goodbye to a number we did not know, and keeps its chat", async () => {
    const { write, sent, lead } = setup({ businesses: [], messages: [] });
    await write("no me interesa");
    expect(sent()).toEqual([FAREWELL]);
    expect((await lead()).state).toBe("OPTED_OUT");
  });

  it("says goodbye with a deletion request that also asks to stop", async () => {
    const { write, sent, lead } = setup();
    await write("Borren mis datos y no me escriban más");
    expect(sent()).toEqual([FAREWELL]);
    expect((await lead()).handoff).toBe(true);
  });

  it.each(["BAJA", "no"])("stays silent on a repeated %j", async (again) => {
    const { write, sent } = setup();
    await write("BAJA");
    await write(again);
    expect(sent()).toEqual([FAREWELL]);
  });

  it("says no goodbye to a number that opted out earlier", async () => {
    const { write, sent, think } = setup({
      optOuts: [{ phone, createdAt: hoursAgo(100) }],
    });
    think("OPT_OUT");
    await write("déjenme");
    expect(sent()).toEqual([]);
  });

  it("drops what was waiting for an answer", async () => {
    const { deps, write, sent } = setup({
      messages: [
        message("b1", { createdAt: hoursAgo(30) }),
        message("b1", {
          id: "waiting",
          direction: "IN",
          author: "CLIENT",
          kind: "TEXT",
          status: "RECEIVED",
          createdAt: hoursAgo(1),
        }),
      ],
    });
    await write("BAJA");
    await handleReply(deps, "b1", "waiting");
    expect(sent()).toEqual([FAREWELL]);
    expect((await deps.store.getMessage("waiting"))?.status).toBe("HANDLED");
  });
});

describe("a client who writes again after opting out", () => {
  it("is answered by Zoe, and stays blocked", async () => {
    const { deps, write, sent, ai } = setup();
    await write("BAJA");
    await write("Hola, al final me interesa");
    expect(sent()).toEqual([FAREWELL, "¡Hola! Zoe, de Impulza"]);
    expect(ai.classify).toHaveBeenCalledWith("Hola, al final me interesa");
    expect(await deps.store.isOptedOut(phone)).toBe(true);
    expect((await deps.store.findBusinessByPhone(phone))?.state).toBe(
      "OPTED_OUT",
    );
  });

  it("is answered when they were not in the list of businesses", async () => {
    const { write, sent } = setup({ businesses: [], messages: [] });
    await write("no");
    await write("Hola");
    expect(sent()).toEqual([FAREWELL, "¡Hola! Zoe, de Impulza"]);
  });

  it("does not drag an old unhandled BAJA into the new chat", async () => {
    const { write, ai } = setup({
      optOuts: [{ phone, createdAt: hoursAgo(100) }],
      messages: [
        message("b1", {
          direction: "IN",
          author: "CLIENT",
          kind: "TEXT",
          body: "BAJA",
          status: "RECEIVED",
          createdAt: hoursAgo(100),
        }),
      ],
    });
    await write("Hola");
    expect(ai.classify).toHaveBeenCalledWith("Hola");
  });

  it("can be picked up again if the job was never queued", async () => {
    const { deps, write } = setup();
    await write("BAJA");
    await receiveMessage(deps, {
      from: phone.slice(1),
      externalId: "wamid.later",
      kind: "TEXT",
      body: "Hola",
    });
    expect(await pendingReply(deps.store, "wamid.later")).not.toBeNull();
  });

  it("stays silent when they opt out again in other words", async () => {
    const { write, sent, think } = setup();
    await write("BAJA");
    think("OPT_OUT");
    await write("dejen de molestar");
    expect(sent()).toEqual([FAREWELL]);
  });

  it("sends nothing when the number is opted out during the turn", async () => {
    const { deps, write, sent, act } = setup();
    act(async () => {
      await deps.store.addOptOut({ phone, createdAt: hoursAgo(0) });
      return "¡Hola!";
    });
    await write("Hola");
    expect(sent()).toEqual([]);
  });

  it("gets no payment link: a paid site could not be delivered", async () => {
    const { deps, write, act, lead } = setup({
      businesses: [business("b1", { state: "PREVIEW_SENT" })],
      previews: [
        {
          token: "t1",
          businessId: "b1",
          data: {} as never,
          createdAt: hoursAgo(2),
          expiresAt: hoursAgo(-300),
        },
      ],
      optOuts: [{ phone, createdAt: hoursAgo(100) }],
    });
    vi.spyOn(console, "info").mockImplementation(() => {});
    act(async (tools) => {
      await tools.createPaymentLink();
      return "";
    });
    await write("quiero pagar");
    expect(await deps.store.listOrders()).toEqual([]);
    expect((await lead()).handoff).toBe(true);
    vi.restoreAllMocks();
  });
});
