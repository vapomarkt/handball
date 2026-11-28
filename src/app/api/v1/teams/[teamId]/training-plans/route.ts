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
  context: { params: Promise<{ teamId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId } = await context.params;
    const { searchParams } = new URL(request.url);
    const rawMode = searchParams.get("mode");
    const mode =
      rawMode === "templates" || rawMode === "sessions" ? rawMode : "all";
    const plans = await services.training.listTrainingPlans(
      viewer,
      teamId,
      mode
    );
    return jsonOk({ plans });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId } = await context.params;
    const body = await parseJsonBody(request);
    const plan = await services.training.createTrainingPlan(
      viewer,
      teamId,
      body
    );
    return jsonCreated({ plan });
  } catch (error) {
    return handleApiError(error);
  }
}
