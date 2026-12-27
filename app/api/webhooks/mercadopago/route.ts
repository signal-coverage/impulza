import { getContainer } from "@/src/server/container";
import { receivePaymentWebhook } from "@/src/server/mercadoPagoWebhook";

export function POST(request: Request) {
  return receivePaymentWebhook(getContainer(), request);
}
