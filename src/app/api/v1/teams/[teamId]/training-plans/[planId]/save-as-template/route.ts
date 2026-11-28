import { requireViewerContext } from "@/infrastructure/auth/session";
import {
  handleApiError,
  jsonCreated,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string; planId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, planId } = await context.params;
    const body = await parseJsonBody(request);
    const template = await services.training.savePlanAsTemplate(
      viewer,
      teamId,
      planId,
      body
    );
    return jsonCreated({ plan: template });
  } catch (error) {
    return handleApiError(error);
  }
}
