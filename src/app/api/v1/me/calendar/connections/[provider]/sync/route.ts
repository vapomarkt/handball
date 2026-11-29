import { DomainError } from "@/domain/errors";
import { ExternalCalendarProviderSchema } from "@/domain/schemas/calendar";
import { requireViewerContext } from "@/infrastructure/auth/session";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { provider: rawProvider } = await context.params;
    const parsed = ExternalCalendarProviderSchema.safeParse(
      rawProvider.toUpperCase()
    );
    if (!parsed.success) {
      throw DomainError.validation("Unbekannter Kalender-Anbieter.");
    }

    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const syncResult = await services.calendarSync.syncUserProvider(
      viewer,
      parsed.data,
      appBaseUrl
    );
    const calendar = await services.calendar.getOrCreateMyCalendarSettings(
      viewer,
      appBaseUrl
    );

    return jsonOk({ syncResult, calendar });
  } catch (error) {
    return handleApiError(error);
  }
}
