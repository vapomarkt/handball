import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ teamId: string; blockId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, blockId } = await context.params;
    const body = await parseJsonBody(request);
    const block = await services.training.updateBlock(
      viewer,
      teamId,
      blockId,
      body
    );
    return jsonOk({ block });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ teamId: string; blockId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, blockId } = await context.params;
    await services.training.deleteBlock(viewer, teamId, blockId);
    return jsonOk({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
