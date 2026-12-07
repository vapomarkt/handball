import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  COMPETITION_STATUS_LABELS,
  computeHeadToHeadHint,
  formatGermanDate,
  formatGermanTime,
  formatMatchScore,
  formatOfficialMatchScore,
  getMatchOutcome,
  hasOfficialScoreDiscrepancy,
  isStaffMember,
  MATCH_OUTCOME_LABELS,
  STANDING_ENTRY_STATUS_LABELS,
  STANDING_ZONE_LABELS,
  type EventDTO,
  type LeagueStandingRowDTO,
  type MatchOutcome,
  type StandingZoneType,
} from "@throwoff/shared";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  Card,
  EmptyState,
  ErrorState,
  Loading,
  Muted,
  Screen,
  Title,
  formatDateTime,
} from "../../src/components/ui";
import { useActiveTeam } from "../../src/lib/active-team";
import { api } from "../../src/lib/api";
import { queryKeys } from "../../src/lib/query-client";
import { colors, radius, spacing } from "../../src/theme";

const TYPE_LABEL: Record<EventDTO["type"], string> = {
  TRAINING: "Training",
  MATCH: "Punktspiel",
  TOURNAMENT: "Turnier",
  CLUB_EVENT: "Verein",
};

const STATUS_LABEL = {
  ACCEPTED: { text: "Zugesagt", color: colors.success },
  DECLINED: { text: "Abgesagt", color: colors.danger },
  MAYBE: { text: "Vielleicht", color: colors.warning },
  PENDING: { text: "Offen", color: colors.textMuted },
} as const;

const OUTCOME_COLORS: Record<MatchOutcome, { bg: string; text: string }> = {
  WIN: { bg: "rgba(34, 197, 94, 0.18)", text: colors.success },
  LOSS: { bg: "rgba(239, 68, 68, 0.18)", text: colors.danger },
  DRAW: { bg: "rgba(245, 158, 11, 0.18)", text: colors.warning },
};

const ZONE_COLOR: Record<StandingZoneType, string> = {
  PROMOTION: colors.success,
  PLAYOFF: colors.warning,
  RELEGATION: colors.danger,
};

