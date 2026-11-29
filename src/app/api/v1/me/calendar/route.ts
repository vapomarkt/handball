import { requireViewerContext } from "@/infrastructure/auth/session";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function GET(request: Request) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const calendar = await services.calendar.getOrCreateMyCalendarSettings(
      viewer,
      appBaseUrl
    );
    return jsonOk({ calendar });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const body = await parseJsonBody(request);
    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const calendar = await services.calendar.updateMyCalendarPreferences(
      viewer,
      body,
      appBaseUrl
    );
    return jsonOk({ calendar });
  } catch (error) {
    return handleApiError(error);
  }
}
