import type { Mailer } from "@/src/ports/mailer";

const URL = "https://api.resend.com/emails";
// Short: an email must not hold up a reply or a webhook.
const TIMEOUT_MS = 5_000;

export interface ResendConfig {
  apiKey: string;
  from: string;
  to: string;
}

export function createResendMailer(
  { apiKey, from, to }: ResendConfig,
  fetchFn: typeof fetch = fetch,
): Mailer {
  return {
    async send({ subject, text, key }) {
      const response = await fetchFn(URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "User-Agent": "que-te-vean/1.0",
          ...(key && { "Idempotency-Key": key }),
        },
        body: JSON.stringify({ from, to: [to], subject, text }),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        // Only the code: the message can repeat the address.
        const { name }: { name?: string } = await response
          .json()
          .catch(() => ({}));
        throw new Error(
          `Resend refused the email: ${response.status} ${name ?? ""}`.trim(),
        );
      }
    },
  };
}
