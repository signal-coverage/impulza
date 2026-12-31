import { connection } from "next/server";
import { getContainer } from "@/src/server/container";
import { inngestEndpoint } from "@/src/server/jobs";

// The sales agent may take a while to answer.
export const maxDuration = 300;

async function handle(request: Request, method: "GET" | "POST" | "PUT") {
  // Answers depend on the environment of the running server, never of a build.
  await connection();
  return inngestEndpoint(await getContainer(), request, method);
}

export const GET = (request: Request) => handle(request, "GET");
export const POST = (request: Request) => handle(request, "POST");
export const PUT = (request: Request) => handle(request, "PUT");
