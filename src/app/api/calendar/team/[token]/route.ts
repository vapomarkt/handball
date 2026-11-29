import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { handleApiError } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

function buildTeamIcalHeaders(etag: string, filename: string): HeadersInit {
  return {
    "Content-Type": "text/calendar; charset=utf-8",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Cache-Control": "public, max-age=300, stale-while-revalidate=120",
    ETag: etag,
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
  };
}

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const result = await services.calendar.getTeamPublicFeedByRawToken(
      token,
      appBaseUrl
    );

    const ifNoneMatch = request.headers.get("if-none-match");
    if (ifNoneMatch && ifNoneMatch.trim() === result.etag) {
      return new Response(null, {
        status: 304,
        headers: buildTeamIcalHeaders(result.etag, result.filename),
      });
    }

    return new Response(result.ics, {
      status: 200,
      headers: buildTeamIcalHeaders(result.etag, result.filename),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