export default function TermineScreen() {
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const { activeTeam, activeMemberId } = useActiveTeam();
  const teamId = activeTeam?.teamId;
  const isStaff = isStaffMember(activeTeam);
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"events" | "table">(
    tabParam === "table" ? "table" : "events"
  );
  const [showPast, setShowPast] = useState(false);
  const [selectedCompetitionId, setSelectedCompetitionId] = useState<
    string | null
  >(null);
  const [selectedRow, setSelectedRow] = useState<LeagueStandingRowDTO | null>(
    null
  );

  useEffect(() => {
    if (tabParam === "table") {
      setActiveTab("table");
    }
  }, [tabParam]);

  const query = useQuery({
    queryKey: queryKeys.events(teamId ?? "-"),
    queryFn: () => api.listTeamEvents(teamId!),
    enabled: Boolean(teamId),
  });

  const standingsQuery = useQuery({
    queryKey: queryKeys.standings(teamId ?? "-", selectedCompetitionId),
    queryFn: () =>
      api.getTeamStandings(teamId!, { competitionId: selectedCompetitionId }),
    enabled: Boolean(teamId),
  });

  const competitionActionMutation = useMutation({
    mutationFn: (vars: {
      linkId: string;
      action: "ACKNOWLEDGE" | "CONFIRM" | "DISMISS";
    }) => api.updateTeamCompetition(teamId!, vars.linkId, vars.action),
    onSuccess: async () => {
      setSelectedCompetitionId(null);
      if (teamId) {
        await queryClient.invalidateQueries({
          queryKey: ["teams", teamId, "standings"],
        });
        await queryClient.invalidateQueries({
          queryKey: queryKeys.events(teamId),
        });
      }
    },
  });

  if (!teamId) return <EmptyState text="Kein Team ausgewählt." />;
  if (query.isPending) return <Loading />;
  if (query.isError && !query.data) return <ErrorState error={query.error} />;

  const standings = standingsQuery.data?.standings ?? null;
  const tableCompetitions = (standings?.competitions ?? []).filter(
    (c) => c.hasTable && c.status !== "DISMISSED" && c.status !== "PENDING_REVIEW"
  );
  const showTableTab =
    isStaff || standings?.availability === "AVAILABLE";
  const effectiveTab =
    !showTableTab && activeTab === "table" ? "events" : activeTab;

  const since = Date.now() - 1000 * 60 * 60 * 6;
  const events = (query.data?.events ?? [])
    .filter((e) => (showPast ? true : new Date(e.startAt).getTime() >= since))
    .sort((a, b) => a.startAt.localeCompare(b.startAt));

  return (
    <Screen>
      {showTableTab ? (
        <View style={styles.segmentedBar}>
          <Pressable
            onPress={() => setActiveTab("events")}
            style={[
              styles.segmentedItem,
              effectiveTab === "events" && styles.segmentedItemActive,
            ]}
          >
            <Text
              style={[
                styles.segmentedText,
                effectiveTab === "events" && styles.segmentedTextActive,
              ]}
            >
              Termine ({events.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setActiveTab("table")}
            style={[
              styles.segmentedItem,
              effectiveTab === "table" && styles.segmentedItemActive,
            ]}
          >
            <Text
              style={[
                styles.segmentedText,
                effectiveTab === "table" && styles.segmentedTextActive,
              ]}
            >
              Tabelle
            </Text>
          </Pressable>
        </View>
      ) : null}

      {effectiveTab === "events" ? (
        <>
          <View style={styles.filterBar}>
            <Pressable
              onPress={() => setShowPast(false)}
              style={[styles.filterPill, !showPast && styles.filterPillActive]}
            >
              <Text
                style={[styles.filterText, !showPast && styles.filterTextActive]}
              >
                Anstehend
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setShowPast(true)}
              style={[styles.filterPill, showPast && styles.filterPillActive]}
            >
              <Text
                style={[styles.filterText, showPast && styles.filterTextActive]}
              >
                Alle
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/kalender-sync")}
              style={[styles.filterPill, { marginLeft: "auto" }]}
            >
              <Text style={styles.filterText}>📅 Kalender</Text>
            </Pressable>
          </View>

          <FlatList
            data={events}
            keyExtractor={(e) => e.id}
            contentContainerStyle={styles.list}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching}
                onRefresh={() => void query.refetch()}
                tintColor={colors.primary}
              />
            }
            ListEmptyComponent={<EmptyState text="Keine passenden Termine." />}
            renderItem={({ item }) => {
              const mine = item.attendances.find(
                (a) => a.memberId === activeMemberId
              );
              const status = STATUS_LABEL[mine?.status ?? "PENDING"];
              const md = item.matchDetails;
              const outcome = md ? getMatchOutcome(md) : null;
              const scoreText = md ? formatMatchScore(md) : null;
              const discrepancy = md ? hasOfficialScoreDiscrepancy(md) : false;
              const officialScore = md ? formatOfficialMatchScore(md) : null;

              return (
                <Pressable
                  onPress={() => router.push(`/termine/${item.id}`)}
                  style={[
                    styles.row,
                    md && (md.isHome ? styles.rowHome : styles.rowAway),
                    item.isCancelled && styles.cancelled,
                  ]}
                >
                  <View style={styles.rowMain}>
                    <View style={styles.badgeRow}>
                      {md ? (
                        <View
                          style={[
                            styles.locationBadge,
                            md.isHome ? styles.homeBadge : styles.awayBadge,
                          ]}
                        >
                          <Text style={styles.locationBadgeText}>
                            {md.isHome ? "🏠 Heim" : "🚌 Auswärts"}
                          </Text>
                        </View>
                      ) : null}
                      {outcome && scoreText ? (
                        <View
                          style={[
                            styles.outcomeBadge,
                            { backgroundColor: OUTCOME_COLORS[outcome].bg },
                          ]}
                        >
                          <Text
                            style={[
                              styles.outcomeBadgeText,
                              { color: OUTCOME_COLORS[outcome].text },
                            ]}
                          >
                            {MATCH_OUTCOME_LABELS[outcome]} · {scoreText}
                          </Text>
                        </View>
                      ) : null}
                      {md?.scoreManuallyEdited && scoreText ? (
                        <View style={styles.manualBadge}>
                          <Text style={styles.manualBadgeText}>
                            ✎ Manuell korrigiert
                          </Text>
                        </View>
                      ) : null}
                      {discrepancy && officialScore ? (
                        <View style={styles.discrepancyBadge}>
                          <Text style={styles.discrepancyBadgeText}>
                            ⚠ Abweichung · Offiziell {officialScore}
                          </Text>
                        </View>
                      ) : null}
                      {!md ? (
                        <Text style={styles.type}>{TYPE_LABEL[item.type]}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.title}>
                      {item.isCancelled ? "ABGESAGT · " : ""}
                      {item.title}
                    </Text>
                    <Muted>
                      {formatDateTime(item.startAt)}
                      {item.venue ? ` · ${item.venue.name}` : ""}
                    </Muted>
                  </View>
                  <View style={styles.rowSide}>
                    <Text style={[styles.status, { color: status.color }]}>
                      {status.text}
                    </Text>
                    <Muted>
                      ✓ {item.summary.accepted} · ✗ {item.summary.declined}
                    </Muted>
                  </View>
                </Pressable>
              );
            }}
          />
        </>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={standingsQuery.isRefetching}
              onRefresh={() => void standingsQuery.refetch()}
              tintColor={colors.primary}
            />
          }
        >
          {standingsQuery.isPending && !standings ? (
            <Loading />
          ) : !standings || standings.rows.length === 0 ? (
            <>
              {isStaff && standings?.recentAutoTransition ? (
                <View style={styles.transitionBanner}>
                  <Text style={styles.transitionTitle}>
                    Neue Staffel automatisch erkannt
                  </Text>
                  <Text style={styles.transitionBody}>
                    „{standings.recentAutoTransition.groupName}“ wurde
                    automatisch eingerichtet. Stimmt das so?
                  </Text>
                  <View style={styles.transitionActions}>
                    <Pressable
                      onPress={() =>
                        competitionActionMutation.mutate({
                          linkId: standings.recentAutoTransition!.id,
                          action: "ACKNOWLEDGE",
                        })
                      }
                      style={styles.transitionPrimaryBtn}
                    >
                      <Text style={styles.transitionPrimaryText}>Passt so</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        competitionActionMutation.mutate({
                          linkId: standings.recentAutoTransition!.id,
                          action: "DISMISS",
                        })
                      }
                      style={styles.transitionGhostBtn}
                    >
                      <Text style={styles.transitionGhostText}>Rückgängig</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {isStaff &&
                (standings?.pendingTransitions ?? []).map((pending) => (
                  <View key={pending.id} style={styles.pendingBanner}>
                    <Text style={styles.transitionTitle}>
                      Neue Staffel bitte kurz prüfen
                    </Text>
                    <Text style={styles.transitionBody}>
                      Gehört {standings?.teamName} zu „{pending.groupName}“?
                    </Text>
                    <View style={styles.transitionActions}>
                      <Pressable
                        onPress={() =>
                          competitionActionMutation.mutate({
                            linkId: pending.id,
                            action: "CONFIRM",
                          })
                        }
                        style={styles.transitionPrimaryBtn}
                      >
                        <Text style={styles.transitionPrimaryText}>
                          Ja, übernehmen
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          competitionActionMutation.mutate({
                            linkId: pending.id,
                            action: "DISMISS",
                          })
                        }
                        style={styles.transitionGhostBtn}
                      >
                        <Text style={styles.transitionGhostText}>
                          Ignorieren
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}

              <EmptyState
                text={
                  standings?.availability === "NOT_APPLICABLE_YOUTH"
                    ? "Im Kinderhandball führt der Verband bewusst keine offizielle Wertungstabelle."
                    : "Noch keine offizielle Liga-Tabelle synchronisiert."
                }
              />
            </>
          ) : (
            <>
              {isStaff && standings.recentAutoTransition ? (
                <View style={styles.transitionBanner}>
                  <Text style={styles.transitionTitle}>
                    Neue Staffel automatisch erkannt
                  </Text>
                  <Text style={styles.transitionBody}>
                    „{standings.recentAutoTransition.groupName}“ wurde
                    automatisch eingerichtet. Stimmt das so?
                  </Text>
                  <View style={styles.transitionActions}>
                    <Pressable
                      onPress={() =>
                        competitionActionMutation.mutate({
                          linkId: standings.recentAutoTransition!.id,
                          action: "ACKNOWLEDGE",
                        })
                      }
                      style={styles.transitionPrimaryBtn}
                    >
                      <Text style={styles.transitionPrimaryText}>Passt so</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        competitionActionMutation.mutate({
                          linkId: standings.recentAutoTransition!.id,
                          action: "DISMISS",
                        })
                      }
                      style={styles.transitionGhostBtn}
                    >
                      <Text style={styles.transitionGhostText}>Rückgängig</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {isStaff &&
                (standings.pendingTransitions ?? []).map((pending) => (
                  <View key={pending.id} style={styles.pendingBanner}>
                    <Text style={styles.transitionTitle}>
                      Neue Staffel bitte kurz prüfen
                    </Text>
                    <Text style={styles.transitionBody}>
                      Gehört {standings.teamName} zu „{pending.groupName}“?
                    </Text>
                    <View style={styles.transitionActions}>
                      <Pressable
                        onPress={() =>
                          competitionActionMutation.mutate({
                            linkId: pending.id,
                            action: "CONFIRM",
                          })
                        }
                        style={styles.transitionPrimaryBtn}
                      >
                        <Text style={styles.transitionPrimaryText}>
                          Ja, übernehmen
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() =>
                          competitionActionMutation.mutate({
                            linkId: pending.id,
                            action: "DISMISS",
                          })
                        }
                        style={styles.transitionGhostBtn}
                      >
                        <Text style={styles.transitionGhostText}>
                          Ignorieren
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}

              {tableCompetitions.length >= 2 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.compSwitcherRow}
                >
                  {tableCompetitions.map((comp) => {
                    const isSelected =
                      comp.id ===
                      (selectedCompetitionId ?? standings.activeCompetitionId);
                    return (
                      <Pressable
                        key={comp.id}
                        onPress={() => setSelectedCompetitionId(comp.id)}
                        style={[
                          styles.compPill,
                          isSelected && styles.compPillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.compPillText,
                            isSelected && styles.compPillTextActive,
                          ]}
                        >
                          {comp.groupName} (
                          {COMPETITION_STATUS_LABELS[comp.status]})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              <Card>
                <View style={styles.standingsSummaryRow}>
                  <View style={styles.standingsRankBox}>
                    <Text style={styles.standingsRankText}>
                      {standings.ownStanding?.rank != null
                        ? `${standings.ownStanding.rank}.`
                        : "–"}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={1}>
                      {standings.group?.name ?? standings.teamName}
                    </Text>
                    <Muted>
                      {standings.ownStanding?.rank != null
                        ? `Platz ${standings.ownStanding.rank} von ${standings.activeTeamCount}`
                        : `${standings.activeTeamCount} Teams`}
                      {standings.totalScheduledMatches != null &&
                      standings.ownStanding != null &&
                      standings.remainingMatches != null
                        ? ` · ${standings.ownStanding.played}/${standings.totalScheduledMatches} Sp.`
                        : ""}
                    </Muted>
                  </View>
                  {standings.ownStanding ? (
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.standingsPointsBig}>
                        {standings.ownStanding.plusPoints}:
                        {standings.ownStanding.minusPoints}
                      </Text>
                      <Muted>
                        Diff{" "}
                        {standings.ownStanding.goalDiff > 0
                          ? `+${standings.ownStanding.goalDiff}`
                          : standings.ownStanding.goalDiff}
                      </Muted>
                    </View>
                  ) : null}
                </View>

                {standings.nextOpponentStanding ? (
                  <View style={{ marginTop: spacing(2) }}>
                    <Muted>
                      Nächster Gegner: {standings.nextOpponentStanding.teamName}
                      {standings.nextOpponentStanding.rank != null
                        ? ` (Pl. ${standings.nextOpponentStanding.rank} · ${standings.nextOpponentStanding.plusPoints}:${standings.nextOpponentStanding.minusPoints})`
                        : ""}
                    </Muted>
                  </View>
                ) : null}
              </Card>

              {standings.staleHint?.hasNewerLocalResult ? (
                <View style={styles.staleBox}>
                  <Text style={styles.staleText}>
                    Euer {standings.staleHint.latestLocalMatchScore} gegen{" "}
                    {standings.staleHint.latestLocalMatchOpponent} ist in der
                    offiziellen Tabelle evtl. noch nicht verrechnet.
                  </Text>
                </View>
              ) : null}

              <View style={styles.tableCard}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.th, styles.colRank]}>#</Text>
                  <Text style={[styles.th, styles.colTeam]}>Mannschaft</Text>
                  <Text style={[styles.th, styles.colSp]}>Sp</Text>
                  <Text style={[styles.th, styles.colDiff]}>Diff</Text>
                  <Text style={[styles.th, styles.colPkt]}>Pkt</Text>
                </View>

                {standings.rows.map((row) => {
                  const isInactive = row.status !== "ACTIVE";
                  const diffLabel =
                    row.goalDiff > 0 ? `+${row.goalDiff}` : String(row.goalDiff);
                  const accentColor = row.isOwnTeam
                    ? colors.primary
                    : row.zoneType
                      ? ZONE_COLOR[row.zoneType]
                      : "transparent";

                  return (
                    <Pressable
                      key={row.id}
                      onPress={() => setSelectedRow(row)}
                      style={[
                        styles.tableRow,
                        { borderLeftColor: accentColor },
                        row.isOwnTeam && styles.tableRowOwn,
                        isInactive && { opacity: 0.6 },
                      ]}
                    >
                      <Text style={[styles.tdMono, styles.colRank]}>
                        {row.status === "ACTIVE" && row.rank != null
                          ? row.rank
                          : "–"}
                      </Text>
                      <View style={styles.colTeam}>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.tdTeam,
                            row.isOwnTeam && styles.tdTeamOwn,
                          ]}
                        >
                          {row.teamName}
                        </Text>
                        {row.isNextOpponent ? (
                          <Text style={styles.tdSubHighlight} numberOfLines={1}>
                            Nächster Gegner
                            {row.nextMatchAt
                              ? ` · ${formatGermanDate(row.nextMatchAt, {
                                  includeWeekday: true,
                                })}`
                              : ""}
                          </Text>
                        ) : row.status === "OUT_OF_COMPETITION" ? (
                          <Text style={styles.tdSub}>Außer Konkurrenz (a.K.)</Text>
                        ) : row.status === "WITHDRAWN" ? (
                          <Text style={styles.tdSub}>Zurückgezogen</Text>
                        ) : null}
                      </View>
                      <Text style={[styles.tdMono, styles.colSp]}>
                        {row.played}
                      </Text>
                      <Text
                        style={[
                          styles.tdMono,
                          styles.colDiff,
                          row.goalDiff > 0 && { color: colors.success },
                          row.goalDiff < 0 && { color: colors.danger },
                        ]}
                      >
                        {diffLabel}
                      </Text>
                      <Text style={[styles.tdPoints, styles.colPkt]}>
                        {row.plusPoints}:{row.minusPoints}
                        {row.pointAdjustmentNote ? "*" : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.tableFooter}>
                <Muted>
                  {standings.syncedAt
                    ? `Stand: ${formatGermanDate(standings.syncedAt, {
                        includeWeekday: true,
                      })}, ${formatGermanTime(standings.syncedAt)} Uhr`
                    : "Stand: unbekannt"}
                </Muted>
                <Muted>
                  Sp = Spiele · Pkt = Plus:Minus (Sieg 2:0, Remis 1:1) · Tippe auf
                  eine Zeile für Details.
                </Muted>
              </View>
            </>
          )}
        </ScrollView>
      )}

      {/* Progressive Disclosure: Zeilen-Detail-Modal */}
      <Modal
        visible={Boolean(selectedRow)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedRow(null)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setSelectedRow(null)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            {selectedRow && standings ? (
              <View style={{ gap: spacing(3) }}>
                <View>
                  <Title>{selectedRow.teamName}</Title>
                  <Muted>
                    {selectedRow.status === "ACTIVE" && selectedRow.rank != null
                      ? `Platz ${selectedRow.rank} von ${standings.activeTeamCount}`
                      : STANDING_ENTRY_STATUS_LABELS[selectedRow.status]}
                    {selectedRow.zoneType
                      ? ` · ${STANDING_ZONE_LABELS[selectedRow.zoneType]}`
                      : ""}
                  </Muted>
                </View>

                <View style={styles.detailGrid}>
                  <View style={styles.detailBox}>
                    <Muted>Punkte</Muted>
                    <Text style={styles.detailVal}>
                      {selectedRow.plusPoints}:{selectedRow.minusPoints}
                    </Text>
                  </View>
                  <View style={styles.detailBox}>
                    <Muted>S-U-N</Muted>
                    <Text style={styles.detailVal}>
                      {selectedRow.wins}-{selectedRow.draws}-{selectedRow.losses}
                    </Text>
                  </View>
                  <View style={styles.detailBox}>
                    <Muted>Tore</Muted>
                    <Text style={styles.detailVal}>
                      {selectedRow.goalsFor}:{selectedRow.goalsAgainst}
                    </Text>
                  </View>
                </View>

                {isStaff &&
                selectedRow.avgGoalsFor != null &&
                selectedRow.avgGoalsAgainst != null ? (
                  <Muted>
                    Ø Tore/Spiel:{" "}
                    {selectedRow.avgGoalsFor.toFixed(1).replace(".", ",")} :{" "}
                    {selectedRow.avgGoalsAgainst.toFixed(1).replace(".", ",")}
                  </Muted>
                ) : null}

                {isStaff && !selectedRow.isOwnTeam
                  ? (() => {
                      const hint = computeHeadToHeadHint(
                        selectedRow.directMatches
                      );
                      return hint ? <Muted>{hint}</Muted> : null;
                    })()
                  : null}

                {selectedRow.directMatches.length > 0 ? (
                  <View style={{ gap: spacing(1.5) }}>
                    <Text style={styles.detailSectionTitle}>
                      Unsere Spiele gegen {selectedRow.teamName}
                    </Text>
                    {selectedRow.directMatches.map((m) => (
                      <Pressable
                        key={m.eventId}
                        onPress={() => {
                          setSelectedRow(null);
                          router.push(`/termine/${m.eventId}`);
                        }}
                        style={styles.directMatchRow}
                      >
                        <Text style={styles.tdTeam}>
                          {m.isHome ? "Heim" : "Ausw."} ·{" "}
                          {formatGermanDate(m.startAt, { includeWeekday: true })}
                        </Text>
                        <Text style={styles.tdPoints}>
                          {m.scoreText ?? `${formatGermanTime(m.startAt)} Uhr`}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <Pressable
                  onPress={() => setSelectedRow(null)}
                  style={styles.modalCloseBtn}
                >
                  <Text style={styles.modalCloseText}>Schließen</Text>
                </Pressable>
              </View>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  segmentedBar: {
    flexDirection: "row",
    marginHorizontal: spacing(4),
    marginTop: spacing(3),
    padding: 3,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentedItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing(2),
    borderRadius: radius.sm,
  },
  segmentedItemActive: {
    backgroundColor: colors.surfaceAlt,
  },
  segmentedText: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: "600",
  },
  segmentedTextActive: {
    color: colors.text,
    fontWeight: "700",
  },
  filterBar: {
    flexDirection: "row",
    gap: spacing(2),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
  },
  filterPill: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
  },
  filterPillActive: {
    borderColor: colors.primary,
    backgroundColor: "rgba(217, 93, 36, 0.16)",
  },
  filterText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  filterTextActive: { color: colors.primary },
  list: { padding: spacing(4), gap: spacing(3) },
  row: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing(4),
    gap: spacing(3),
  },
  rowHome: { borderLeftWidth: 4, borderLeftColor: colors.primary },
  rowAway: { borderLeftWidth: 4, borderLeftColor: colors.textMuted },
  cancelled: { opacity: 0.55 },
  rowMain: { flex: 1, gap: spacing(1) },
  rowSide: { alignItems: "flex-end", gap: spacing(1) },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing(1.5),
  },
  locationBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
  },
  homeBadge: { backgroundColor: colors.primary },
  awayBadge: { backgroundColor: colors.surfaceAlt },
  locationBadgeText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  outcomeBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
  },
  outcomeBadgeText: { fontSize: 11, fontWeight: "700" },
  manualBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
    backgroundColor: "rgba(125, 211, 252, 0.15)",
  },
  manualBadgeText: { color: "#7dd3fc", fontSize: 11, fontWeight: "600" },
  discrepancyBadge: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
    backgroundColor: "rgba(245, 158, 11, 0.2)",
  },
  discrepancyBadgeText: {
    color: colors.warning,
    fontSize: 11,
    fontWeight: "700",
  },
  type: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  title: { color: colors.text, fontSize: 15, fontWeight: "700" },
  status: { fontSize: 12, fontWeight: "700" },
  standingsSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
  },
  standingsRankBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: "rgba(217, 93, 36, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  standingsRankText: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: "800",
  },
  standingsPointsBig: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
  },
  staleBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.4)",
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    padding: spacing(3),
  },
  staleText: { color: colors.warning, fontSize: 12, lineHeight: 17 },
  tableCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing(2.5),
    paddingHorizontal: spacing(3),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  th: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingVertical: spacing(2.5),
    paddingRight: spacing(3),
    paddingLeft: spacing(2.5),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderLeftWidth: 3,
  },
  tableRowOwn: {
    backgroundColor: "rgba(217, 93, 36, 0.12)",
  },
  colRank: { width: 26, textAlign: "center" },
  colTeam: { flex: 1, paddingHorizontal: spacing(1.5) },
  colSp: { width: 28, textAlign: "right" },
  colDiff: { width: 38, textAlign: "right" },
  colPkt: { width: 48, textAlign: "right" },
  tdMono: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  tdTeam: { color: colors.text, fontSize: 13, fontWeight: "500" },
  tdTeamOwn: { fontWeight: "800" },
  tdSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  tdSubHighlight: { color: colors.primary, fontSize: 11, fontWeight: "600", marginTop: 2 },
  tdPoints: { color: colors.text, fontSize: 13, fontWeight: "800" },
  tableFooter: { gap: spacing(1), paddingHorizontal: spacing(1) },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(5),
  },
  detailGrid: { flexDirection: "row", gap: spacing(2) },
  detailBox: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing(3),
    gap: 2,
  },
  detailVal: { color: colors.text, fontSize: 16, fontWeight: "800" },
  detailSectionTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  directMatchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: spacing(2),
    paddingHorizontal: spacing(3),
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
  },
  modalCloseBtn: {
    marginTop: spacing(1),
    alignItems: "center",
    paddingVertical: spacing(3),
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceAlt,
  },
  modalCloseText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  transitionBanner: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(217, 93, 36, 0.35)",
    backgroundColor: "rgba(217, 93, 36, 0.1)",
    padding: spacing(3.5),
    gap: spacing(2),
  },
  pendingBanner: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
    backgroundColor: "rgba(245, 158, 11, 0.1)",
    padding: spacing(3.5),
    gap: spacing(2),
  },
  transitionTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  transitionBody: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  transitionActions: {
    flexDirection: "row",
    gap: spacing(2),
    flexWrap: "wrap",
  },
  transitionPrimaryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.75),
    borderRadius: radius.sm,
  },
  transitionPrimaryText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  transitionGhostBtn: {
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.75),
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  transitionGhostText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  compSwitcherRow: {
    flexDirection: "row",
    gap: spacing(2),
    paddingBottom: spacing(1),
  },
  compPill: {
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.75),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  compPillActive: {
    borderColor: colors.primary,
    backgroundColor: "rgba(217, 93, 36, 0.14)",
  },
  compPillText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  compPillTextActive: {
    color: colors.primary,
    fontWeight: "700",
  },
});
