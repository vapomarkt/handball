import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonCreated,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function GET(
  request: Request,
  context: { params: Promise<{ teamId: string; eventId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId } = await context.params;
    const buffet = await services.buffet.getEventBuffet(
      viewer,
      teamId,
      eventId
    );
    return jsonOk({ buffet });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string; eventId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId } = await context.params;
    const body = await parseJsonBody(request);
    const buffet = await services.buffet.createEventBuffet(
      viewer,
      teamId,
      eventId,
      body
    );
    return jsonCreated({ buffet });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ teamId: string; eventId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId } = await context.params;
    const body = await parseJsonBody(request);
    const buffet = await services.buffet.updateEventBuffet(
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

export async function DELETE(
  request: Request,
  context: { params: Promise<{ teamId: string; eventId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId } = await context.params;
    await services.buffet.deleteEventBuffet(viewer, teamId, eventId);
    return jsonOk({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
