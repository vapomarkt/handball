import {
  addDaysFromTodayIso,
  formatGermanCalendarDate,
  getEventsInUnavailableRange,
  INJURY_BODY_AREA_LABELS,
  INJURY_BODY_AREA_ORDER,
  INJURY_TRAINING_CAPABILITY_LABELS,
  INJURY_TRAINING_CAPABILITY_ORDER,
  isoDateToGermanDate,
  parseGermanDateToIso,
  type EventDTO,
  type InjuryBodyArea,
  type InjuryTrainingCapability,
} from "@throwoff/shared";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors, radius, spacing } from "../theme";

export interface MobileAvailabilityDetailsValues {
  injuryBodyArea: InjuryBodyArea | null;
  injuryCapability: InjuryTrainingCapability | null;
  medicalSportsBan: boolean;
  unavailableUntil: string | null;
  injuryNote: string | null;
}

export interface MobileAvailabilityDetailsSubmit
  extends MobileAvailabilityDetailsValues {
  availabilityStatus: "INJURED" | "UNAVAILABLE";
  declineUpcomingEvents: boolean;
}

interface AvailabilityDetailsModalProps {
  visible: boolean;
  onClose: () => void;
  targetStatus: "INJURED" | "UNAVAILABLE";
  subjectName?: string | null;
  isNewStatusTransition: boolean;
  memberId: string;
  isStaff?: boolean;
  initialValues: MobileAvailabilityDetailsValues;
  upcomingEvents?: readonly EventDTO[];
  onSubmit: (payload: MobileAvailabilityDetailsSubmit) => Promise<void>;
}

const INJURY_PRESETS = [
  { label: "+1 Woche", days: 7 },
  { label: "+2 Wochen", days: 14 },
  { label: "+4 Wochen", days: 28 },
] as const;

const ABSENCE_PRESETS = [
  { label: "+3 Tage", days: 3 },
  { label: "+1 Woche", days: 7 },
  { label: "+2 Wochen", days: 14 },
] as const;

