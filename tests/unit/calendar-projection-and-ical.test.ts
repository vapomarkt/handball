import { describe, expect, it } from "vitest";
import type { TeamPublicEventSource } from "@/domain/adapters/calendar-repositories";
import {
  buildCalendarSubscribeUrls,
  buildGoogleSingleEventUrl,
  buildOutlookSingleEventUrl,
  DEFAULT_CALENDAR_PREFERENCES,
  type CalendarPersonalDutySource,
  type CalendarPersonalEventSource,
} from "@/domain/schemas/calendar";
import {
  projectPersonalCalendarEntries,
  projectSingleEventCalendarEntry,
  projectTeamPublicCalendarEntries,
} from "@/domain/services/calendar-projection";
import {
  computeIcalEtag,
  escapeIcalText,
  foldIcalLine,
  generateIcalCalendar,
} from "@/domain/services/ical-generator";
import { IcalLeagueProviderAdapter } from "@/domain/services/ical-parser";

function makeMatchEvent(
  overrides: Partial<CalendarPersonalEventSource> = {}
): CalendarPersonalEventSource {
  return {
    id: "ev-match-1",
    teamId: "team-mjd",
    teamName: "mD-Jugend",
    clubName: "HSG Musterstadt",
    teamUsesResin: true,
    type: "MATCH",
    title: "HSG Musterstadt vs. TSV Gast",
    description: "Bitte 15 Min. vor Abfahrt am Parkplatz sein.",
    startAt: new Date("2026-12-05T15:00:00.000Z"), // 16:00 Europe/Berlin (MEZ)
    endAt: null,
    meetingAt: new Date("2026-12-05T13:30:00.000Z"), // 14:30 Europe/Berlin
    isCancelled: false,
    updatedAt: new Date("2026-11-29T10:00:00.000Z"),
    venue: {
      name: "Sporthalle Nord",
      address: "Musterstraße 12, 30159 Hannover",
      mapsUrl: "https://maps.google.com/?q=Sporthalle+Nord",
      latitude: 52.375892,
      longitude: 9.73201,
      resinPolicy: "RESIN_FORBIDDEN",
    },
    matchDetails: {
      opponentName: "TSV Gast",
      isHome: false,
      jerseyColor: "Blau/Weiß",
      jerseySetName: "Auswärtstrikots",
      jerseySetColors: "Blau/Weiß",
      homeScoreFull: null,
      awayScoreFull: null,
      updatedAt: new Date("2026-11-29T10:00:00.000Z"),
    },
    rsvps: [
      {
        memberId: "m-leon",
        displayName: "Leon Muster",
        isChild: true,
        status: "ACCEPTED",
        isNominated: true,
      },
    ],
    carpools: [
      {
        role: "PASSENGER",
        departureLocation: "Parkplatz Sporthalle Süd",
        departureTime: "14:30",
        forName: "Leon Muster",
      },
    ],
    buffetContributions: [
      {
        title: "Schokokuchen",
        quantity: 1,
        unit: "Blech",
        brought: false,
      },
    ],
    ...overrides,
  };
}

function makeDuty(
  overrides: Partial<CalendarPersonalDutySource> = {}
): CalendarPersonalDutySource {
  return {
    assignmentId: "assign-1",
    dutyId: "duty-1",
    teamName: "mD-Jugend",
    clubName: "HSG Musterstadt",
    category: "TIMEKEEPER",
    title: "Zeitnehmer Spiel 2",
    description: "Bitte 20 Minuten vorher am Kampfgericht melden.",
    status: "ASSIGNED",
    assigneeDisplayName: "Max Muster",
    isChild: false,
    startAt: new Date("2026-12-06T12:00:00.000Z"),
    endAt: new Date("2026-12-06T14:00:00.000Z"),
    hoursCredit: 2,
    venue: {
      name: "Heimhalle Mitte",
      address: "Hallweg 1, 30159 Hannover",
      mapsUrl: null,
      latitude: null,
      longitude: null,
      resinPolicy: "RESIN_ALLOWED",
    },
    jerseyCareInstructions: null,
    updatedAt: new Date("2026-11-29T09:00:00.000Z"),
    ...overrides,
  };
}

