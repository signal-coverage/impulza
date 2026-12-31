import { getContainer } from "@/src/server/container";
import { downloadResponse } from "@/src/server/downloadResponse";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/d/[token]">,
) {
  const { token } = await params;
  return downloadResponse(await getContainer(), token);
}
