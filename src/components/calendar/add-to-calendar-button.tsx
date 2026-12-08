"use client";

import { CalendarPlus, Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ExternalAnchor } from "@/components/ui/external-link";
import { formatGermanTime, GERMAN_TIME_ZONE } from "@/domain/date-time";
import {
  buildGoogleSingleEventUrl,
  buildOutlookSingleEventUrl,
} from "@/domain/schemas/calendar";
import type { EventDTO } from "@/domain/schemas/event";

interface AddToCalendarButtonProps {
  teamId: string;
  event: EventDTO;
  size?: "sm" | "default";
}

function resolveSingleEventRange(event: EventDTO) {
  const start = new Date(event.startAt);
  const meeting = event.meetingAt ? new Date(event.meetingAt) : null;
  const useMeeting = Boolean(meeting && meeting.getTime() < start.getTime());
  const calendarStart = useMeeting ? meeting! : start;

  const defaultMinutes =
    event.type === "TOURNAMENT" ? 240 : event.type === "CLUB_EVENT" ? 120 : 90;
  const calendarEnd = event.endAt
    ? new Date(event.endAt)
    : new Date(start.getTime() + defaultMinutes * 60_000);

  const startTimeDe = formatGermanTime(start, { timeZone: GERMAN_TIME_ZONE });
  const title = useMeeting
    ? `${event.title} (${event.type === "MATCH" ? "Anwurf" : "Beginn"} ${startTimeDe})`
    : event.title;

  const location = event.venue
    ? [event.venue.name, event.venue.address].filter(Boolean).join(", ")
    : null;

  const descLines: string[] = [];
  if (meeting) {
    descLines.push(
      `Treffpunkt: ${formatGermanTime(meeting, { includeUhr: true, timeZone: GERMAN_TIME_ZONE })} · ${
        event.type === "MATCH" ? "Anwurf" : "Beginn"
      }: ${startTimeDe} Uhr`
    );
  }
  if (event.description?.trim()) {
    descLines.push(event.description.trim());
  }
  if (typeof window !== "undefined") {
    descLines.push(
      `Details in ThrowOff: ${window.location.origin}/termine?eventId=${encodeURIComponent(event.id)}`
    );
  }

  return {
    title: event.isCancelled ? `ABGESAGT · ${title}` : title,
    description: descLines.join("\n"),
    location,
    startAt: calendarStart,
    endAt:
      calendarEnd.getTime() > calendarStart.getTime()
        ? calendarEnd
        : new Date(calendarStart.getTime() + 60 * 60_000),
  };
}

export function AddToCalendarButton({
  teamId,
  event,
  size = "sm",
}: AddToCalendarButtonProps) {
  const icsHref = `/api/v1/teams/${encodeURIComponent(teamId)}/events/${encodeURIComponent(event.id)}/ics`;
  const range = resolveSingleEventRange(event);
  const googleHref = buildGoogleSingleEventUrl(range);
  const outlookHref = buildOutlookSingleEventUrl(range);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={size}
          data-testid="add-single-event-calendar-btn"
        >
          <CalendarPlus className="h-4 w-4 text-primary" />
          In Kalender
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem asChild>
          <a href={icsHref} download>
            <Download className="h-4 w-4 text-muted-foreground" />
            <span>Apple / Datei (.ics)</span>
          </a>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <ExternalAnchor href={googleHref}>
            <ExternalLink className="h-4 w-4 text-muted-foreground" />
            <span>Google Kalender</span>
          </ExternalAnchor>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <ExternalAnchor href={outlookHref}>
            <ExternalLink className="h-4 w-4 text-muted-foreground" />
            <span>Outlook</span>
          </ExternalAnchor>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
