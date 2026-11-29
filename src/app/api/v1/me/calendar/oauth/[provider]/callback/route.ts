import { NextResponse } from "next/server";
import { ExternalCalendarProviderSchema } from "@/domain/schemas/calendar";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { services } from "@/infrastructure/services/container";

function buildReturnRedirect(params: {
  appBaseUrl: string;
  returnTarget: "web" | "mobile";
  connectedProvider?: string;
  errorMessage?: string;
}): string {
  if (params.returnTarget === "mobile") {
    const query = new URLSearchParams();
    if (params.connectedProvider) {
      query.set("connected", params.connectedProvider);
    }
    if (params.errorMessage) {
      query.set("error", params.errorMessage);
    }
    return `throwoff://kalender-sync?${query.toString()}`;
  }

  const query = new URLSearchParams();
  if (params.connectedProvider) {
    query.set("calendarConnected", params.connectedProvider);
  }
  if (params.errorMessage) {
    query.set("calendarError", params.errorMessage);
  }
  return `${params.appBaseUrl.replace(/\/+$/, "")}/termine?${query.toString()}`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const appBaseUrl = resolveCalendarAppBaseUrl(request);
  const { provider: rawProvider } = await context.params;
  const parsedProvider = ExternalCalendarProviderSchema.safeParse(
    rawProvider.toUpperCase()
  );

  if (!parsedProvider.success) {
    return NextResponse.redirect(
      buildReturnRedirect({
        appBaseUrl,
        returnTarget: "web",
        errorMessage: "Unbekannter Kalender-Anbieter.",
      })
    );
  }

  const url = new URL(request.url);
  const oauthError = url.searchParams.get("error");
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  if (oauthError) {
    return NextResponse.redirect(
      buildReturnRedirect({
        appBaseUrl,
        returnTarget: "web",
        errorMessage:
          oauthError === "access_denied"
            ? "Kalender-Verbindung wurde abgebrochen."
            : "Kalender-Anmeldung fehlgeschlagen.",
      })
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      buildReturnRedirect({
        appBaseUrl,
        returnTarget: "web",
        errorMessage: "Unvollständige Antwort vom Kalender-Anbieter.",
      })
    );
  }

  try {
    const result = await services.calendarSync.completeOAuthCallback({
      provider: parsedProvider.data,
      code,
      state,
      appBaseUrl,
    });

    return NextResponse.redirect(
      buildReturnRedirect({
        appBaseUrl,
        returnTarget: result.returnTarget,
        connectedProvider: result.provider.toLowerCase(),
      })
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Kalender konnte nicht verbunden werden.";
    return NextResponse.redirect(
      buildReturnRedirect({
        appBaseUrl,
        returnTarget: "web",
        errorMessage: message.slice(0, 160),
      })
    );
  }
}
