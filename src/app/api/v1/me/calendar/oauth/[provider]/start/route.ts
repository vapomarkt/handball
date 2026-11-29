import { NextResponse } from "next/server";
import { DomainError } from "@/domain/errors";
import { ExternalCalendarProviderSchema } from "@/domain/schemas/calendar";
import { requireViewerContext } from "@/infrastructure/auth/session";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { services } from "@/infrastructure/services/container";

function parseProviderParam(raw: string) {
  const parsed = ExternalCalendarProviderSchema.safeParse(raw.toUpperCase());
  if (!parsed.success) {
    throw DomainError.validation("Unbekannter Kalender-Anbieter.");
  }
  return parsed.data;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  try {
    const viewer = await requireViewerContext(request.headers);
    const { provider: rawProvider } = await context.params;
    const provider = parseProviderParam(rawProvider);

    const url = new URL(request.url);
    const targetParam = url.searchParams.get("target");
    const returnTarget = targetParam === "mobile" ? "mobile" : "web";
    const mode = url.searchParams.get("mode");
    const appBaseUrl = resolveCalendarAppBaseUrl(request);

    const result = await services.calendarSync.startOAuthFlow({
      viewer,
      provider,
      appBaseUrl,
      returnTarget,
    });

    if (mode === "json" || returnTarget === "mobile") {
      return jsonOk(result);
    }

    return NextResponse.redirect(result.authUrl);
  } catch (error) {
    return handleApiError(error);
  }
}
