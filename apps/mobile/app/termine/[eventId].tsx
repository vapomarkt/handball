import { useMutation, useQuery } from "@tanstack/react-query";
import {
  buildGoogleSingleEventUrl,
  buildOutlookSingleEventUrl,
  computeTrainingSchedule,
  findStandingRowForOpponent,
  formatDepartureTime,
  formatGermanTime,
  formatMatchScore,
  formatOfficialMatchScore,
  GERMAN_TIME_ZONE,
  getMatchOutcome,
  hasOfficialScoreDiscrepancy,
  isCoachingStaffMember,
  MATCH_OUTCOME_LABELS,
  TRAINING_NOTE_CATEGORY_LABELS,
  TRAINING_PHASE_LABELS,
  type RsvpStatus,
  type TrainingNoteCategory,
} from "@throwoff/shared";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  Body,
  Button,
  Card,
  ErrorState,
  Loading,
  Muted,
  Screen,
  Title,
  UserAvatar,
  formatDateTime,
} from "../../src/components/ui";
import { useActiveTeam } from "../../src/lib/active-team";
import { api } from "../../src/lib/api";
import { trackMobileEvent } from "../../src/lib/matomo";
import { queryClient, queryKeys } from "../../src/lib/query-client";
import { colors, radius, spacing } from "../../src/theme";

const MOBILE_NOTE_CATEGORIES: TrainingNoteCategory[] = [
  "SPORTING",
  "SITUATION",
  "NEXT_TIME",
  "HEALTH_LOAD",
  "GENERAL",
];

