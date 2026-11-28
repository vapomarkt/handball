import { useMutation, useQuery } from "@tanstack/react-query";
import {
  formatDepartureTime,
  formatMatchScore,
  formatOfficialMatchScore,
  getMatchOutcome,
  hasOfficialScoreDiscrepancy,
  MATCH_OUTCOME_LABELS,
  type RsvpStatus,
} from "@throwoff/shared";
import { useLocalSearchParams } from "expo-router";
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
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
import { queryClient, queryKeys } from "../../src/lib/query-client";
import { colors, radius, spacing } from "../../src/theme";

export default function EventDetailScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const { activeTeam, activeMemberId } = useActiveTeam();
  const teamId = activeTeam?.teamId ?? "";
  const [declineReason, setDeclineReason] = useState("");

  const eventQuery = useQuery({
    queryKey: queryKeys.event(teamId, eventId),
    queryFn: () => api.getEventDetail(teamId, eventId),
    enabled: Boolean(teamId && eventId),
    // Sofortige Anzeige aus dem (offline) gecachten Spielplan.
    placeholderData: () => {
      const list = queryClient.getQueryData<Awaited<ReturnType<typeof api.listTeamEvents>>>(
        queryKeys.events(teamId)
      );
      const event = list?.events.find((e) => e.id === eventId);
      return event ? { event } : undefined;
    },
  });

  const carpools = useQuery({
    queryKey: queryKeys.carpools(teamId, eventId),
    queryFn: () => api.listCarpools(teamId, eventId),
    enabled: Boolean(teamId && eventId),
  });

  const rsvp = useMutation({
    mutationFn: (status: Exclude<RsvpStatus, "PENDING">) =>
      api.upsertRsvp(teamId, eventId, {
        memberId: activeMemberId!,
        status,
        declineReasonCategory: status === "DECLINED" ? "OTHER" : null,
        declineReason: status === "DECLINED" ? declineReason || undefined : undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.event(teamId, eventId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.events(teamId) });
    },
  });

  if (eventQuery.isPending) return <Loading />;
  if (!eventQuery.data) return <ErrorState error={eventQuery.error} />;

  const event = eventQuery.data.event;
  const mine = event.attendances.find((a) => a.memberId === activeMemberId);
  const offline = rsvp.isPaused;
  const md = event.matchDetails;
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
          {event.meetingAt ? <Muted>Treffpunkt: {formatDateTime(event.meetingAt)}</Muted> : null}
          {event.venue ? (
            <Body>
              {event.venue.name}
              {event.venue.address ? `\n${event.venue.address}` : ""}
            </Body>
          ) : null}
          {event.venue?.resinPolicy === "RESIN_FORBIDDEN" ? (
            <Text style={{ color: colors.warning }}>Harzverbot in dieser Halle</Text>
          ) : null}
          {md ? (
            <Body>
              {md.isHome ? "🏠 Heimspiel" : "🚌 Auswärtsspiel"} gegen{" "}
              {md.opponentName}
              {md.jerseySet ? `\nTrikots: ${md.jerseySet.name}` : ""}
            </Body>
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
        </Card>

        {activeMemberId && !event.isCancelled ? (
          <Card>
            <Title>Deine Rückmeldung</Title>
            <Muted>Aktuell: {mine?.status ?? "PENDING"}</Muted>
            <View style={styles.rsvpRow}>
              <View style={styles.flex}>
                <Button label="Zusage" onPress={() => rsvp.mutate("ACCEPTED")} loading={rsvp.isPending && rsvp.variables === "ACCEPTED"} />
              </View>
              <View style={styles.flex}>
                <Button label="Vielleicht" variant="secondary" onPress={() => rsvp.mutate("MAYBE")} />
              </View>
              <View style={styles.flex}>
                <Button label="Absage" variant="danger" onPress={() => rsvp.mutate("DECLINED")} />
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
                Offline – deine Rückmeldung wird gesendet, sobald du wieder Empfang hast.
              </Text>
            ) : null}
            {rsvp.isError ? (
              <Text style={{ color: colors.danger }}>{(rsvp.error as Error).message}</Text>
            ) : null}
          </Card>
        ) : null}

        <Card>
          <Title>
            Rückmeldungen ✓ {event.summary.accepted} · ? {event.summary.maybe} · ✗ {event.summary.declined}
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
                    {c.driverFirstName} {c.driverLastName} · ab {c.departureLocation}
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
          {carpools.data?.carpools.length === 0 ? <Muted>Noch keine Fahrgemeinschaften.</Muted> : null}
        </Card>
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
});
