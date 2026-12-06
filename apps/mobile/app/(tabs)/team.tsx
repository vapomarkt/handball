import { useQuery } from "@tanstack/react-query";
import {
  AVAILABILITY_STATUS_LABELS,
  formatGermanCalendarDate,
  formatMemberAvailabilityDetails,
  formatMemberRoles,
  getEffectiveRoles,
  HANDBALL_POSITION_LABELS,
  INJURY_BODY_AREA_LABELS,
  INJURY_TRAINING_CAPABILITY_LABELS,
  isUnavailableUntilExpired,
  type TeamMemberResponseDTO,
} from "@throwoff/shared";
import React, { useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  EmptyState,
  ErrorState,
  Loading,
  Muted,
  Screen,
  UserAvatar,
} from "../../src/components/ui";
import { useActiveTeam } from "../../src/lib/active-team";
import { api } from "../../src/lib/api";
import { queryKeys } from "../../src/lib/query-client";
import { colors, radius, spacing } from "../../src/theme";

const AVAILABILITY_COLOR = {
  FIT: colors.success,
  INJURED: colors.danger,
  UNAVAILABLE: colors.warning,
} as const;

export default function TeamScreen() {
  const { activeTeam } = useActiveTeam();
  const teamId = activeTeam?.teamId;
  const [selectedMember, setSelectedMember] =
    useState<TeamMemberResponseDTO | null>(null);

  const query = useQuery({
    queryKey: queryKeys.members(teamId ?? "-"),
    queryFn: () => api.listTeamMembers(teamId!),
    enabled: Boolean(teamId),
  });

  if (!teamId) return <EmptyState text="Kein Team ausgewählt." />;
  if (query.isPending) return <Loading />;
  if (query.isError && !query.data) return <ErrorState error={query.error} />;

  const members = [...(query.data?.members ?? [])].sort(
    (a, b) => (a.jerseyNumber ?? 999) - (b.jerseyNumber ?? 999)
  );

  const sensitiveSelected = selectedMember?.canViewSensitive
    ? selectedMember
    : null;
  const hasInjuryDetails = Boolean(
    sensitiveSelected &&
      (sensitiveSelected.medicalSportsBan ||
        sensitiveSelected.injuryCapability ||
        sensitiveSelected.injuryBodyArea ||
        sensitiveSelected.unavailableUntil ||
        sensitiveSelected.injuryNote)
  );

  return (
    <Screen>
      <FlatList
        data={members}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={<EmptyState text="Noch keine Kadermitglieder." />}
        renderItem={({ item }) => {
          const specialRoles = getEffectiveRoles(item).filter(
            (r) => r !== "PLAYER"
          );
          const statusLabel =
            item.availabilityStatus === "FIT"
              ? null
              : item.canViewSensitive
                ? formatMemberAvailabilityDetails(item).badgeLabel
                : AVAILABILITY_STATUS_LABELS[item.availabilityStatus];

          return (
            <Pressable
              onPress={() => setSelectedMember(item)}
              style={styles.row}
            >
              <UserAvatar
                src={item.avatarUrl}
                firstName={item.firstName}
                lastName={item.lastName}
                size="md"
              />
              <View style={styles.flex}>
                <Text style={styles.name}>
                  {item.jerseyNumber != null ? `#${item.jerseyNumber} ` : ""}
                  {item.firstName} {item.lastName}
                </Text>
                <Muted>
                  {[
                    specialRoles.length > 0
                      ? formatMemberRoles(specialRoles)
                      : null,
                    item.primaryPosition,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Spieler"}
                </Muted>
              </View>
              {statusLabel ? (
                <View
                  style={[
                    styles.statusPill,
                    {
                      borderColor: AVAILABILITY_COLOR[item.availabilityStatus],
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor:
                          AVAILABILITY_COLOR[item.availabilityStatus],
                      },
                    ]}
                  />
                  <Text style={styles.statusPillText} numberOfLines={1}>
                    {statusLabel}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        }}
      />

      <Modal
        visible={selectedMember !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedMember(null)}
      >
        <View style={styles.modalBackdrop}>
          {selectedMember ? (
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <UserAvatar
                  src={selectedMember.avatarUrl}
                  firstName={selectedMember.firstName}
                  lastName={selectedMember.lastName}
                  size="md"
                />
                <View style={styles.flex}>
                  <Text style={styles.modalTitle}>
                    {selectedMember.jerseyNumber != null
                      ? `#${selectedMember.jerseyNumber} `
                      : ""}
                    {selectedMember.firstName} {selectedMember.lastName}
                  </Text>
                  <Muted>
                    {formatMemberRoles(getEffectiveRoles(selectedMember))}
                    {selectedMember.primaryPosition
                      ? ` · ${HANDBALL_POSITION_LABELS[selectedMember.primaryPosition].full}`
                      : ""}
                  </Muted>
                </View>
                <Pressable
                  onPress={() => setSelectedMember(null)}
                  style={styles.closeBtn}
                >
                  <Text style={styles.closeText}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.detailMeta}>
                Status:{" "}
                {AVAILABILITY_STATUS_LABELS[selectedMember.availabilityStatus]}
              </Text>

              {sensitiveSelected && hasInjuryDetails ? (
                <View style={styles.injuryBox}>
                  <Text style={styles.injuryBoxTitle}>
                    🔒{" "}
                    {selectedMember.availabilityStatus === "UNAVAILABLE"
                      ? "Abwesenheitsdetails"
                      : "Verletzungs- & Belastungsdetails"}
                  </Text>
                  {sensitiveSelected.medicalSportsBan ? (
                    <Text style={styles.banBadge}>Ärztliches Sportverbot</Text>
                  ) : null}
                  {sensitiveSelected.injuryCapability ? (
                    <Text style={styles.injuryLine}>
                      Belastbarkeit:{" "}
                      {
                        INJURY_TRAINING_CAPABILITY_LABELS[
                          sensitiveSelected.injuryCapability
                        ].label
                      }
                    </Text>
                  ) : null}
                  {sensitiveSelected.injuryBodyArea ? (
                    <Text style={styles.injuryLine}>
                      Bereich / Art:{" "}
                      {
                        INJURY_BODY_AREA_LABELS[
                          sensitiveSelected.injuryBodyArea
                        ].full
                      }
                    </Text>
                  ) : null}
                  {sensitiveSelected.unavailableUntil ? (
                    <Text style={styles.injuryLine}>
                      {selectedMember.availabilityStatus === "UNAVAILABLE"
                        ? "Abwesend bis: "
                        : sensitiveSelected.medicalSportsBan
                          ? "Sportverbot bis: "
                          : "Voraussichtlich bis: "}
                      {formatGermanCalendarDate(
                        sensitiveSelected.unavailableUntil
                      )}
                      {isUnavailableUntilExpired(
                        sensitiveSelected.unavailableUntil
                      )
                        ? " (abgelaufen)"
                        : ""}
                    </Text>
                  ) : null}
                  {sensitiveSelected.injuryNote ? (
                    <Text style={styles.injuryNoteText}>
                      {sensitiveSelected.injuryNote}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {sensitiveSelected &&
              (sensitiveSelected.phone ||
                sensitiveSelected.emergencyContact) ? (
                <View style={styles.contactBox}>
                  {sensitiveSelected.phone ? (
                    <Text style={styles.injuryLine}>
                      Telefon: {sensitiveSelected.phone}
                    </Text>
                  ) : null}
                  {sensitiveSelected.emergencyContact ? (
                    <Text style={styles.injuryLine}>
                      Notfallkontakt: {sensitiveSelected.emergencyContact}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing(4), gap: spacing(2) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing(3),
  },
  flex: { flex: 1 },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1),
    maxWidth: 160,
  },
  statusPillText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    gap: spacing(3),
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
  },
  modalTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  closeBtn: { padding: spacing(1.5) },
  closeText: { color: colors.textMuted, fontSize: 18, fontWeight: "700" },
  detailMeta: { color: colors.text, fontSize: 13, fontWeight: "600" },
  injuryBox: {
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    borderColor: "rgba(239, 68, 68, 0.35)",
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing(3),
    gap: spacing(1),
  },
  injuryBoxTitle: { color: "#fecaca", fontSize: 13, fontWeight: "700" },
  banBadge: {
    color: "#fecaca",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  injuryLine: { color: colors.text, fontSize: 13 },
  injuryNoteText: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: spacing(1),
  },
  contactBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing(3),
    gap: spacing(1),
  },
});
