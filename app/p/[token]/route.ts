import { getContainer } from "@/src/server/container";
import { previewResponse } from "@/src/server/previewResponse";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/p/[token]">,
) {
  const { token } = await params;
  return previewResponse(await getContainer(), token, "index.html");
}
