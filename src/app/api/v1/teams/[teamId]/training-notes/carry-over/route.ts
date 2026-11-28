import { requireViewerContext } from "@/infrastructure/auth/session";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function GET(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId } = await context.params;
    const { searchParams } = new URL(request.url);
    const excludePlanId = searchParams.get("excludePlanId") ?? undefined;
    const notes = await services.training.listCarryOverNotes(
      viewer,
      teamId,
      excludePlanId
    );
    return jsonOk({ notes });
  } catch (error) {
    return handleApiError(error);
  }
}
