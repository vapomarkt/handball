import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { handleApiError } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

function buildIcalHeaders(etag: string, filename: string): HeadersInit {
  return {
    "Content-Type": "text/calendar; charset=utf-8",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Cache-Control": "private, max-age=300, stale-while-revalidate=60",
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
    const result = await services.calendar.getPersonalFeedByRawToken(
      token,
      appBaseUrl
    );

    const ifNoneMatch = request.headers.get("if-none-match");
    if (ifNoneMatch && ifNoneMatch.trim() === result.etag) {
      return new Response(null, {
        status: 304,
        headers: buildIcalHeaders(result.etag, result.filename),
      });
    }

    return new Response(result.ics, {
      status: 200,
      headers: buildIcalHeaders(result.etag, result.filename),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
