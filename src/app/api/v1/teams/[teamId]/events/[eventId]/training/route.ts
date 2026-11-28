import { requireViewerContext } from "@/infrastructure/auth/session";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function GET(
  request: Request,
  context: { params: Promise<{ teamId: string; eventId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId } = await context.params;
    const data = await services.training.getEventTrainingPlan(
      viewer,
      teamId,
      eventId
    );
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}