describe("Kalender-Projektion (Handball-Alltagsregeln & DSGVO)", () => {
  it("blockiert bei Spielen standardmäßig ab Treffpunkt, berechnet Default-Ende relativ zum Anwurf und zeigt Anwurf im Titel", () => {
    const entries = projectPersonalCalendarEntries({
      events: [makeMatchEvent()],
      duties: [],
      preferences: DEFAULT_CALENDAR_PREFERENCES,
      appBaseUrl: "https://throwoff.app",
      distinctTeamCount: 1,
    });

    expect(entries).toHaveLength(1);
    const ev = entries[0];
    expect(ev.startAt.toISOString()).toBe("2026-12-05T13:30:00.000Z"); // 14:30 Treffpunkt
    expect(ev.endAt.toISOString()).toBe("2026-12-05T16:30:00.000Z"); // 16:00 Anwurf + 90 Min = 17:30
    expect(ev.title).toContain("(Anwurf 16:00)");
    expect(ev.status).toBe("CONFIRMED");
    expect(ev.busyState).toBe("BUSY");
    expect(ev.location).toBe("Sporthalle Nord, Musterstraße 12, 30159 Hannover");
    expect(ev.geo).toEqual({ lat: 52.375892, lng: 9.73201 });
    expect(ev.description).toContain("Treffpunkt: 14:30 Uhr · Anwurf: 16:00 Uhr");
    expect(ev.description).toContain("ACHTUNG: Harz-Regel: Harz verboten");
    expect(ev.description).toContain("Mitfahrt (Leon Muster): ab Parkplatz Sporthalle Süd (14:30 Uhr)");
    expect(ev.description).toContain("Dein Heimspiel-Buffet-Mitbringsel: 1 Blech Schokokuchen");
    expect(ev.description).toContain("Leon Muster: Zugesagt (Nominiert)");
    expect(ev.description).toContain("https://throwoff.app/termine?eventId=ev-match-1");
  });

  it("blockiert ab Anwurf statt Treffpunkt, wenn blockFromMeetingTime=false gewählt wurde", () => {
    const entries = projectPersonalCalendarEntries({
      events: [makeMatchEvent()],
      duties: [],
      preferences: {
        ...DEFAULT_CALENDAR_PREFERENCES,
        blockFromMeetingTime: false,
      },
      appBaseUrl: "https://throwoff.app",
      distinctTeamCount: 1,
    });

    expect(entries[0].startAt.toISOString()).toBe("2026-12-05T15:00:00.000Z");
    expect(entries[0].title).not.toContain("(Anwurf");
    expect(entries[0].description).toContain("Treffpunkt: 14:30 Uhr");
  });

  it("blendet selbst abgesagte Termine standardmäßig aus, zeigt sie aber als FREI bei hideDeclinedEvents=false", () => {
    const declinedEvent = makeMatchEvent({
      rsvps: [
        {
          memberId: "m-leon",
          displayName: "Leon Muster",
          isChild: true,
          status: "DECLINED",
          isNominated: false,
        },
      ],
    });

    const hidden = projectPersonalCalendarEntries({
      events: [declinedEvent],
      duties: [],
      preferences: { ...DEFAULT_CALENDAR_PREFERENCES, hideDeclinedEvents: true },
      appBaseUrl: "https://throwoff.app",
      distinctTeamCount: 1,
    });
    expect(hidden).toHaveLength(0);

    const shown = projectPersonalCalendarEntries({
      events: [declinedEvent],
      duties: [],
      preferences: { ...DEFAULT_CALENDAR_PREFERENCES, hideDeclinedEvents: false },
      appBaseUrl: "https://throwoff.app",
      distinctTeamCount: 1,
    });
    expect(shown).toHaveLength(1);
    expect(shown[0].title).toMatch(/^\[Abgesagt\]/);
    expect(shown[0].status).toBe("CANCELLED");
    expect(shown[0].busyState).toBe("FREE");
  });

  it("behält vom Verein abgesagte Termine klar als ABGESAGT & FREI sichtbar, auch bei hideDeclinedEvents=true", () => {
    const cancelledByClub = makeMatchEvent({
      isCancelled: true,
      rsvps: [
        {
          memberId: "m-leon",
          displayName: "Leon Muster",
          isChild: true,
          status: "DECLINED",
          isNominated: false,
        },
      ],
    });

    const entries = projectPersonalCalendarEntries({
      events: [cancelledByClub],
      duties: [],
      preferences: { ...DEFAULT_CALENDAR_PREFERENCES, hideDeclinedEvents: true },
      appBaseUrl: "https://throwoff.app",
      distinctTeamCount: 1,
    });

    expect(entries).toHaveLength(1);
    expect(entries[0].title).toMatch(/^ABGESAGT · /);
    expect(entries[0].status).toBe("CANCELLED");
    expect(entries[0].busyState).toBe("FREE");
  });

  it("markiert offene RSVPs als TENTATIVE (Vorläufig) und ergänzt Team-Präfix bei mehreren Teams + Dienste", () => {
    const pendingEvent = makeMatchEvent({
      rsvps: [
        {
          memberId: "m-self",
          displayName: "Max Muster",
          isChild: false,
          status: "PENDING",
          isNominated: false,
        },
      ],
    });

    const entries = projectPersonalCalendarEntries({
      events: [pendingEvent],
      duties: [makeDuty({ status: "SWAP_REQUESTED" })],
      preferences: DEFAULT_CALENDAR_PREFERENCES,
      appBaseUrl: "https://throwoff.app",
      distinctTeamCount: 2,
    });

    expect(entries).toHaveLength(2);
    expect(entries[0].title).toMatch(/^\[mD-Jugend\] /);
    expect(entries[0].status).toBe("TENTATIVE");
    expect(entries[0].description).toContain("Jetzt zu- oder absagen:");
    expect(entries[1].kind).toBe("DUTY");
    expect(entries[1].title).toContain("Tausch angefragt · Dienst: Zeitnehmer Spiel 2");
    expect(entries[1].status).toBe("TENTATIVE");
  });

  it("respektiert Team-, Typ-, Dienst- und Buffet-Filter", () => {
    const entries = projectPersonalCalendarEntries({
      events: [makeMatchEvent()],
      duties: [makeDuty()],
      preferences: {
        ...DEFAULT_CALENDAR_PREFERENCES,
        includeDuties: false,
        includeBuffetNotes: false,
      },
      appBaseUrl: "https://throwoff.app",
      distinctTeamCount: 1,
    });

    expect(entries).toHaveLength(1);
    expect(entries[0].description).not.toContain("Buffet-Mitbringsel");
  });

  it("erzeugt öffentlichen Team-Spielplan komplett ohne personenbezogene Daten", () => {
    const publicSource: TeamPublicEventSource = {
      id: "ev-pub-1",
      teamId: "team-mjd",
      teamName: "mD-Jugend",
      clubName: "HSG Musterstadt",
      teamUsesResin: false,
      type: "MATCH",
      title: "HSG Musterstadt vs. TSV Gast",
      description: "Interne Info die nicht öffentlich geleakt werden soll",
      startAt: new Date("2026-12-05T15:00:00.000Z"),
      endAt: null,
      meetingAt: new Date("2026-12-05T14:00:00.000Z"),
      isCancelled: false,
      updatedAt: new Date("2026-11-29T10:00:00.000Z"),
      venue: {
        name: "Sporthalle Nord",
        address: "Musterstraße 12",
        mapsUrl: null,
        latitude: null,
        longitude: null,
        resinPolicy: "RESIN_FORBIDDEN",
      },
      matchDetails: {
        opponentName: "TSV Gast",
        isHome: true,
        jerseyColor: null,
        jerseySetName: null,
        jerseySetColors: null,
        homeScoreFull: null,
        awayScoreFull: null,
        updatedAt: new Date("2026-11-29T10:00:00.000Z"),
      },
    };

    const entries = projectTeamPublicCalendarEntries({
      events: [publicSource],
      includeTraining: false,
      includeMatch: true,
      includeTournament: true,
      includeClubEvent: true,
      blockFromMeetingTime: false,
      appBaseUrl: "https://throwoff.app",
    });

    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe("mD-Jugend: HSG Musterstadt vs. TSV Gast");
    expect(entries[0].description).not.toContain("Interne Info");
    expect(entries[0].description).not.toContain("Rückmeldung");
    expect(entries[0].description).not.toContain("Harz-Regel"); // teamUsesResin=false
  });
});

