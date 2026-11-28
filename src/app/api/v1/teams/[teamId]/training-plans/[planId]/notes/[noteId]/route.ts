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
    params: Promise<{ teamId: string; planId: string; noteId: string }>;
  }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, planId, noteId } = await context.params;
    const body = await parseJsonBody(request);
    const note = await services.training.updateSessionNote(
      viewer,
      teamId,
      planId,
      noteId,
      body
    );
    return jsonOk({ note });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: {
    params: Promise<{ teamId: string; planId: string; noteId: string }>;
  }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, planId, noteId } = await context.params;
    await services.training.deleteSessionNote(viewer, teamId, planId, noteId);
    return jsonOk({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
