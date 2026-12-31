import { getContainer } from "@/src/server/container";
import { previewResponse } from "@/src/server/previewResponse";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/p/[token]/styles.css">,
) {
  const { token } = await params;
  return previewResponse(await getContainer(), token, "styles.css");
}
