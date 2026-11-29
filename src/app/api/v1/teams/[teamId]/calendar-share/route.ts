import { requireViewerContext } from "@/infrastructure/auth/session";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import {
  handleApiError,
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
    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const teamShare = await services.calendar.getTeamCalendarShare(
      viewer,
      teamId,
      appBaseUrl
    );
    return jsonOk({ teamShare });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ teamId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId } = await context.params;
    const body = await parseJsonBody(request);
    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const teamShare = await services.calendar.updateTeamCalendarShare(
      viewer,
      teamId,
      body,
      appBaseUrl
    );
    return jsonOk({ teamShare });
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
    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const teamShare = await services.calendar.rotateTeamFeedToken(
      viewer,
      teamId,
      appBaseUrl
    );
    return jsonOk({ teamShare });
  } catch (error) {
    return handleApiError(error);
  }
}
