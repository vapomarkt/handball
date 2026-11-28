import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function PATCH(
  request: Request,
  context: {
    params: Promise<{ teamId: string; eventId: string; itemId: string }>;
  }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId, itemId } = await context.params;
    const body = await parseJsonBody(request);
    const buffet = await services.buffet.updateItem(
      viewer,
      teamId,
      eventId,
      itemId,
      body
    );
    return jsonOk({ buffet });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: {
    params: Promise<{ teamId: string; eventId: string; itemId: string }>;
  }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId, itemId } = await context.params;
    const buffet = await services.buffet.deleteItem(
      viewer,
      teamId,
      eventId,
      itemId
    );
    return jsonOk({ buffet });
  } catch (error) {
    return handleApiError(error);
  }
}
