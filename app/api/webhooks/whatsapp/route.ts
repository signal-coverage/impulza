import { getContainer } from "@/src/server/container";
import { receiveWebhook, verifyWebhook } from "@/src/server/whatsappWebhook";

export function GET(request: Request) {
  return verifyWebhook(getContainer().env, request);
}

export function POST(request: Request) {
  return receiveWebhook(getContainer(), request);
}
