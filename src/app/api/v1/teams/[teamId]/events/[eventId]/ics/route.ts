import { requireViewerContext } from "@/infrastructure/auth/session";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { handleApiError } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

export async function GET(
  request: Request,
  context: { params: Promise<{ teamId: string; eventId: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { teamId, eventId } = await context.params;
    const appBaseUrl = resolveCalendarAppBaseUrl(request);

    const result = await services.calendar.exportSingleEventIcs(
      viewer,
      teamId,
      eventId,
      appBaseUrl
    );

    return new Response(result.ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${result.filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
