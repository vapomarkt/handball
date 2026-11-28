import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string; eventId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId } = await context.params;
    const body = await parseJsonBody(request);
    const buffet = await services.buffet.settleToCashbox(
      viewer,
      teamId,
      eventId,
      body
    );
    return jsonOk({ buffet });
  } catch (error) {
    return handleApiError(error);
  }
}
