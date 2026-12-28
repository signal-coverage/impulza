import { describe, expect, it, vi } from "vitest";
import { createResendMailer } from "@/src/adapters/resend/client";

const config = {
  apiKey: "secret-key",
  from: "onboarding@resend.dev",
  to: "owner@example.com",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

function setup(response: () => Response = () => json({ id: "email-1" })) {
  const fetchFn = vi.fn<typeof fetch>(async () => response());
  return { fetchFn, mailer: createResendMailer(config, fetchFn) };
}

const headersOf = (fetchFn: ReturnType<typeof setup>["fetchFn"]) =>
  fetchFn.mock.calls[0][1]?.headers as Record<string, string>;

describe("Resend mailer", () => {
  it("posts a plain text email to the owner", async () => {
    const { mailer, fetchFn } = setup();
    await mailer.send({ subject: "Subject", text: "Body" });

    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(headersOf(fetchFn)).toEqual({
      Authorization: "Bearer secret-key",
      "Content-Type": "application/json",
      // Resend rejects requests without one.
      "User-Agent": "que-te-vean/1.0",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "onboarding@resend.dev",
      to: ["owner@example.com"],
      subject: "Subject",
      text: "Body",
    });
  });

  it("sends the key that makes a repeat harmless", async () => {
    const { mailer, fetchFn } = setup();
    await mailer.send({ subject: "Subject", text: "Body", key: "paid-o1" });
    expect(headersOf(fetchFn)["Idempotency-Key"]).toBe("paid-o1");
  });

  it("fails when Resend refuses, without repeating the key or address", async () => {
    const { mailer } = setup(() =>
      json(
        {
          name: "validation_error",
          message: "You can only send to owner@example.com",
        },
        403,
      ),
    );
    const failure = mailer.send({ subject: "Subject", text: "Body" });
    await expect(failure).rejects.toThrow(
      "Resend refused the email: 403 validation_error",
    );
    await expect(failure).rejects.not.toThrow("owner@example.com");
  });

  it("fails on an answer that is not JSON", async () => {
    const { mailer } = setup(() => new Response("oops", { status: 502 }));
    await expect(
      mailer.send({ subject: "Subject", text: "Body" }),
    ).rejects.toThrow("Resend refused the email: 502");
  });
});
