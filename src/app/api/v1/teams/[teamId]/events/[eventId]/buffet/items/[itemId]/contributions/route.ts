import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonCreated,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function POST(
  request: Request,
  context: {
    params: Promise<{ teamId: string; eventId: string; itemId: string }>;
  }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId, itemId } = await context.params;
    const body = await parseJsonBody(request);
    const buffet = await services.buffet.addContribution(
      viewer,
      teamId,
      eventId,
      itemId,
      body
    );
    return jsonCreated({ buffet });
  } catch (error) {
    return handleApiError(error);
  }
}
