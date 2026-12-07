import { requireViewerContext } from "@/infrastructure/auth/session";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function POST(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId } = await context.params;
    const standings = await services.standings.refreshTeamStandings(
      viewer,
      teamId
    );
    return jsonOk({ standings });
  } catch (error) {
    return handleApiError(error);
  }
}
