import { getContainer } from "@/src/server/container";
import { receivePaymentWebhook } from "@/src/server/mercadoPagoWebhook";

export async function POST(request: Request) {
  return receivePaymentWebhook(await getContainer(), request);
}
