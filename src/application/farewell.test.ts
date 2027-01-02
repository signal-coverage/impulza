import { describe, expect, it, vi } from "vitest";
import { createFakeMessenger } from "@/src/adapters/memory/fakes";
import { sendFarewell, sendToBusiness } from "@/src/application/outbox";
import {
  business,
  hoursAgo,
  inbound,
  message,
  outreach,
} from "@/src/application/testFixtures";
import { farewellMessage } from "@/src/domain/farewell";
import type { Settings } from "@/src/domain/types";

const phone = "+5491123456789";
const env = { appUrl: "https://impulza.example" };

function setup(
  settings: Partial<Settings> = {},
  messenger = createFakeMessenger(),
) {
  const deps = {
    ...outreach(
      {
        businesses: [business("b1", { state: "OPTED_OUT" })],
        optOuts: [{ phone, createdAt: hoursAgo(1) }],
        messages: [{ ...inbound("b1", hoursAgo(1)), id: "in1" }],
        settings,
      },
      messenger,
    ),
    env,
  };
  const b1 = async () => (await deps.store.getBusiness("b1"))!;
  const out = () => deps.store.listMessages({ direction: "OUT" });
  return { deps, b1, out };
}

describe("sendFarewell", () => {
  it("sends the fixed message to the number that just opted out", async () => {
    const { deps, out } = setup();
    await sendFarewell(deps, "b1");
    expect(deps.messenger.sent).toMatchObject([
      { to: phone, body: farewellMessage(env.appUrl) },
    ]);
    expect(await out()).toMatchObject([{ author: "SYSTEM", status: "SENT" }]);
  });

  it("is said once, also by two calls at the same time", async () => {
    const { deps } = setup();
    await Promise.all([sendFarewell(deps, "b1"), sendFarewell(deps, "b1")]);
    await sendFarewell(deps, "b1");
    expect(deps.messenger.sent).toHaveLength(1);
  });

  it("sends nothing while paused", async () => {
    const { deps } = setup({ paused: true });
    await sendFarewell(deps, "b1");
    expect(deps.messenger.sent).toEqual([]);
  });

  it("goes to the test recipient when there is one", async () => {
    const { deps, out } = setup({ testRecipient: "+5491100000000" });
    await sendFarewell(deps, "b1");
    expect(deps.messenger.sent).toMatchObject([{ to: "+5491100000000" }]);
    expect(await out()).toMatchObject([{ test: true }]);
  });

  it("never breaks the caller when the send fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const messenger = createFakeMessenger();
    messenger.sendText = async () => {
      throw new Error("timeout");
    };
    const { deps } = setup({}, messenger);
    await expect(sendFarewell(deps, "b1")).resolves.toBeUndefined();
    vi.restoreAllMocks();
  });
});

describe("writing to a number that opted out", () => {
  const text = { kind: "TEXT" as const, body: "¡Hola!" };

  it("lets Zoe answer the message the client wrote", async () => {
    const { deps, b1 } = setup();
    const result = await sendToBusiness(
      deps,
      await b1(),
      { ...text, replyTo: "in1" },
      "AGENT",
    );
    expect(result).toMatchObject({ ok: true });
  });

  it.each([
    ["with no message to answer", {}, "AGENT"],
    ["from the owner", { replyTo: "in1" }, "OWNER"],
    ["from the system", { replyTo: "in1" }, "SYSTEM"],
    ["answering an older message", { replyTo: "old" }, "AGENT"],
  ] as const)("refuses a text %s", async (_, extra, author) => {
    const { deps, b1 } = setup();
    await deps.store.insertMessage(
      message("b1", {
        direction: "IN",
        author: "CLIENT",
        kind: "TEXT",
        createdAt: hoursAgo(2),
      }),
    );
    const result = await sendToBusiness(
      deps,
      await b1(),
      { ...text, ...extra },
      author,
    );
    expect(result).toEqual({ ok: false, reason: "OPTED_OUT" });
    expect(deps.messenger.sent).toEqual([]);
  });

  it.each(["FIRST", "FOLLOW_UP", "RESUME"] as const)(
    "never sends a %s template again",
    async (purpose) => {
      const { deps, b1 } = setup({ followUpEnabled: true });
      const result = await sendToBusiness(
        deps,
        await b1(),
        { kind: "TEMPLATE", purpose, params: ["La Espiga"] },
        "AGENT",
      );
      expect(result).toEqual({ ok: false, reason: "OPTED_OUT" });
    },
  );
});
