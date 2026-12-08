import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  COMPETITION_STATUS_LABELS,
  computeHeadToHeadHint,
  formatGermanDate,
  formatGermanTime,
  isStaffMember,
  MATCH_DECIDED_BY_LABELS,
  STANDING_ENTRY_STATUS_LABELS,
  STANDING_ZONE_LABELS,
  type CompetitionMatchDTO,
  type CupRoundDTO,
  type LeagueStandingRowDTO,
  type StandingZoneType,
} from "@throwoff/shared";
import { router, useLocalSearchParams } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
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
} from "../../src/components/ui";
import { useActiveTeam } from "../../src/lib/active-team";
import { api } from "../../src/lib/api";
import { queryKeys } from "../../src/lib/query-client";
import { colors, radius, spacing } from "../../src/theme";

const ZONE_COLOR: Record<StandingZoneType, string> = {
  PROMOTION: colors.success,
  PLAYOFF: colors.warning,
  RELEGATION: colors.danger,
};

function formatCupScore(match: CompetitionMatchDTO): string {
  if (match.status === "BYE") return "Freilos";
  if (match.status === "CANCELLED") return "Abgesagt";
  if (match.status === "POSTPONED") return "Verlegt";
  if (match.homeScoreFull !== null && match.awayScoreFull !== null) {
    return `${match.homeScoreFull}:${match.awayScoreFull}`;
  }
  if (match.status === "FORFEIT") return "Wertung";
  return "vs.";
}

