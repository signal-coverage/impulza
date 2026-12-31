import { connection } from "next/server";
import { getContainer } from "@/src/server/container";
import { receiveWebhook, verifyWebhook } from "@/src/server/whatsappWebhook";

export async function GET(request: Request) {
  // The token is read per request: a build has no saved keys to answer with.
  await connection();
  return verifyWebhook((await getContainer()).env, request);
}

export async function POST(request: Request) {
  return receiveWebhook(await getContainer(), request);
}
