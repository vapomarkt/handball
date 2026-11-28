import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ teamId: string; templateId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, templateId } = await context.params;
    const body = await parseJsonBody(request);
    const template = await services.buffet.updateTemplate(
      viewer,
      teamId,
      templateId,
      body
    );
    return jsonOk({ template });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ teamId: string; templateId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, templateId } = await context.params;
    await services.buffet.deleteTemplate(viewer, teamId, templateId);
    return jsonOk({ deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