export default function TabelleScreen() {
  const { tab: tabParam, competitionId: competitionIdParam, teamId: teamIdParam } =
    useLocalSearchParams<{
      tab?: string;
      competitionId?: string;
      teamId?: string;
    }>();
  const { activeTeam, teams, setActiveTeamId } = useActiveTeam();
  const teamId = activeTeam?.teamId;
  const isStaff = isStaffMember(activeTeam);
  const queryClient = useQueryClient();

  const [selectedCompetitionId, setSelectedCompetitionId] = useState<
    string | null
  >(competitionIdParam ?? null);
  const [selectedRow, setSelectedRow] = useState<LeagueStandingRowDTO | null>(
    null
  );
  const [selectedRoundKey, setSelectedRoundKey] = useState<string | null>(null);
  const [cupViewMode, setCupViewMode] = useState<"rounds" | "bracket">("rounds");
  const [expandedForeignRounds, setExpandedForeignRounds] = useState<
    Record<string, boolean>
  >({});

  // Push-Deep-Link: ggf. Ziel-Mannschaft direkt aktivieren
  useEffect(() => {
    if (!teamIdParam || !teamId || teamIdParam === teamId) return;
    if (teams.some((t) => t.teamId === teamIdParam)) {
      setActiveTeamId(teamIdParam);
    }
  }, [teamIdParam, teamId, teams, setActiveTeamId]);

  useEffect(() => {
    setSelectedCompetitionId(competitionIdParam ?? null);
    setSelectedRoundKey(null);
    setCupViewMode("rounds");
  }, [teamId, competitionIdParam]);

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

  const standings = standingsQuery.data?.standings ?? null;

  const visibleCompetitions = useMemo(
    () =>
      (standings?.competitions ?? []).filter(
        (c) => c.status !== "DISMISSED" && c.status !== "PENDING_REVIEW"
      ),
    [standings]
  );

  const leagueCompetitions = useMemo(
    () => visibleCompetitions.filter((c) => c.phaseType !== "CUP" && c.hasTable),
    [visibleCompetitions]
  );

  const cupCompetitions = useMemo(
    () => visibleCompetitions.filter((c) => c.phaseType === "CUP"),
    [visibleCompetitions]
  );

  // Wenn explizit ?tab=cup angefordert wurde und aktuell Liga aktiv ist, auf Pokal umschalten
  useEffect(() => {
    if (
      tabParam === "cup" &&
      !selectedCompetitionId &&
      standings &&
      standings.activeCompetitionPhase !== "CUP" &&
      cupCompetitions.length > 0
    ) {
      const targetCup =
        cupCompetitions.find((c) => c.status === "ACTIVE") ?? cupCompetitions[0];
      setSelectedCompetitionId(targetCup.id);
    }
  }, [tabParam, selectedCompetitionId, standings, cupCompetitions]);

  if (!teamId) return <EmptyState text="Kein Team ausgewählt." />;
  if (standingsQuery.isPending && !standings) return <Loading />;
  if (standingsQuery.isError && !standings) {
    return <ErrorState error={standingsQuery.error} />;
  }

  const hasLeague =
    leagueCompetitions.length > 0 ||
    (standings?.activeCompetitionPhase !== "CUP" &&
      standings?.availability === "AVAILABLE");
  const hasCup =
    cupCompetitions.length > 0 ||
    standings?.activeCompetitionPhase === "CUP" ||
    Boolean(standings?.cupOverview);
  const showSectionTabs = hasLeague && hasCup;
  const isShowingCup =
    Boolean(standings?.cupOverview) &&
    (standings?.activeCompetitionPhase === "CUP" || !hasLeague);

  const cupOverview = standings?.cupOverview ?? null;
  const defaultRoundKey = (() => {
    if (!cupOverview || cupOverview.rounds.length === 0) return null;
    const ownRounds = cupOverview.rounds.filter((r) => r.hasOwnMatch);
    if (ownRounds.length > 0) return ownRounds[ownRounds.length - 1].roundKey;
    return cupOverview.rounds[cupOverview.rounds.length - 1].roundKey;
  })();
  const effectiveRoundKey =
    selectedRoundKey &&
    cupOverview?.rounds.some((r) => r.roundKey === selectedRoundKey)
      ? selectedRoundKey
      : defaultRoundKey;
  const activeCupRound: CupRoundDTO | null =
    cupOverview?.rounds.find((r) => r.roundKey === effectiveRoundKey) ??
    cupOverview?.rounds[0] ??
    null;

  function renderTableCard() {
    if (!standings || standings.rows.length === 0) return null;
    return (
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
                {row.status === "ACTIVE" && row.rank != null ? row.rank : "–"}
              </Text>
              <View style={styles.colTeam}>
                <Text
                  numberOfLines={1}
                  style={[styles.tdTeam, row.isOwnTeam && styles.tdTeamOwn]}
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
              <Text style={[styles.tdMono, styles.colSp]}>{row.played}</Text>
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
    );
  }

  function renderCupMatch(match: CompetitionMatchDTO) {
    const score = formatCupScore(match);
    const decided =
      match.decidedBy !== "REGULAR" && match.status !== "BYE"
        ? MATCH_DECIDED_BY_LABELS[match.decidedBy]
        : "";
    const canOpen = Boolean(match.isOwnMatch && match.eventId);

    return (
      <Pressable
        key={match.id}
        disabled={!canOpen}
        onPress={() => {
          if (match.eventId) router.push(`/termine/${match.eventId}`);
        }}
        style={[
          styles.cupMatchCard,
          match.isOwnMatch && styles.cupMatchCardOwn,
        ]}
      >
        <View style={styles.cupMatchTop}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              numberOfLines={1}
              style={[
                styles.cupTeamText,
                (match.winnerSide === "HOME" ||
                  (match.isOwnMatch && match.isOwnHome)) &&
                  styles.cupTeamTextBold,
              ]}
            >
              {match.homeTeamName}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.cupTeamText,
                (match.winnerSide === "AWAY" ||
                  (match.isOwnMatch && match.isOwnHome === false)) &&
                  styles.cupTeamTextBold,
              ]}
            >
              {match.awayTeamName}
            </Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 2 }}>
            <Text style={styles.cupScoreText}>{score}</Text>
            {match.homeScoreHalf != null && match.awayScoreHalf != null ? (
              <Muted>
                HZ {match.homeScoreHalf}:{match.awayScoreHalf}
              </Muted>
            ) : null}
            {decided ? (
              <View style={styles.decidedBadge}>
                <Text style={styles.decidedBadgeText}>{decided}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.cupMatchFooter}>
          <Muted>
            {match.startsAt
              ? `${formatGermanDate(match.startsAt, { includeWeekday: true })}${
                  !match.timeTbd
                    ? ` · ${formatGermanTime(match.startsAt)} Uhr`
                    : ""
                }`
              : "Termin offen"}
          </Muted>
          {canOpen ? <Text style={styles.linkText}>Details →</Text> : null}
        </View>
      </Pressable>
    );
  }

  return (
    <Screen>
      {showSectionTabs ? (
        <View style={styles.segmentedBar}>
          <Pressable
            onPress={() => {
              const target =
                leagueCompetitions.find((c) => c.role === "PRIMARY") ??
                leagueCompetitions[0];
              setSelectedCompetitionId(target?.id ?? null);
            }}
            style={[
              styles.segmentedItem,
              !isShowingCup && styles.segmentedItemActive,
            ]}
          >
            <Text
              style={[
                styles.segmentedText,
                !isShowingCup && styles.segmentedTextActive,
              ]}
            >
              Liga
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              const target =
                cupCompetitions.find((c) => c.status === "ACTIVE") ??
                cupCompetitions[0];
              if (target) setSelectedCompetitionId(target.id);
            }}
            style={[
              styles.segmentedItem,
              isShowingCup && styles.segmentedItemActive,
            ]}
          >
            <Text
              style={[
                styles.segmentedText,
                isShowingCup && styles.segmentedTextActive,
              ]}
            >
              Pokal
            </Text>
          </Pressable>
        </View>
      ) : null}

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
        {isStaff && standings?.recentAutoTransition ? (
          <View style={styles.transitionBanner}>
            <Text style={styles.transitionTitle}>
              Neue Staffel automatisch erkannt
            </Text>
            <Text style={styles.transitionBody}>
              „{standings.recentAutoTransition.groupName}“ wurde automatisch
              eingerichtet. Stimmt das so?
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
                  <Text style={styles.transitionGhostText}>Ignorieren</Text>
                </Pressable>
              </View>
            </View>
          ))}

        {isShowingCup && cupOverview ? (
          <>
            {cupCompetitions.length >= 2 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.compSwitcherRow}
              >
                {cupCompetitions.map((comp) => {
                  const active =
                    comp.id ===
                    (selectedCompetitionId ?? standings?.activeCompetitionId);
                  return (
                    <Pressable
                      key={comp.id}
                      onPress={() => setSelectedCompetitionId(comp.id)}
                      style={[styles.compPill, active && styles.compPillActive]}
                    >
                      <Text
                        style={[
                          styles.compPillText,
                          active && styles.compPillTextActive,
                        ]}
                      >
                        {comp.groupName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <Card>
              <View style={styles.standingsSummaryRow}>
                <View style={styles.standingsRankBox}>
                  <Text style={styles.standingsRankText}>★</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={1}>
                    {cupOverview.groupName}
                  </Text>
                  <Muted>
                    {cupOverview.statusSummary ?? cupOverview.seasonName} ·{" "}
                    {cupOverview.ownMatches.length}{" "}
                    {cupOverview.ownMatches.length === 1
                      ? "eigenes Spiel"
                      : "eigene Spiele"}
                  </Muted>
                </View>
              </View>

              {cupOverview.canRenderBracket ? (
                <View style={styles.bracketToggleRow}>
                  <Pressable
                    onPress={() => setCupViewMode("rounds")}
                    style={[
                      styles.compPill,
                      cupViewMode === "rounds" && styles.compPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.compPillText,
                        cupViewMode === "rounds" && styles.compPillTextActive,
                      ]}
                    >
                      Runden
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setCupViewMode("bracket")}
                    style={[
                      styles.compPill,
                      cupViewMode === "bracket" && styles.compPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.compPillText,
                        cupViewMode === "bracket" && styles.compPillTextActive,
                      ]}
                    >
                      Turnierbaum
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </Card>

            {cupOverview.hasGroupTable ? renderTableCard() : null}

            {cupOverview.rounds.length === 0 ? (
              <EmptyState text="Noch keine Pokal-Paarungen vom Verband veröffentlicht." />
            ) : cupViewMode === "bracket" && cupOverview.canRenderBracket ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.bracketRow}
              >
                {cupOverview.rounds
                  .filter((r) => r.roundOrder >= 60 && r.roundOrder !== 95)
                  .sort((a, b) => a.roundOrder - b.roundOrder)
                  .map((round) => (
                    <View key={round.roundKey} style={styles.bracketCol}>
                      <Text style={styles.bracketRoundTitle}>
                        {round.roundName}
                      </Text>
                      {round.matches.map((m) => renderCupMatch(m))}
                    </View>
                  ))}
              </ScrollView>
            ) : (
              <>
                {cupOverview.rounds.length >= 2 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.compSwitcherRow}
                  >
                    {cupOverview.rounds.map((round) => {
                      const active = round.roundKey === activeCupRound?.roundKey;
                      return (
                        <Pressable
                          key={round.roundKey}
                          onPress={() => setSelectedRoundKey(round.roundKey)}
                          style={[
                            styles.compPill,
                            active && styles.compPillActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.compPillText,
                              active && styles.compPillTextActive,
                            ]}
                          >
                            {round.roundName}
                            {round.hasOwnMatch ? " •" : ""}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}

                {activeCupRound
                  ? (() => {
                      const own = activeCupRound.matches.filter(
                        (m) => m.isOwnMatch
                      );
                      const others = activeCupRound.matches.filter(
                        (m) => !m.isOwnMatch
                      );
                      const collapseOthers = own.length > 0 && others.length > 4;
                      const expanded = Boolean(
                        expandedForeignRounds[activeCupRound.roundKey]
                      );
                      return (
                        <View style={{ gap: spacing(2) }}>
                          {own.map(renderCupMatch)}
                          {(!collapseOthers || expanded ? others : []).map(
                            renderCupMatch
                          )}
                          {collapseOthers ? (
                            <Pressable
                              onPress={() =>
                                setExpandedForeignRounds((prev) => ({
                                  ...prev,
                                  [activeCupRound.roundKey]: !expanded,
                                }))
                              }
                              style={styles.expandBtn}
                            >
                              <Text style={styles.expandBtnText}>
                                {expanded
                                  ? "Weitere Spiele ausblenden"
                                  : `Weitere ${others.length} Spiele dieser Runde anzeigen`}
                              </Text>
                            </Pressable>
                          ) : null}
                        </View>
                      );
                    })()
                  : null}
              </>
            )}

            <View style={styles.tableFooter}>
              <Muted>
                {cupOverview.matchesSyncedAt
                  ? `Stand: ${formatGermanDate(cupOverview.matchesSyncedAt, {
                      includeWeekday: true,
                    })}, ${formatGermanTime(cupOverview.matchesSyncedAt)} Uhr`
                  : "Pokalrunde"}
              </Muted>
            </View>
          </>
        ) : !standings || standings.rows.length === 0 ? (
          <EmptyState
            text={
              standings?.availability === "HIDDEN_BY_TEAM"
                ? "Für diese Mannschaft ist die Liga-Tabelle aktuell bewusst ausgeblendet."
                : standings?.availability === "NOT_APPLICABLE_YOUTH"
                  ? "Im Kinderhandball führt der Verband bewusst keine offizielle Wertungstabelle."
                  : "Noch keine offizielle Liga-Tabelle synchronisiert."
            }
          />
        ) : (
          <>
            {leagueCompetitions.length >= 2 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.compSwitcherRow}
              >
                {leagueCompetitions.map((comp) => {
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
                <Pressable
                  onPress={() => setSelectedRow(standings.nextOpponentStanding)}
                  style={{ marginTop: spacing(2) }}
                >
                  <Muted>
                    Nächster Gegner: {standings.nextOpponentStanding.teamName}
                    {standings.nextOpponentStanding.rank != null
                      ? ` (Pl. ${standings.nextOpponentStanding.rank} · ${standings.nextOpponentStanding.plusPoints}:${standings.nextOpponentStanding.minusPoints})`
                      : ""}
                  </Muted>
                </Pressable>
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

            {renderTableCard()}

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
                        <Text style={styles.directMatchText}>
                          {m.isHome ? "Heim" : "Auswärts"} ·{" "}
                          {formatGermanDate(m.startAt, { includeWeekday: true })}
                        </Text>
                        <Text style={styles.directMatchScore}>
                          {m.scoreText ?? "Offen"}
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
    marginHorizontal: spacing(3.5),
    marginTop: spacing(2.5),
    padding: 4,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segmentedItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing(2),
    borderRadius: radius.sm,
  },
  segmentedItemActive: {
    backgroundColor: colors.background,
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
  list: {
    padding: spacing(3.5),
    gap: spacing(2.5),
  },
  title: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  linkText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  transitionBanner: {
    backgroundColor: "rgba(217, 93, 36, 0.10)",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(217, 93, 36, 0.35)",
    padding: spacing(3),
    gap: spacing(1.5),
  },
  pendingBanner: {
    backgroundColor: "rgba(245, 158, 11, 0.10)",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
    padding: spacing(3),
    gap: spacing(1.5),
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
    marginTop: spacing(1),
  },
  transitionPrimaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.75),
  },
  transitionPrimaryText: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "700",
  },
  transitionGhostBtn: {
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.75),
  },
  transitionGhostText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  compSwitcherRow: {
    gap: spacing(2),
    paddingBottom: spacing(1),
  },
  compPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.75),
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
  bracketToggleRow: {
    flexDirection: "row",
    gap: spacing(2),
    marginTop: spacing(2.5),
  },
  bracketRow: {
    gap: spacing(3),
    paddingBottom: spacing(1),
  },
  bracketCol: {
    width: 245,
    gap: spacing(2),
  },
  bracketRoundTitle: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  cupMatchCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 3,
    borderLeftColor: "transparent",
    padding: spacing(3),
    gap: spacing(2),
  },
  cupMatchCardOwn: {
    borderLeftColor: colors.primary,
    backgroundColor: "rgba(217, 93, 36, 0.08)",
  },
  cupMatchTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  cupTeamText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "500",
  },
  cupTeamTextBold: {
    fontWeight: "800",
  },
  cupScoreText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  decidedBadge: {
    backgroundColor: colors.background,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  decidedBadgeText: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "700",
  },
  cupMatchFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(1.5),
  },
  expandBtn: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: spacing(2.5),
    alignItems: "center",
  },
  expandBtnText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  standingsSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
  },
  standingsRankBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: "rgba(217, 93, 36, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  standingsRankText: {
    color: colors.primary,
    fontSize: 19,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  standingsPointsBig: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  staleBox: {
    backgroundColor: "rgba(245, 158, 11, 0.12)",
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(245, 158, 11, 0.35)",
    padding: spacing(3),
  },
  staleText: {
    color: colors.warning,
    fontSize: 12,
    lineHeight: 17,
  },
  tableCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: spacing(2),
    paddingHorizontal: spacing(2.5),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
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
    paddingVertical: spacing(2.25),
    paddingHorizontal: spacing(2.5),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderLeftWidth: 3,
    borderLeftColor: "transparent",
  },
  tableRowOwn: {
    backgroundColor: "rgba(217, 93, 36, 0.10)",
  },
  colRank: { width: 26, textAlign: "center" },
  colTeam: { flex: 1, paddingHorizontal: spacing(1.5) },
  colSp: { width: 28, textAlign: "right" },
  colDiff: { width: 38, textAlign: "right" },
  colPkt: { width: 48, textAlign: "right" },
  tdMono: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  tdTeam: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "500",
  },
  tdTeamOwn: {
    fontWeight: "800",
  },
  tdSubHighlight: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
  tdSub: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  tdPoints: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  tableFooter: {
    paddingHorizontal: spacing(1),
    gap: spacing(1),
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing(4),
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  detailGrid: {
    flexDirection: "row",
    gap: spacing(2),
  },
  detailBox: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(2.5),
    alignItems: "center",
    gap: 2,
  },
  detailVal: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  detailSectionTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  directMatchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.25),
  },
  directMatchText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  directMatchScore: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  modalCloseBtn: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing(2.5),
    alignItems: "center",
  },
  modalCloseText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
});
