import { requireViewerContext } from "@/infrastructure/auth/session";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ teamId: string; linkId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, linkId } = await context.params;
    const body = await request.json();
    const result = await services.competitionTransition.applyStaffAction(
      viewer,
      teamId,
      linkId,
      body
    );
    const standings = await services.standings.getTeamStandings(viewer, teamId);
    return jsonOk({ ...result, standings });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ teamId: string; linkId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, linkId } = await context.params;
    const competitions =
      await services.competitionTransition.removeCompetition(
        viewer,
        teamId,
        linkId
      );
    const standings = await services.standings.getTeamStandings(viewer, teamId);
    return jsonOk({ competitions, standings });
  } catch (error) {
    return handleApiError(error);
  }
}
