import { requireViewerContext } from "@/infrastructure/auth/session";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function POST(request: Request) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const calendar = await services.calendar.rotateMyFeedToken(
      viewer,
      appBaseUrl
    );
    return jsonOk({ calendar });
  } catch (error) {
    return handleApiError(error);
  }
}
