import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ teamId: string; drillId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, drillId } = await context.params;
    const body = await parseJsonBody(request);
    const drill = await services.training.updateDrill(
      viewer,
      teamId,
      drillId,
      body
    );
    return jsonOk({ drill });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ teamId: string; drillId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, drillId } = await context.params;
    await services.training.deleteDrill(viewer, teamId, drillId);
    return jsonOk({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
