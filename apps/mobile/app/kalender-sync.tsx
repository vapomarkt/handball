import { useMutation, useQuery } from "@tanstack/react-query";
import {
  EXTERNAL_CALENDAR_PROVIDER_LABELS,
  type CalendarPreferencesDTO,
  type ExternalCalendarProvider,
} from "@throwoff/shared";
import * as Linking from "expo-linking";
import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import React, { useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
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
  formatDateTime,
} from "../src/components/ui";
import { api } from "../src/lib/api";
import { queryClient, queryKeys } from "../src/lib/query-client";
import { colors, radius, spacing } from "../src/theme";

WebBrowser.maybeCompleteAuthSession();

export default function KalenderSyncScreen() {
  const params = useLocalSearchParams<{ connected?: string; error?: string }>();
  const [notice, setNotice] = useState<string | null>(() => {
    if (params.connected === "google") {
      return "Google Kalender verbunden – deine Termine erscheinen im ThrowOff-Kalender.";
    }
    if (params.connected === "microsoft") {
      return "Microsoft / Outlook verbunden – deine Termine erscheinen im ThrowOff-Kalender.";
    }
    return null;
  });
  const [actionError, setActionError] = useState<string | null>(
    params.error ?? null
  );
  const [connectingProvider, setConnectingProvider] =
    useState<ExternalCalendarProvider | null>(null);

  const query = useQuery({
    queryKey: queryKeys.calendar,
    queryFn: () => api.getCalendarSettings(),
  });

  const updatePrefs = useMutation({
    mutationFn: (patch: Partial<CalendarPreferencesDTO>) =>
      api.updateCalendarPreferences(patch),
    onSuccess: (res) => {
      queryClient.setQueryData(queryKeys.calendar, res);
      setNotice("Einstellung gespeichert – Kalender wird aktualisiert.");
      setActionError(null);
    },
    onError: (err) => {
      setActionError(
        err instanceof Error ? err.message : "Speichern fehlgeschlagen."
      );
    },
  });

  const sendEmail = useMutation({
    mutationFn: () => api.sendCalendarSetupEmail(),
    onSuccess: (res) => {
      setNotice(`Einrichtungs-Link an ${res.email} gesendet.`);
      setActionError(null);
    },
    onError: (err) => {
      setActionError(
        err instanceof Error ? err.message : "E-Mail-Versand fehlgeschlagen."
      );
    },
  });

  const manualSync = useMutation({
    mutationFn: (provider: ExternalCalendarProvider) =>
      api.triggerCalendarSync(provider),
    onSuccess: (res) => {
      queryClient.setQueryData(queryKeys.calendar, { calendar: res.calendar });
      setNotice(
        res.syncResult.error ??
          `${EXTERNAL_CALENDAR_PROVIDER_LABELS[res.syncResult.provider]} aktualisiert (${res.syncResult.totalDesired} Einträge).`
      );
      setActionError(null);
    },
    onError: (err) => {
      setActionError(
        err instanceof Error ? err.message : "Sync fehlgeschlagen."
      );
    },
  });

  const disconnect = useMutation({
    mutationFn: (input: {
      provider: ExternalCalendarProvider;
      deleteCalendar: boolean;
    }) => api.disconnectCalendar(input.provider, input.deleteCalendar),
    onSuccess: (res) => {
      queryClient.setQueryData(queryKeys.calendar, { calendar: res.calendar });
      setNotice("Kalender-Verbindung wurde getrennt.");
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
  });

  async function handleOAuthConnect(provider: ExternalCalendarProvider) {
    setConnectingProvider(provider);
    setActionError(null);
    setNotice(null);
    try {
      const { authUrl } = await api.startCalendarOAuth(provider, "mobile");
      const result = await WebBrowser.openAuthSessionAsync(
        authUrl,
        "throwoff://kalender-sync"
      );
      if (result.type === "success") {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.calendar }),
          queryClient.invalidateQueries({ queryKey: queryKeys.me }),
        ]);
        setNotice(
          `${EXTERNAL_CALENDAR_PROVIDER_LABELS[provider]} wurde verbunden.`
        );
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Kalender-Verbindung konnte nicht gestartet werden."
      );
    } finally {
      setConnectingProvider(null);
    }
  }

  function confirmDisconnect(provider: ExternalCalendarProvider) {
    Alert.alert(
      `${EXTERNAL_CALENDAR_PROVIDER_LABELS[provider]} trennen?`,
      "Soll der angelegte „ThrowOff“-Unterkalender im Konto ebenfalls entfernt werden?",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Nur trennen",
          onPress: () =>
            disconnect.mutate({ provider, deleteCalendar: false }),
        },
        {
          text: "Trennen & entfernen",
          style: "destructive",
          onPress: () => disconnect.mutate({ provider, deleteCalendar: true }),
        },
      ]
    );
  }

  if (query.isPending) return <Loading />;
  if (query.isError || !query.data) return <ErrorState error={query.error} />;

  const cal = query.data.calendar;
  const googleConn = cal.connections.find((c) => c.provider === "GOOGLE");
  const msConn = cal.connections.find((c) => c.provider === "MICROSOFT");

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Body>
          Trainings, Spiele, Treffpunkte &amp; deine Dienste erscheinen
          automatisch in deinem Smartphone-Kalender – auch bei Spielverlegungen.
        </Body>

        {notice ? (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        ) : null}

        {actionError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{actionError}</Text>
          </View>
        ) : null}

        {/* Apple Kalender (iOS 1-Tap webcal://) */}
        {Platform.OS === "ios" ? (
          <Card>
            <Title>Apple Kalender (iPhone / iPad)</Title>
            <Muted>
              Mit einem Tipp direkt abonnieren – aktualisiert sich automatisch.
            </Muted>
            <Button
              label="In Apple Kalender abonnieren"
              onPress={() => void Linking.openURL(cal.urls.webcalUrl)}
            />
          </Card>
        ) : null}

        {/* Google Kalender */}
        <Card>
          <Title>Google Kalender</Title>
          <Muted>
            {googleConn
              ? `${googleConn.externalAccountEmail ?? "Verbunden"} · eigener „${googleConn.externalCalendarName}“-Kalender`
              : cal.capabilities.googleOAuthEnabled
                ? "Echtzeit-Sync in einem eigenen „ThrowOff“-Kalender – ideal für Android."
                : "Am einfachsten per 1-Klick-E-Mail am PC oder Tablet verbinden."}
          </Muted>
          {googleConn?.lastSyncedAt ? (
            <Muted>
              Zuletzt synchronisiert: {formatDateTime(googleConn.lastSyncedAt)} ·{" "}
              {googleConn.syncedEventCount} Einträge
            </Muted>
          ) : null}
          {cal.capabilities.googleOAuthEnabled ? (
            googleConn ? (
              <View style={styles.buttonRow}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Jetzt syncen"
                    variant="secondary"
                    loading={manualSync.isPending}
                    onPress={() => manualSync.mutate("GOOGLE")}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Trennen"
                    variant="danger"
                    onPress={() => confirmDisconnect("GOOGLE")}
                  />
                </View>
              </View>
            ) : (
              <Button
                label="Mit Google Kalender verbinden"
                variant={Platform.OS === "android" ? "primary" : "secondary"}
                loading={connectingProvider === "GOOGLE"}
                onPress={() => void handleOAuthConnect("GOOGLE")}
              />
            )
          ) : (
            <Button
              label="Einrichtungs-Link per E-Mail senden"
              variant={Platform.OS === "android" ? "primary" : "secondary"}
              loading={sendEmail.isPending}
              onPress={() => sendEmail.mutate()}
            />
          )}
        </Card>

        {/* Microsoft / Outlook */}
        <Card>
          <Title>Outlook &amp; Microsoft 365</Title>
          <Muted>
            {msConn
              ? `${msConn.externalAccountEmail ?? "Verbunden"} · eigener „${msConn.externalCalendarName}“-Kalender`
              : cal.capabilities.microsoftOAuthEnabled
                ? "Privat (Outlook.com) & Beruf (Microsoft 365) in Echtzeit."
                : "Im privaten Outlook.com oder geschäftlichen Microsoft 365 abonnieren."}
          </Muted>
          {cal.capabilities.microsoftOAuthEnabled ? (
            msConn ? (
              <View style={styles.buttonRow}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Jetzt syncen"
                    variant="secondary"
                    loading={manualSync.isPending}
                    onPress={() => manualSync.mutate("MICROSOFT")}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Trennen"
                    variant="danger"
                    onPress={() => confirmDisconnect("MICROSOFT")}
                  />
                </View>
              </View>
            ) : (
              <Button
                label="Mit Microsoft / Outlook verbinden"
                variant="secondary"
                loading={connectingProvider === "MICROSOFT"}
                onPress={() => void handleOAuthConnect("MICROSOFT")}
              />
            )
          ) : (
            <Button
              label="In Outlook öffnen"
              variant="secondary"
              onPress={() =>
                void Linking.openURL(cal.urls.outlookLiveSubscribeUrl)
              }
            />
          )}
        </Card>

        {/* Weitere Optionen & E-Mail-Helfer */}
        <Card>
          <Title>Weitere Optionen</Title>
          <Muted>
            Link per E-Mail an dich selbst schicken oder für andere Kalender-Apps
            (Samsung, Thunderbird, Nextcloud) teilen.
          </Muted>
          <View style={styles.buttonRow}>
            <View style={{ flex: 1 }}>
              <Button
                label="Per E-Mail senden"
                variant="secondary"
                loading={sendEmail.isPending}
                onPress={() => sendEmail.mutate()}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Link teilen"
                variant="secondary"
                onPress={() =>
                  void Share.share({
                    message: cal.urls.feedUrl,
                    url: cal.urls.feedUrl,
                  })
                }
              />
            </View>
          </View>
        </Card>

        {/* Inhalte & Zeiten anpassen */}
        <Card>
          <Title>Inhalte &amp; Zeiten</Title>
          {(
            [
              [
                "blockFromMeetingTime",
                "Ab Treffpunkt blocken",
                "Blockiert bei Spielen die Anfahrt mit (Titel zeigt Anwurf).",
              ],
              [
                "hideDeclinedEvents",
                "Selbst abgesagte ausblenden",
                "Blendet Termine aus, für die du abgesagt hast.",
              ],
              [
                "includeMatch",
                "Punktspiele",
                "Alle Heim- und Auswärtsspiele deiner Teams.",
              ],
              [
                "includeTraining",
                "Trainings",
                "Alle regelmäßigen und einzelnen Trainings.",
              ],
              [
                "includeDuties",
                "Meine Dienste",
                "Zeitnehmer, Kiosk, Trikotwäsche & Spieltagsdienste.",
              ],
              [
                "includeBuffetNotes",
                "Buffet-Mitbringsel",
                "Deine zugesagten Mitbringsel im Spiel-Eintrag.",
              ],
              [
                "emailShortNoticeChanges",
                "Kurzfristige Änderungen (< 24h) mailen",
                "Zusätzliche E-Mail mit .ics bei kurzfristigen Absagen.",
              ],
            ] as const
          ).map(([field, label, hint]) => (
            <View key={field} style={styles.toggleRow}>
              <View style={styles.toggleText}>
                <Text style={styles.toggleLabel}>{label}</Text>
                <Muted>{hint}</Muted>
              </View>
              <Switch
                value={cal.preferences[field]}
                disabled={updatePrefs.isPending}
                onValueChange={(value) =>
                  updatePrefs.mutate({ [field]: value })
                }
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>
          ))}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing(4),
    gap: spacing(3),
  },
  noticeBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(34, 197, 94, 0.35)",
    backgroundColor: "rgba(34, 197, 94, 0.12)",
    padding: spacing(3),
  },
  noticeText: {
    color: colors.success,
    fontSize: 13,
    fontWeight: "600",
  },
  errorBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.35)",
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    padding: spacing(3),
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: "600",
  },
  buttonRow: {
    flexDirection: "row",
    gap: spacing(2),
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingVertical: spacing(1),
  },
  toggleText: {
    flex: 1,
    gap: 2,
  },
  toggleLabel: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
});