function AvailabilityDetailsModalBody({
  onClose,
  targetStatus,
  subjectName,
  isNewStatusTransition,
  memberId,
  isStaff = false,
  initialValues,
  upcomingEvents = [],
  onSubmit,
}: Omit<AvailabilityDetailsModalProps, "visible">) {
  const isInjured = targetStatus === "INJURED";

  const [capability, setCapability] =
    useState<InjuryTrainingCapability | null>(
      isInjured ? initialValues.injuryCapability : null
    );
  const [bodyArea, setBodyArea] = useState<InjuryBodyArea | null>(
    isInjured ? initialValues.injuryBodyArea : null
  );
  const [medicalSportsBan, setMedicalSportsBan] = useState<boolean>(
    isInjured ? initialValues.medicalSportsBan : false
  );
  const [untilText, setUntilText] = useState<string>(
    initialValues.unavailableUntil
      ? isoDateToGermanDate(initialValues.unavailableUntil)
      : ""
  );
  const [note, setNote] = useState<string>(initialValues.injuryNote ?? "");
  const [declineOverride, setDeclineOverride] = useState<boolean | null>(null);
  const [saving, setSaving] = useState<"full" | "skip" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parsedUntilIso = useMemo(() => {
    const trimmed = untilText.trim();
    if (!trimmed) return null;
    return parseGermanDateToIso(trimmed);
  }, [untilText]);

  const invalidDateInput = untilText.trim().length > 0 && !parsedUntilIso;

  const matchingEvents = useMemo(
    () =>
      getEventsInUnavailableRange(upcomingEvents, memberId, parsedUntilIso, {
        isStaff,
      }),
    [upcomingEvents, memberId, parsedUntilIso, isStaff]
  );

  const defaultDecline =
    targetStatus === "UNAVAILABLE" ||
    medicalSportsBan ||
    capability === "NONE" ||
    capability === null;
  const declineUpcomingEvents =
    matchingEvents.length > 0 ? (declineOverride ?? defaultDecline) : false;

  const presets = isInjured ? INJURY_PRESETS : ABSENCE_PRESETS;

  const title = isInjured
    ? subjectName
      ? `${subjectName} als verletzt melden`
      : isNewStatusTransition
        ? "Als verletzt melden"
        : "Verletzungsdetails bearbeiten"
    : subjectName
      ? `${subjectName} als abwesend melden`
      : isNewStatusTransition
        ? "Als abwesend melden"
        : "Abwesenheit bearbeiten";

  async function handleSave(skipDetails: boolean) {
    if (saving) return;
    setError(null);
    if (!skipDetails && invalidDateInput) {
      setError("Bitte Datum im Format TT.MM.JJJJ eingeben (z. B. 18.05.2026).");
      return;
    }
    setSaving(skipDetails ? "skip" : "full");
    try {
      await onSubmit(
        skipDetails
          ? {
              availabilityStatus: targetStatus,
              injuryBodyArea: null,
              injuryCapability: null,
              medicalSportsBan: false,
              unavailableUntil: null,
              injuryNote: null,
              declineUpcomingEvents: false,
            }
          : {
              availabilityStatus: targetStatus,
              injuryBodyArea: isInjured ? bodyArea : null,
              injuryCapability: isInjured ? capability : null,
              medicalSportsBan: isInjured ? medicalSportsBan : false,
              unavailableUntil: parsedUntilIso,
              injuryNote: note.trim() || null,
              declineUpcomingEvents,
            }
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Status konnte nicht gespeichert werden."
      );
    } finally {
      setSaving(null);
    }
  }

  return (
    <View style={styles.sheet}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{title}</Text>
        <Pressable onPress={onClose} style={styles.closeBtn}>
          <Text style={styles.closeText}>✕</Text>
        </Pressable>
      </View>

      <Text style={styles.privacyNote}>
        🔒 Alle Angaben sind freiwillig – nur für Trainer &amp; Betreuer
        sichtbar, nicht für Mitspieler.
      </Text>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {isInjured ? (
          <>
            <View style={styles.section}>
              <Text style={styles.label}>Belastbarkeit (optional)</Text>
              <View style={styles.capStack}>
                {INJURY_TRAINING_CAPABILITY_ORDER.map((cap) => {
                  const info = INJURY_TRAINING_CAPABILITY_LABELS[cap];
                  const active = capability === cap;
                  return (
                    <Pressable
                      key={cap}
                      onPress={() => setCapability(active ? null : cap)}
                      style={[styles.capCard, active && styles.capCardActive]}
                    >
                      <Text
                        style={[
                          styles.capTitle,
                          active && styles.capTitleActive,
                        ]}
                      >
                        {info.label}
                      </Text>
                      <Text style={styles.capDesc}>{info.description}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.label}>Voraussichtlich bis (optional)</Text>
              <TextInput
                value={untilText}
                onChangeText={setUntilText}
                placeholder="TT.MM.JJJJ (leer = noch unklar)"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, invalidDateInput && styles.inputError]}
              />
              <View style={styles.chipWrap}>
                {presets.map((p) => {
                  const presetIso = addDaysFromTodayIso(p.days);
                  const active = parsedUntilIso === presetIso;
                  return (
                    <Pressable
                      key={p.label}
                      onPress={() =>
                        setUntilText(
                          active ? "" : isoDateToGermanDate(presetIso)
                        )
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
                {untilText.trim().length > 0 ? (
                  <Pressable
                    onPress={() => setUntilText("")}
                    style={styles.chip}
                  >
                    <Text style={styles.chipText}>Leeren</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.switchRow}>
                <View style={styles.switchLabelWrap}>
                  <Text style={styles.switchTitle}>Ärztliches Sportverbot</Text>
                  <Text style={styles.switchHint}>
                    Signalisiert Trainern die klare Pause bis zur Freigabe.
                  </Text>
                </View>
                <Switch
                  value={medicalSportsBan}
                  onValueChange={(val) => {
                    setMedicalSportsBan(val);
                    if (val && capability === null) setCapability("NONE");
                  }}
                  trackColor={{ false: colors.border, true: colors.danger }}
                  thumbColor="#ffffff"
                />
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.label}>Bereich / Art (optional)</Text>
              <View style={styles.chipWrap}>
                {INJURY_BODY_AREA_ORDER.map((area) => {
                  const active = bodyArea === area;
                  return (
                    <Pressable
                      key={area}
                      onPress={() => setBodyArea(active ? null : area)}
                      style={[
                        styles.chip,
                        active && styles.chipInjuryActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {INJURY_BODY_AREA_LABELS[area].short}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </>
        ) : (
          <View style={styles.section}>
            <Text style={styles.label}>Abwesend bis (optional)</Text>
            <TextInput
              value={untilText}
              onChangeText={setUntilText}
              placeholder="TT.MM.JJJJ (z. B. Rückkehrdatum)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, invalidDateInput && styles.inputError]}
            />
            <View style={styles.chipWrap}>
              {presets.map((p) => {
                const presetIso = addDaysFromTodayIso(p.days);
                const active = parsedUntilIso === presetIso;
                return (
                  <Pressable
                    key={p.label}
                    onPress={() =>
                      setUntilText(active ? "" : isoDateToGermanDate(presetIso))
                    }
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.label}>Kurze Notiz für Trainer (optional)</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            maxLength={500}
            placeholder={
              isInjured
                ? "z. B. Darf laufen, kein Werfen; Sa. als Zeitnehmer da"
                : "z. B. Urlaub, Prüfungsphase oder Dienstreise"
            }
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
        </View>

        {parsedUntilIso && matchingEvents.length > 0 ? (
          <View style={styles.declineBox}>
            <View style={styles.switchLabelWrap}>
              <Text style={styles.switchTitle}>
                {matchingEvents.length}{" "}
                {matchingEvents.length === 1 ? "Termin" : "Termine"} bis{" "}
                {formatGermanCalendarDate(parsedUntilIso)} direkt absagen
              </Text>
              <Text style={styles.switchHint}>
                Spart dir einzelne Absagen für Trainings &amp; Spiele im
                Zeitraum.
              </Text>
            </View>
            <Switch
              value={declineUpcomingEvents}
              onValueChange={setDeclineOverride}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor="#ffffff"
            />
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        {isNewStatusTransition ? (
          <Pressable
            onPress={() => void handleSave(true)}
            disabled={saving !== null}
            style={styles.secondaryBtn}
          >
            {saving === "skip" ? (
              <ActivityIndicator color={colors.text} size="small" />
            ) : (
              <Text style={styles.secondaryBtnText}>Ohne Details</Text>
            )}
          </Pressable>
        ) : (
          <Pressable
            onPress={onClose}
            disabled={saving !== null}
            style={styles.secondaryBtn}
          >
            <Text style={styles.secondaryBtnText}>Abbrechen</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => void handleSave(false)}
          disabled={saving !== null}
          style={styles.primaryBtn}
        >
          {saving === "full" ? (
            <ActivityIndicator color={colors.primaryText} size="small" />
          ) : (
            <Text style={styles.primaryBtnText}>Speichern</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

export function AvailabilityDetailsModal(props: AvailabilityDetailsModalProps) {
  const { visible, ...rest } = props;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={props.onClose}
    >
      <View style={styles.backdrop}>
        {visible ? (
          <AvailabilityDetailsModalBody
            key={`${rest.memberId}-${rest.targetStatus}-${rest.isNewStatusTransition ? "new" : "edit"}`}
            {...rest}
          />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    borderColor: colors.border,
    padding: spacing(4),
    maxHeight: "88%",
    gap: spacing(2.5),
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  title: { color: colors.text, fontSize: 18, fontWeight: "700", flex: 1 },
  closeBtn: { padding: spacing(1.5) },
  closeText: { color: colors.textMuted, fontSize: 18, fontWeight: "700" },
  privacyNote: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
  errorText: { color: colors.danger, fontSize: 12, fontWeight: "600" },
  scroll: { flexGrow: 0 },
  scrollContent: { gap: spacing(3.5), paddingBottom: spacing(2) },
  section: { gap: spacing(1.5) },
  label: { color: colors.text, fontSize: 13, fontWeight: "700" },
  capStack: { gap: spacing(1.5) },
  capCard: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing(2.5),
    gap: spacing(0.5),
  },
  capCardActive: {
    borderColor: colors.danger,
    backgroundColor: "rgba(239, 68, 68, 0.16)",
  },
  capTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  capTitleActive: { color: "#fecaca" },
  capDesc: { color: colors.textMuted, fontSize: 11 },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    color: colors.text,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.5),
    fontSize: 14,
  },
  inputError: { borderColor: colors.danger },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
  chip: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: "rgba(249, 115, 22, 0.2)",
  },
  chipInjuryActive: {
    borderColor: colors.danger,
    backgroundColor: "rgba(239, 68, 68, 0.2)",
  },
  chipText: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  chipTextActive: { color: colors.text },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2.5),
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing(2.5),
    borderWidth: 1,
    borderColor: colors.border,
  },
  declineBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2.5),
    backgroundColor: "rgba(234, 179, 8, 0.12)",
    borderRadius: radius.md,
    padding: spacing(3),
    borderWidth: 1,
    borderColor: "rgba(234, 179, 8, 0.4)",
  },
  switchLabelWrap: { flex: 1, gap: spacing(0.5) },
  switchTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  switchHint: { color: colors.textMuted, fontSize: 11 },
  footer: {
    flexDirection: "row",
    gap: spacing(2),
    paddingTop: spacing(2),
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  primaryBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    color: colors.primaryText,
    fontSize: 14,
    fontWeight: "700",
  },
});
