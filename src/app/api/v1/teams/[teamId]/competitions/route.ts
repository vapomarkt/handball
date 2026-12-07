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
    const competitions =
      await services.competitionTransition.listTeamCompetitions(viewer, teamId);
    return jsonOk({ competitions });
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
    const summary = await services.competitionTransition.triggerTeamReconcile(
      viewer,
      teamId
    );
    const standings = await services.standings.getTeamStandings(viewer, teamId);
    return jsonOk({ summary, standings });
  } catch (error) {
    return handleApiError(error);
  }
}
