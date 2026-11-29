import { DomainError } from "@/domain/errors";
import { ExternalCalendarProviderSchema } from "@/domain/schemas/calendar";
import { requireViewerContext } from "@/infrastructure/auth/session";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function DELETE(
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

    const url = new URL(request.url);
    const deleteCalendar = url.searchParams.get("deleteCalendar") === "true";

    const disconnectResult = await services.calendarSync.disconnectProvider(
      viewer,
      parsed.data,
      deleteCalendar
    );
    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const calendar = await services.calendar.getOrCreateMyCalendarSettings(
      viewer,
      appBaseUrl
    );

    return jsonOk({ ...disconnectResult, calendar });
  } catch (error) {
    return handleApiError(error);
  }
}