export default function EventDetailScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const { activeTeam, activeMemberId } = useActiveTeam();
  const teamId = activeTeam?.teamId ?? "";
  const isCoachingStaff = isCoachingStaffMember(activeTeam);
  const [declineReason, setDeclineReason] = useState("");
  const [noteCategory, setNoteCategory] =
    useState<TrainingNoteCategory>("SPORTING");
  const [noteContent, setNoteContent] = useState("");

  const eventQuery = useQuery({
    queryKey: queryKeys.event(teamId, eventId),
    queryFn: () => api.getEventDetail(teamId, eventId),
    enabled: Boolean(teamId && eventId),
    // Sofortige Anzeige aus dem (offline) gecachten Spielplan.
    placeholderData: () => {
      const list = queryClient.getQueryData<
        Awaited<ReturnType<typeof api.listTeamEvents>>
      >(queryKeys.events(teamId));
      const event = list?.events.find((e) => e.id === eventId);
      return event ? { event } : undefined;
    },
  });

  const isTrainingEvent = eventQuery.data?.event.type === "TRAINING";
  const isMatchEvent = Boolean(eventQuery.data?.event.matchDetails);

  const standingsQuery = useQuery({
    queryKey: queryKeys.standings(teamId || "-"),
    queryFn: () => api.getTeamStandings(teamId),
    enabled: Boolean(teamId && isMatchEvent),
  });

  const trainingQuery = useQuery({
    queryKey: queryKeys.eventTraining(teamId, eventId),
    queryFn: () => api.getEventTrainingPlan(teamId, eventId),
    enabled: Boolean(teamId && eventId && isTrainingEvent),
  });

  const carpools = useQuery({
    queryKey: queryKeys.carpools(teamId, eventId),
    queryFn: () => api.listCarpools(teamId, eventId),
    enabled: Boolean(teamId && eventId && !isTrainingEvent),
  });

  const rsvp = useMutation({
    mutationFn: (status: Exclude<RsvpStatus, "PENDING">) =>
      api.upsertRsvp(teamId, eventId, {
        memberId: activeMemberId!,
        status,
        declineReasonCategory: status === "DECLINED" ? "OTHER" : null,
        declineReason:
          status === "DECLINED" ? declineReason || undefined : undefined,
      }),
    onSuccess: (_data, status) => {
      trackMobileEvent({
        category: "Engagement",
        action: "rsvp_updated",
        name: status,
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.event(teamId, eventId),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.events(teamId) });
    },
  });

  const addNote = useMutation({
    mutationFn: () => {
      const planId = trainingQuery.data?.plan?.id;
      if (!planId) throw new Error("Kein Trainingsprogramm vorhanden.");
      return api.createTrainingSessionNote(teamId, planId, {
        category: noteCategory,
        content: noteContent.trim(),
      });
    },
    onSuccess: () => {
      setNoteContent("");
      void queryClient.invalidateQueries({
        queryKey: queryKeys.eventTraining(teamId, eventId),
      });
    },
  });

  const trainingPlan = trainingQuery.data?.plan ?? null;
  const carryOverNotes = trainingQuery.data?.carryOverNotes ?? [];
  const trainingSchedule = useMemo(
    () =>
      trainingPlan && eventQuery.data?.event
        ? computeTrainingSchedule(
            trainingPlan.blocks,
            eventQuery.data.event.startAt
          )
        : [],
    [trainingPlan, eventQuery.data]
  );

  if (eventQuery.isPending) return <Loading />;
  if (!eventQuery.data) return <ErrorState error={eventQuery.error} />;

  const event = eventQuery.data.event;
  const mine = event.attendances.find((a) => a.memberId === activeMemberId);
  const offline = rsvp.isPaused;
  const md = event.matchDetails;
  const standings = standingsQuery.data?.standings ?? null;
  const ownStanding =
    standings?.availability === "AVAILABLE" ? standings.ownStanding : null;
  const opponentStanding =
    standings?.availability === "AVAILABLE" && md
      ? findStandingRowForOpponent(standings.rows, md.opponentName)
      : null;

  const outcome = md ? getMatchOutcome(md) : null;
  const scoreText = md ? formatMatchScore(md) : null;
  const discrepancy = md ? hasOfficialScoreDiscrepancy(md) : false;
  const officialScoreText = md ? formatOfficialMatchScore(md) : null;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <Title>
            {event.isCancelled ? "ABGESAGT · " : ""}
            {event.title}
          </Title>
          <Muted>{formatDateTime(event.startAt)}</Muted>
          {event.meetingAt ? (
            <Muted>Treffpunkt: {formatDateTime(event.meetingAt)}</Muted>
          ) : null}
          {event.venue ? (
            <Body>
              {event.venue.name}
              {event.venue.address ? `\n${event.venue.address}` : ""}
            </Body>
          ) : null}
          {event.venue?.resinPolicy === "RESIN_FORBIDDEN" ? (
            <Text style={{ color: colors.warning }}>
              Harzverbot in dieser Halle
            </Text>
          ) : null}
          {md ? (
            <Body>
              {md.isHome ? "🏠 Heimspiel" : "🚌 Auswärtsspiel"} gegen{" "}
              {md.opponentName}
              {md.jerseySet ? `\nTrikots: ${md.jerseySet.name}` : ""}
            </Body>
          ) : null}
          {md && (ownStanding || opponentStanding) ? (
            <Muted>
              Tabelle:{" "}
              {ownStanding && ownStanding.rank !== null
                ? `Wir Pl. ${ownStanding.rank} (${ownStanding.plusPoints}:${ownStanding.minusPoints})`
                : "Wir"}
              {opponentStanding && opponentStanding.rank !== null
                ? ` · Gegner Pl. ${opponentStanding.rank} (${opponentStanding.plusPoints}:${opponentStanding.minusPoints})`
                : ""}
            </Muted>
          ) : null}
          {outcome && scoreText ? (
            <Text
              style={{
                color:
                  outcome === "WIN"
                    ? colors.success
                    : outcome === "LOSS"
                      ? colors.danger
                      : colors.warning,
                fontWeight: "700",
              }}
            >
              {MATCH_OUTCOME_LABELS[outcome]} · {scoreText}
            </Text>
          ) : null}
          {md?.scoreManuallyEdited && scoreText ? (
            <Text style={{ color: "#7dd3fc", fontSize: 12, fontWeight: "600" }}>
              ✎ Spielstand wurde manuell korrigiert
            </Text>
          ) : null}
          {discrepancy && officialScoreText ? (
            <View style={styles.discrepancyBox}>
              <Text style={styles.discrepancyTitle}>
                ⚠ Abweichung zum offiziell gemeldeten Ergebnis
              </Text>
              <Text style={styles.discrepancyText}>
                Lokal: {scoreText} · Offiziell (Liga): {officialScoreText}
              </Text>
            </View>
          ) : null}
          {event.description ? <Body>{event.description}</Body> : null}
          <Button
            label="In Kalender speichern"
            variant="secondary"
            onPress={() => {
              const start = new Date(event.startAt);
              const meeting = event.meetingAt ? new Date(event.meetingAt) : null;
              const useMeeting = Boolean(
                meeting && meeting.getTime() < start.getTime()
              );
              const calStart = useMeeting ? meeting! : start;
              const defaultMin =
                event.type === "TOURNAMENT"
                  ? 240
                  : event.type === "CLUB_EVENT"
                    ? 120
                    : 90;
              const calEnd = event.endAt
                ? new Date(event.endAt)
                : new Date(start.getTime() + defaultMin * 60_000);
              const startDe = formatGermanTime(start, {
                timeZone: GERMAN_TIME_ZONE,
              });
              const entry = {
                title: useMeeting
                  ? `${event.title} (${event.type === "MATCH" ? "Anwurf" : "Beginn"} ${startDe})`
                  : event.title,
                description: event.description ?? "",
                location: event.venue
                  ? [event.venue.name, event.venue.address]
                      .filter(Boolean)
                      .join(", ")
                  : null,
                startAt: calStart,
                endAt:
                  calEnd.getTime() > calStart.getTime()
                    ? calEnd
                    : new Date(calStart.getTime() + 60 * 60_000),
              };

              Alert.alert("In Kalender speichern", "Wie möchtest du diesen Termin übernehmen?", [
                {
                  text: "Google Kalender",
                  onPress: () =>
                    void Linking.openURL(buildGoogleSingleEventUrl(entry)),
                },
                {
                  text: "Outlook",
                  onPress: () =>
                    void Linking.openURL(buildOutlookSingleEventUrl(entry)),
                },
                {
                  text: "Alle Termine dauerhaft verbinden",
                  onPress: () => router.push("/kalender-sync"),
                },
                { text: "Abbrechen", style: "cancel" },
              ]);
            }}
          />
        </Card>

        {activeMemberId && !event.isCancelled ? (
          <Card>
            <Title>Deine Rückmeldung</Title>
            <Muted>Aktuell: {mine?.status ?? "PENDING"}</Muted>
            <View style={styles.rsvpRow}>
              <View style={styles.flex}>
                <Button
                  label="Zusage"
                  onPress={() => rsvp.mutate("ACCEPTED")}
                  loading={rsvp.isPending && rsvp.variables === "ACCEPTED"}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label="Vielleicht"
                  variant="secondary"
                  onPress={() => rsvp.mutate("MAYBE")}
                />
              </View>
              <View style={styles.flex}>
                <Button
                  label="Absage"
                  variant="danger"
                  onPress={() => rsvp.mutate("DECLINED")}
                />
              </View>
            </View>
            {event.requireDeclineReason ? (
              <TextInput
                style={styles.input}
                placeholder="Grund für Absage (optional)"
                placeholderTextColor={colors.textMuted}
                value={declineReason}
                onChangeText={setDeclineReason}
              />
            ) : null}
            {offline ? (
              <Text style={{ color: colors.warning }}>
                Offline – deine Rückmeldung wird gesendet, sobald du wieder
                Empfang hast.
              </Text>
            ) : null}
            {rsvp.isError ? (
              <Text style={{ color: colors.danger }}>
                {(rsvp.error as Error).message}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {/* Trainingsprogramm & Hallen-Ansicht (offline gecacht!) */}
        {isTrainingEvent && trainingPlan ? (
          <Card>
            <Title>Trainingsprogramm</Title>
            <Text style={styles.blockTitle}>{trainingPlan.title}</Text>
            <Muted>
              {trainingPlan.totalPlannedMinutes} /{" "}
              {trainingPlan.targetDurationMinutes} Min.
              {isCoachingStaff
                ? trainingPlan.isSharedWithTeam
                  ? " · Fürs Team veröffentlicht"
                  : " · Nur Trainer-Team"
                : ""}
            </Muted>
            {trainingPlan.focus ? (
              <Body>Schwerpunkt: {trainingPlan.focus}</Body>
            ) : null}
            {trainingPlan.teamNotice ? (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeTitle}>Hinweis vom Trainer</Text>
                <Text style={styles.noticeText}>{trainingPlan.teamNotice}</Text>
              </View>
            ) : null}
            {isCoachingStaff && trainingPlan.coachPrepNotes ? (
              <View style={styles.coachBox}>
                <Text style={styles.coachLabel}>
                  🔒 Interne Trainer-Absprache
                </Text>
                <Text style={styles.coachText}>
                  {trainingPlan.coachPrepNotes}
                </Text>
              </View>
            ) : null}
            {isCoachingStaff && trainingPlan.aggregatedEquipment.length > 0 ? (
              <Muted>
                Material: {trainingPlan.aggregatedEquipment.join(" · ")}
              </Muted>
            ) : null}

            {isCoachingStaff && carryOverNotes.length > 0 ? (
              <View style={styles.coachBox}>
                <Text style={styles.coachLabel}>
                  Mitnahme aus letzten Trainings
                </Text>
                {carryOverNotes.slice(0, 3).map((n) => (
                  <Text key={n.id} style={styles.coachText}>
                    • {TRAINING_NOTE_CATEGORY_LABELS[n.category]}: {n.content}
                  </Text>
                ))}
              </View>
            ) : null}

            <View style={styles.blockList}>
              {trainingSchedule.map((slot) => (
                <View key={slot.block.id} style={styles.blockCard}>
                  <Text style={styles.blockTitle}>
                    {slot.clockRange ? `${slot.clockRange} · ` : ""}
                    {slot.block.title} ({slot.durationMinutes} Min.)
                  </Text>
                  <Muted>
                    {TRAINING_PHASE_LABELS[slot.block.phase]}
                    {isCoachingStaff && slot.block.assignedCoachName
                      ? ` · Leitung: ${slot.block.assignedCoachName}`
                      : ""}
                    {slot.block.stationLabel
                      ? ` · ${slot.block.stationLabel}`
                      : ""}
                  </Muted>
                  {slot.exercises.map(({ exercise, clockRange }) => (
                    <View key={exercise.id} style={styles.exerciseRow}>
                      <Text style={styles.exerciseTitle}>
                        {clockRange ? `${clockRange} ` : ""}
                        {exercise.title} ({exercise.durationMinutes}m)
                      </Text>
                      {exercise.description || exercise.notes ? (
                        <Muted>{exercise.description ?? exercise.notes}</Muted>
                      ) : null}
                      {isCoachingStaff && exercise.coachingPoints ? (
                        <Text style={styles.coachingPoint}>
                          Coaching: {exercise.coachingPoints}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </Card>
        ) : null}

        {/* Nachbereitungs-Tagebuch direkt in der Halle (nur Trainer-Team) */}
        {isTrainingEvent && isCoachingStaff && trainingPlan ? (
          <Card>
            <Title>🔒 Trainer-Anmerkungen (Nachbereitung)</Title>
            <View style={styles.catRow}>
              {MOBILE_NOTE_CATEGORIES.map((cat) => {
                const active = noteCategory === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setNoteCategory(cat)}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text
                      style={[
                        styles.catChipText,
                        active && styles.catChipTextActive,
                      ]}
                    >
                      {TRAINING_NOTE_CATEGORY_LABELS[cat]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              style={[styles.input, styles.multilineInput]}
              multiline
              placeholder="Besondere Situation, Fazit oder Punkt fürs nächste Training…"
              placeholderTextColor={colors.textMuted}
              value={noteContent}
              onChangeText={setNoteContent}
            />
            <Button
              label="Anmerkung speichern"
              variant="secondary"
              disabled={noteContent.trim().length < 2}
              loading={addNote.isPending}
              onPress={() => addNote.mutate()}
            />
            {addNote.isError ? (
              <Text style={{ color: colors.danger }}>
                {(addNote.error as Error).message}
              </Text>
            ) : null}

            {trainingPlan.sessionNotes.map((n) => (
              <View key={n.id} style={styles.noteItem}>
                <Text style={styles.noteHeader}>
                  {TRAINING_NOTE_CATEGORY_LABELS[n.category]} · {n.authorName}
                  {n.isResolved ? " · Erledigt" : ""}
                </Text>
                <Body>{n.content}</Body>
              </View>
            ))}
          </Card>
        ) : null}

        <Card>
          <Title>
            Rückmeldungen ✓ {event.summary.accepted} · ? {event.summary.maybe} ·
            ✗ {event.summary.declined}
          </Title>
          {event.attendances.map((a) => (
            <View key={a.id} style={styles.personRow}>
              <UserAvatar
                src={a.memberAvatarUrl}
                firstName={a.memberFirstName}
                lastName={a.memberLastName}
                size="xs"
              />
              <View style={styles.flex}>
                <Muted>
                  {a.memberFirstName} {a.memberLastName}: {a.status}
                </Muted>
              </View>
            </View>
          ))}
        </Card>

        {!isTrainingEvent ? (
          <Card>
            <Title>Fahrgemeinschaften</Title>
            {(carpools.data?.carpools ?? []).map((c) => (
              <View key={c.id} style={styles.carpool}>
                <View style={styles.personRow}>
                  <UserAvatar
                    src={c.driverAvatarUrl}
                    firstName={c.driverFirstName}
                    lastName={c.driverLastName}
                    size="sm"
                  />
                  <View style={styles.flex}>
                    <Body>
                      {c.driverFirstName} {c.driverLastName} · ab{" "}
                      {c.departureLocation}
                    </Body>
                    <Muted>
                      {c.departureTime
                        ? `${formatDepartureTime(c.departureTime)} · `
                        : ""}
                      {c.availableSeats}/{c.totalSeats} Plätze frei
                    </Muted>
                  </View>
                </View>
                {c.bookings.length > 0 ? (
                  <View style={styles.passengerRow}>
                    {c.bookings.map((b) => (
                      <View key={b.id} style={styles.passengerChip}>
                        <UserAvatar
                          src={b.passengerAvatarUrl}
                          firstName={b.passengerFirstName}
                          lastName={b.passengerLastName}
                          size="2xs"
                        />
                        <Text style={styles.passengerText}>
                          {b.passengerFirstName} {b.passengerLastName}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
            {carpools.data?.carpools.length === 0 ? (
              <Muted>Noch keine Fahrgemeinschaften.</Muted>
            ) : null}
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing(4), gap: spacing(4) },
  rsvpRow: { flexDirection: "row", gap: spacing(2) },
  flex: { flex: 1 },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
  },
  passengerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing(1.5),
    paddingLeft: spacing(10),
  },
  passengerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    paddingLeft: spacing(1),
    paddingRight: spacing(2.5),
    paddingVertical: spacing(0.75),
  },
  passengerText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    color: colors.text,
    paddingHorizontal: spacing(3),
    minHeight: 44,
  },
  multilineInput: {
    minHeight: 72,
    paddingVertical: spacing(2.5),
    textAlignVertical: "top",
  },
  carpool: { gap: spacing(1.5) },
  discrepancyBox: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: "rgba(245, 158, 11, 0.16)",
    padding: spacing(2.5),
    gap: spacing(0.5),
  },
  discrepancyTitle: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: "700",
  },
  discrepancyText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  noticeBox: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: "rgba(217, 93, 36, 0.12)",
    padding: spacing(2.5),
    gap: spacing(0.5),
  },
  noticeTitle: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  noticeText: {
    color: colors.text,
    fontSize: 13,
  },
  coachBox: {
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    padding: spacing(2.5),
    gap: spacing(1),
  },
  coachLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  coachText: {
    color: colors.text,
    fontSize: 13,
  },
  blockList: { gap: spacing(2.5), marginTop: spacing(1) },
  blockCard: {
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    padding: spacing(3),
    gap: spacing(1.5),
  },
  blockTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
  exerciseRow: {
    borderTopWidth: 1,
    borderTopColor: "rgba(148, 163, 184, 0.2)",
    paddingTop: spacing(1.5),
    gap: spacing(0.5),
  },
  exerciseTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  coachingPoint: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "500",
  },
  catRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing(1.5),
  },
  catChip: {
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1.5),
  },
  catChipActive: {
    backgroundColor: colors.primary,
  },
  catChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  catChipTextActive: {
    color: "#ffffff",
  },
  noteItem: {
    borderTopWidth: 1,
    borderTopColor: "rgba(148, 163, 184, 0.2)",
    paddingTop: spacing(2),
    gap: spacing(0.5),
  },
  noteHeader: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
});
