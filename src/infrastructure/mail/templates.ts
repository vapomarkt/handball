import { BRANDING } from "@/config/branding";

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function formatPinForDisplay(otp: string): string {
  const clean = otp.trim();
  if (clean.length === 6) {
    return `${clean.slice(0, 3)} ${clean.slice(3)}`;
  }
  return clean;
}

function wrapHtml(params: {
  heading: string;
  intro: string;
  otp: string;
  footer: string;
}): string {
  const formatted = formatPinForDisplay(params.otp);
  return `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${params.heading}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e4e4e7;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 12px 28px;">
          <p style="margin:0 0 8px 0;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#ea580c;">
            ${BRANDING.appName}
          </p>
          <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:800;color:#18181b;">
            ${params.heading}
          </h1>
        </td>
      </tr>
      <tr>
        <td style="padding:8px 28px 20px 28px;">
          <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#3f3f46;">
            ${params.intro}
          </p>
          <div style="background:#fff7ed;border:2px solid #fdba74;border-radius:12px;padding:18px;text-align:center;">
            <span style="font-size:34px;font-weight:800;letter-spacing:0.18em;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#9a3412;">
              ${formatted}
            </span>
          </div>
          <p style="margin:18px 0 0 0;font-size:13px;line-height:1.5;color:#71717a;">
            Der Code ist <strong>10 Minuten</strong> gültig. ${params.footer}
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background:#fafafa;border-top:1px solid #f4f4f5;font-size:12px;color:#a1a1aa;">
          ${BRANDING.appName} · Handball-Plattform für Vereine, Trainer, Spieler &amp; Eltern
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function renderOtpEmail(params: {
  otp: string;
  type: "sign-in" | "email-verification" | "forget-password" | "change-email";
}): RenderedEmail {
  const formatted = formatPinForDisplay(params.otp);

  if (params.type === "forget-password") {
    return {
      subject: `${formatted} – Dein Code zum Passwort-Zurücksetzen (${BRANDING.appName})`,
      text: `Hallo,\n\ndein 6-stelliger Code zum Zurücksetzen deines Passworts bei ${BRANDING.appName} lautet:\n\n${formatted}\n\nDer Code ist 10 Minuten gültig. Falls du das nicht angefordert hast, kannst du diese E-Mail einfach ignorieren.`,
      html: wrapHtml({
        heading: "Passwort zurücksetzen",
        intro:
          "Gib diesen 6-stelligen Code in der App ein, um ein neues Passwort festzulegen:",
        otp: params.otp,
        footer:
          "Falls du kein neues Passwort angefordert hast, kannst du diese E-Mail einfach ignorieren.",
      }),
    };
  }

  if (params.type === "email-verification" || params.type === "change-email") {
    return {
      subject: `${formatted} – Bestätige deine E-Mail-Adresse (${BRANDING.appName})`,
      text: `Hallo,\n\ndein 6-stelliger Bestätigungscode für ${BRANDING.appName} lautet:\n\n${formatted}\n\nDer Code ist 10 Minuten gültig.`,
      html: wrapHtml({
        heading: "E-Mail-Adresse bestätigen",
        intro:
          "Gib diesen 6-stelligen Code in der App ein, um deine E-Mail-Adresse zu bestätigen:",
        otp: params.otp,
        footer:
          "Falls du diese Anfrage nicht gestellt hast, ignoriere diese Nachricht einfach.",
      }),
    };
  }

  // sign-in (Standard: Login-PIN)
  return {
    subject: `${formatted} – Deine ${BRANDING.appName} Login-PIN`,
    text: `Hallo,\n\ndeine 6-stellige Login-PIN für ${BRANDING.appName} lautet:\n\n${formatted}\n\nGib diese Zahlen einfach in der App ein – du brauchst kein Passwort. Der Code ist 10 Minuten gültig.`,
    html: wrapHtml({
      heading: "Deine Login-PIN",
      intro:
        "Gib diese 6 Zahlen einfach in der App ein, um dich direkt anzumelden – ganz ohne Passwort:",
      otp: params.otp,
      footer:
        "Falls du dich nicht angemeldet hast, kannst du diese E-Mail einfach ignorieren.",
    }),
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderCalendarSetupEmail(params: {
  recipientName: string;
  webcalUrl: string;
  feedUrl: string;
  googleSubscribeUrl: string;
  outlookLiveSubscribeUrl: string;
  outlookOfficeSubscribeUrl: string;
  appSettingsUrl: string;
}): RenderedEmail {
  const name = params.recipientName.trim() || "Hallo";
  const subject = `Dein ${BRANDING.appName}-Kalender – mit 1 Klick verbinden`;

  const text = [
    `Hallo ${name},`,
    "",
    `hier ist dein persönlicher Kalender-Link für ${BRANDING.appName}. Einmal verbunden erscheinen alle Trainings, Spiele und deine Dienste automatisch in deinem Kalender – auch bei Spielverlegungen.`,
    "",
    `• Apple Kalender (iPhone, iPad, Mac): ${params.webcalUrl}`,
    `• Google Kalender (am besten am PC/Browser öffnen): ${params.googleSubscribeUrl}`,
    `• Outlook.com (Privat): ${params.outlookLiveSubscribeUrl}`,
    `• Microsoft 365 (Beruf): ${params.outlookOfficeSubscribeUrl}`,
    "",
    `Alternativ für andere Kalender-Apps (Samsung, Thunderbird, Nextcloud):`,
    params.feedUrl,
    "",
    `Hinweis: Behandle diesen Link vertraulich – er zeigt deine persönlichen Termine. Du kannst ihn jederzeit in ${BRANDING.appName} erneuern: ${params.appSettingsUrl}`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e4e4e7;overflow:hidden;">
      <tr>
        <td style="padding:28px 28px 12px 28px;">
          <p style="margin:0 0 8px 0;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#d95d24;">
            ${escapeHtml(BRANDING.appName)}
          </p>
          <h1 style="margin:0;font-size:22px;line-height:1.3;font-weight:800;color:#18181b;">
            Kalender mit 1 Klick verbinden
          </h1>
        </td>
      </tr>
      <tr>
        <td style="padding:8px 28px 24px 28px;">
          <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#3f3f46;">
            Hallo ${escapeHtml(name)}, wähle einfach deinen Kalender aus – deine Handball-Termine, Spiele und Dienste erscheinen dann automatisch in deinem Alltag:
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:16px;">
            <tr>
              <td style="padding-bottom:10px;">
                <a href="${escapeHtml(params.googleSubscribeUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;padding:12px 16px;border-radius:10px;background:#d95d24;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;">
                  In Google Kalender öffnen
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:10px;">
                <a href="${escapeHtml(params.webcalUrl)}" style="display:block;text-align:center;padding:12px 16px;border-radius:10px;background:#18181b;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;">
                  In Apple Kalender abonnieren (iPhone / Mac)
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:10px;">
                <a href="${escapeHtml(params.outlookLiveSubscribeUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;padding:11px 16px;border-radius:10px;border:1px solid #d4d4d8;background:#ffffff;color:#18181b;font-weight:600;font-size:14px;text-decoration:none;">
                  In Outlook.com abonnieren (Privat)
                </a>
              </td>
            </tr>
            <tr>
              <td>
                <a href="${escapeHtml(params.outlookOfficeSubscribeUrl)}" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;padding:11px 16px;border-radius:10px;border:1px solid #d4d4d8;background:#ffffff;color:#18181b;font-weight:600;font-size:14px;text-decoration:none;">
                  In Microsoft 365 abonnieren (Beruf)
                </a>
              </td>
            </tr>
          </table>
          <p style="margin:14px 0 6px 0;font-size:13px;font-weight:600;color:#3f3f46;">
            Tipp für Google Kalender am Smartphone:
          </p>
          <p style="margin:0 0 16px 0;font-size:13px;line-height:1.5;color:#71717a;">
            Öffne diese E-Mail einfach kurz am PC oder Tablet und klicke auf „In Google Kalender öffnen“ – nach wenigen Sekunden siehst du den Kalender automatisch auch in deiner Handy-App.
          </p>
          <p style="margin:0;font-size:12px;line-height:1.5;color:#71717a;">
            Bitte teile diese E-Mail nicht weiter – der Link enthält deine persönlichen Termine. Du kannst den Link jederzeit in <a href="${escapeHtml(params.appSettingsUrl)}" target="_blank" rel="noopener noreferrer" style="color:#d95d24;">${escapeHtml(BRANDING.appName)}</a> erneuern.
          </p>
        </td>
      </tr>
      <tr>
        <td style="padding:16px 28px;background:#fafafa;border-top:1px solid #f4f4f5;font-size:12px;color:#a1a1aa;">
          ${escapeHtml(BRANDING.appName)} · Handball-Plattform für Vereine, Trainer, Spieler &amp; Eltern
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

export function renderShortNoticeEventChangeEmail(params: {
  recipientName: string;
  teamName: string;
  eventTitle: string;
  changeKind: "CANCELLED" | "RESCHEDULED" | "VENUE_CHANGED";
  oldSummary?: string | null;
  newSummary: string;
  venueLine?: string | null;
  deepLinkUrl: string;
}): RenderedEmail {
  const name = params.recipientName.trim() || "Hallo";
  const heading =
    params.changeKind === "CANCELLED"
      ? "Kurzfristige Terminabsage"
      : params.changeKind === "VENUE_CHANGED"
        ? "Kurzfristiger Hallenwechsel"
        : "Kurzfristige Terminänderung";

  const subject = `${heading}: ${params.eventTitle} (${params.teamName})`;

  const text = [
    `Hallo ${name},`,
    "",
    `${heading} für „${params.eventTitle}“ (${params.teamName}):`,
    ...(params.oldSummary ? [`Vorher: ${params.oldSummary}`] : []),
    `Aktuell: ${params.newSummary}`,
    ...(params.venueLine ? [`Halle: ${params.venueLine}`] : []),
    "",
    `Im Anhang findest du die aktualisierte Kalenderdatei (.ics) zum direkten Übernehmen.`,
    `Details & Rückmeldung in ${BRANDING.appName}: ${params.deepLinkUrl}`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(subject)}</title>
  </head>
  <body style="margin:0;padding:24px;background-color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;border:1px solid #e4e4e7;overflow:hidden;">
      <tr>
        <td style="padding:26px 28px 12px 28px;">
          <p style="margin:0 0 6px 0;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#d95d24;">
            ${escapeHtml(BRANDING.appName)} · ${escapeHtml(params.teamName)}
          </p>
          <h1 style="margin:0;font-size:21px;line-height:1.3;font-weight:800;color:#18181b;">
            ${escapeHtml(heading)}
          </h1>
        </td>
      </tr>
      <tr>
        <td style="padding:8px 28px 24px 28px;">
          <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#3f3f46;">
            Hallo ${escapeHtml(name)}, für <strong>${escapeHtml(params.eventTitle)}</strong> gab es eine kurzfristige Änderung:
          </p>
          <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:14px 16px;margin-bottom:18px;">
            ${
              params.oldSummary
                ? `<p style="margin:0 0 6px 0;font-size:13px;color:#71717a;text-decoration:line-through;">${escapeHtml(params.oldSummary)}</p>`
                : ""
            }
            <p style="margin:0;font-size:15px;font-weight:700;color:#9a3412;">
              ${escapeHtml(params.newSummary)}
            </p>
            ${
              params.venueLine
                ? `<p style="margin:6px 0 0 0;font-size:13px;color:#3f3f46;">Halle: ${escapeHtml(params.venueLine)}</p>`
                : ""
            }
          </div>
          <a href="${escapeHtml(params.deepLinkUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 18px;border-radius:10px;background:#d95d24;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">
            In ${escapeHtml(BRANDING.appName)} öffnen
          </a>
          <p style="margin:16px 0 0 0;font-size:12px;line-height:1.5;color:#71717a;">
            Die aktualisierte Kalenderdatei (.ics) hängt an dieser E-Mail an. Du kannst kurzfristige E-Mail-Hinweise jederzeit in deinen Kalender-Einstellungen deaktivieren.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { subject, text, html };
}