describe("RFC 5545 / RFC 7986 iCalendar-Generator & URL-Helfer", () => {
  it("faltet lange UTF-8-Zeilen mit Umlauten & Emojis exakt bei <= 75 Oktetten ohne Multi-Byte-Zeichen zu beschädigen", () => {
    const longLine =
      "SUMMARY:🤾‍♂️ Übungs- & Rückrunden-Auswärtsspiel gegen TSV Südstadt-Österreich-Bürogebäude-Straße 12345";
    const folded = foldIcalLine(longLine);
    const segments = folded.split("\r\n");

    expect(segments.length).toBeGreaterThan(1);
    for (let i = 0; i < segments.length; i++) {
      const byteLen = new TextEncoder().encode(segments[i]).length;
      expect(byteLen).toBeLessThanOrEqual(75);
      if (i > 0) {
        expect(segments[i].startsWith(" ")).toBe(true);
      }
    }
    // Unfold stellt exakt den Originaltext wieder her (kein kaputtes UTF-8 Replacement Character!)
    const unfolded = folded.replace(/\r\n /g, "");
    expect(unfolded).toBe(longLine);
    expect(unfolded).not.toContain("\uFFFD");
  });

  it("escaped Sonderzeichen korrekt und erzeugt gültiges CRLF-ICS inkl. optionalem VALARM & Round-Trip mit IcalLeagueProviderAdapter", () => {
    const single = projectSingleEventCalendarEntry({
      event: makeMatchEvent({
        title: "HSG Musterstadt - TSV Gast",
      }),
      blockFromMeetingTime: false,
      reminderMinutes: 60,
      appBaseUrl: "https://throwoff.app",
    });

    expect(escapeIcalText("A, B; C\\D\nE")).toBe("A\\, B\\; C\\\\D\\nE");

    const ics = generateIcalCalendar(
      { calendarName: "ThrowOff Termine" },
      [single]
    );

    expect(ics.endsWith("\r\n")).toBe(true);
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT1H\r\n");
    expect(ics).toContain("COLOR:#D95D24\r\n");
    expect(ics).toContain("BEGIN:VALARM\r\n");
    expect(ics).toContain("TRIGGER:-PT60M\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");

    const etag1 = computeIcalEtag(ics);
    const etag2 = computeIcalEtag(ics);
    expect(etag1).toBe(etag2);

    // Round-Trip-Check mit bestehendem RFC-5545-Parser
    const parser = new IcalLeagueProviderAdapter();
    const parsed = parser.parse(ics, { teamNameMatch: "HSG Musterstadt" });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].startAt.toISOString()).toBe("2026-12-05T15:00:00.000Z");
  });

  it("lässt VALARM weg, wenn reminderMinutes=null (Default)", () => {
    const single = projectSingleEventCalendarEntry({
      event: makeMatchEvent(),
      blockFromMeetingTime: true,
      reminderMinutes: null,
      appBaseUrl: "https://throwoff.app",
    });
    const ics = generateIcalCalendar({ calendarName: "ThrowOff" }, [single]);
    expect(ics).not.toContain("BEGIN:VALARM");
  });

  it("baut konsistente Abo- & Einzeltermin-URLs für Apple, Google und Outlook", () => {
    const urls = buildCalendarSubscribeUrls({
      appBaseUrl: "https://throwoff.app/",
      path: "/api/calendar/feed/secret-token.ics",
      calendarName: "ThrowOff Termine",
    });
    expect(urls.feedUrl).toBe("https://throwoff.app/api/calendar/feed/secret-token.ics");
    expect(urls.webcalUrl).toBe("webcal://throwoff.app/api/calendar/feed/secret-token.ics");
    expect(urls.googleSubscribeUrl).toContain("calendar.google.com/calendar/r?cid=");
    expect(urls.outlookLiveSubscribeUrl).toContain("outlook.live.com/calendar/0/addfromweb");
    expect(urls.outlookOfficeSubscribeUrl).toContain("outlook.office.com/calendar/0/addfromweb");

    const gSingle = buildGoogleSingleEventUrl({
      title: "Heimspiel",
      description: "Treffpunkt 14:30",
      location: "Sporthalle Nord",
      startAt: new Date("2026-12-05T13:30:00.000Z"),
      endAt: new Date("2026-12-05T16:30:00.000Z"),
    });
    expect(gSingle).toContain("action=TEMPLATE");
    expect(gSingle).toContain("20261205T133000Z%2F20261205T163000Z");

    const oSingle = buildOutlookSingleEventUrl({
      title: "Heimspiel",
      description: "Treffpunkt 14:30",
      location: "Sporthalle Nord",
      startAt: new Date("2026-12-05T13:30:00.000Z"),
      endAt: new Date("2026-12-05T16:30:00.000Z"),
    });
    expect(oSingle).toContain("outlook.live.com/calendar/0/action/compose");
  });
});
