import { DomainError } from "@/domain/errors";
import { requireViewerContext } from "@/infrastructure/auth/session";
import { resolveCalendarAppBaseUrl } from "@/infrastructure/calendar/calendar-provider-registry";
import { handleApiError, jsonOk } from "@/infrastructure/http/api-handler";
import { getMailProvider } from "@/infrastructure/mail/mail-provider";
import { renderCalendarSetupEmail } from "@/infrastructure/mail/templates";
import { services } from "@/infrastructure/services/container";

const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_EMAILS_PER_WINDOW = 3;

const recentEmailRequests = new Map<string, number[]>();

function assertEmailRateLimit(userId: string, nowMs = Date.now()) {
  const existing = (recentEmailRequests.get(userId) ?? []).filter(
    (ts) => nowMs - ts < RATE_WINDOW_MS
  );
  if (existing.length >= MAX_EMAILS_PER_WINDOW) {
    throw DomainError.validation(
      "Du hast den Einrichtungs-Link bereits mehrfach angefordert. Bitte prüfe dein Postfach (auch den Spam-Ordner) oder versuche es in ein paar Minuten erneut."
    );
  }
  existing.push(nowMs);
  recentEmailRequests.set(userId, existing);
}

export async function POST(request: Request) {
  try {
    const viewer = await requireViewerContext(request.headers);
    assertEmailRateLimit(viewer.userId);

    const appBaseUrl = resolveCalendarAppBaseUrl(request);
    const settings = await services.calendar.getOrCreateMyCalendarSettings(
      viewer,
      appBaseUrl
    );

    const rendered = renderCalendarSetupEmail({
      recipientName: viewer.name,
      webcalUrl: settings.urls.webcalUrl,
      feedUrl: settings.urls.feedUrl,
      googleSubscribeUrl: settings.urls.googleSubscribeUrl,
      outlookLiveSubscribeUrl: settings.urls.outlookLiveSubscribeUrl,
      outlookOfficeSubscribeUrl: settings.urls.outlookOfficeSubscribeUrl,
      appSettingsUrl: `${appBaseUrl}/profil`,
    });

    const mailProvider = getMailProvider();
    await mailProvider.send({
      to: viewer.email,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });

    return jsonOk({
      sent: true,
      email: viewer.email,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
