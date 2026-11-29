"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  QrCode,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Unlink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { SelectNative } from "@/components/ui/select-native";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatGermanDateTime } from "@/domain/date-time";
import {
  ALLOWED_REMINDER_MINUTES,
  EXTERNAL_CALENDAR_PROVIDER_LABELS,
  type CalendarPreferencesDTO,
  type CalendarSettingsResponseDTO,
  type ExternalCalendarConnectionDTO,
  type ExternalCalendarProvider,
  type TeamCalendarShareDTO,
} from "@/domain/schemas/calendar";
import { cn } from "@/lib/utils";

type ClientPlatform = "ios" | "android" | "macos" | "windows" | "other";

function detectClientPlatform(): ClientPlatform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
  if (/Macintosh/i.test(ua) && "ontouchend" in document) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Macintosh|Mac OS X/i.test(ua)) return "macos";
  if (/Windows/i.test(ua)) return "windows";
  return "other";
}

interface CalendarSyncDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamId?: string;
  teamName?: string;
  isStaff?: boolean;
  onChanged?: () => void | Promise<void>;
}

export function CalendarSyncDialog({
  open,
  onOpenChange,
  teamId,
  teamName,
  isStaff = false,
  onChanged,
}: CalendarSyncDialogProps) {
  const [platform] = useState<ClientPlatform>(() => detectClientPlatform());
  const [activeTab, setActiveTab] = useState<"personal" | "team">("personal");

  const [settings, setSettings] = useState<CalendarSettingsResponseDTO | null>(
    null
  );
  const [teamShare, setTeamShare] = useState<TeamCalendarShareDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [savingTeamShare, setSavingTeamShare] = useState(false);
  const [syncingProvider, setSyncingProvider] =
    useState<ExternalCalendarProvider | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Progressive Disclosure Sektion-States
  const [showCustomize, setShowCustomize] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showPersonalQr, setShowPersonalQr] = useState(false);
  const [showTeamQr, setShowTeamQr] = useState(false);
  const [personalQrUrl, setPersonalQrUrl] = useState<string | null>(null);
  const [teamQrUrl, setTeamQrUrl] = useState<string | null>(null);

  // Confirm Dialogs (0 window.confirm)
  const [confirmRotatePersonal, setConfirmRotatePersonal] = useState(false);
  const [confirmRotateTeam, setConfirmRotateTeam] = useState(false);
  const [disconnectTarget, setDisconnectTarget] =
    useState<ExternalCalendarConnectionDTO | null>(null);
  const [deleteRemoteOnDisconnect, setDeleteRemoteOnDisconnect] =
    useState(true);

  useEffect(() => {
    if (!open) return;
    let active = true;

    async function fetchInitial() {
      try {
        const [calRes, shareRes] = await Promise.all([
          fetch("/api/v1/me/calendar", { cache: "no-store" }),
          isStaff && teamId
            ? fetch(
                `/api/v1/teams/${encodeURIComponent(teamId)}/calendar-share`,
                { cache: "no-store" }
              )
            : Promise.resolve(null),
        ]);
        if (!active) return;

        setNotice(null);
        if (calRes.ok) {
          const data = await calRes.json();
          if (active) {
            setSettings(data.calendar ?? null);
            setError(null);
          }
        } else {
          const errData = await calRes.json().catch(() => null);
          if (active) {
            setError(
              errData?.error?.message ||
                "Kalender-Einstellungen konnten nicht geladen werden."
            );
          }
        }

        if (shareRes?.ok) {
          const shareData = await shareRes.json();
          if (active) setTeamShare(shareData.teamShare ?? null);
        }
      } catch {
        if (active) {
          setError("Netzwerkfehler beim Laden der Kalender-Einstellungen.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchInitial();
    return () => {
      active = false;
    };
  }, [open, isStaff, teamId]);

  useEffect(() => {
    if (!showPersonalQr || !settings?.urls.webcalUrl) return;
    let active = true;
    QRCode.toDataURL(settings.urls.webcalUrl, {
      margin: 1,
      width: 220,
      color: { dark: "#111827", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setPersonalQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showPersonalQr, settings?.urls.webcalUrl]);

  useEffect(() => {
    if (!showTeamQr || !teamShare?.urls?.webcalUrl) return;
    let active = true;
    QRCode.toDataURL(teamShare.urls.webcalUrl, {
      margin: 1,
      width: 220,
      color: { dark: "#111827", light: "#ffffff" },
    })
      .then((url) => {
        if (active) setTeamQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [showTeamQr, teamShare?.urls?.webcalUrl]);

  const googleConnection = useMemo(
    () => settings?.connections.find((c) => c.provider === "GOOGLE") ?? null,
    [settings]
  );
  const microsoftConnection = useMemo(
    () => settings?.connections.find((c) => c.provider === "MICROSOFT") ?? null,
    [settings]
  );

  // Bestimmt genau 1 Primäraktion (bg-primary) passend zum Gerät & Server-Setup
  const primaryChoice = useMemo<
    "apple" | "google-oauth" | "microsoft-oauth" | "email-helper" | "google-sub"
  >(() => {
    if (platform === "ios" || platform === "macos") return "apple";
    if (settings?.capabilities.googleOAuthEnabled && !googleConnection) {
      return "google-oauth";
    }
    if (platform === "android") return "email-helper";
    if (settings?.capabilities.microsoftOAuthEnabled && !microsoftConnection) {
      return "microsoft-oauth";
    }
    return "google-sub";
  }, [
    platform,
    settings?.capabilities.googleOAuthEnabled,
    settings?.capabilities.microsoftOAuthEnabled,
    googleConnection,
    microsoftConnection,
  ]);

  async function copyToClipboard(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError("Link konnte nicht in die Zwischenablage kopiert werden.");
    }
  }

  async function patchPreferences(patch: Partial<CalendarPreferencesDTO>) {
    if (!settings) return;
    setSavingPrefs(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/me/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error?.message || "Einstellung konnte nicht gespeichert werden."
        );
        return;
      }
      setSettings(data.calendar);
      setNotice("Einstellung gespeichert – dein Kalender wird aktualisiert.");
      await onChanged?.();
    } catch {
      setError("Netzwerkfehler beim Speichern.");
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleRotatePersonalToken() {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/v1/me/calendar/rotate-token", {
      method: "POST",
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(data?.error?.message || "Link konnte nicht erneuert werden.");
      return;
    }
    setSettings(data.calendar);
    setPersonalQrUrl(null);
    setNotice(
      "Neuer Kalender-Link erstellt. Der alte Link ist ab sofort ungültig."
    );
    await onChanged?.();
  }

  async function handleSendSetupEmail() {
    setSendingEmail(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/me/calendar/email-setup", {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error?.message ||
            "Einrichtungs-E-Mail konnte nicht gesendet werden."
        );
        return;
      }
      setNotice(
        `Einrichtungs-Link an ${data.email} gesendet – einfach am PC, Tablet oder Handy öffnen.`
      );
    } catch {
      setError("Netzwerkfehler beim E-Mail-Versand.");
    } finally {
      setSendingEmail(false);
    }
  }

  async function handleManualSync(provider: ExternalCalendarProvider) {
    setSyncingProvider(provider);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/v1/me/calendar/connections/${provider.toLowerCase()}/sync`,
        { method: "POST" }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error?.message || "Synchronisation fehlgeschlagen."
        );
        return;
      }
      setSettings(data.calendar);
      const sr = data.syncResult;
      setNotice(
        sr.error
          ? sr.error
          : `${EXTERNAL_CALENDAR_PROVIDER_LABELS[provider]} aktualisiert (${sr.totalDesired} Termine synchron).`
      );
      await onChanged?.();
    } catch {
      setError("Netzwerkfehler bei der Synchronisation.");
    } finally {
      setSyncingProvider(null);
    }
  }

  async function handleConfirmDisconnect() {
    if (!disconnectTarget) return;
    setError(null);
    setNotice(null);
    const provider = disconnectTarget.provider;
    const res = await fetch(
      `/api/v1/me/calendar/connections/${provider.toLowerCase()}?deleteCalendar=${deleteRemoteOnDisconnect ? "true" : "false"}`,
      { method: "DELETE" }
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(data?.error?.message || "Verbindung konnte nicht getrennt werden.");
      return;
    }
    setSettings(data.calendar);
    setDisconnectTarget(null);
    setNotice(
      `${EXTERNAL_CALENDAR_PROVIDER_LABELS[provider]} wurde getrennt${
        data.remoteCalendarDeleted
          ? " und der ThrowOff-Kalender entfernt"
          : ""
      }.`
    );
    await onChanged?.();
  }

  async function patchTeamShare(patch: Partial<TeamCalendarShareDTO>) {
    if (!teamId) return;
    setSavingTeamShare(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/teams/${encodeURIComponent(teamId)}/calendar-share`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(
          data?.error?.message ||
            "Team-Kalender konnte nicht aktualisiert werden."
        );
        return;
      }
      setTeamShare(data.teamShare);
      setNotice("Team-Kalender aktualisiert.");
    } catch {
      setError("Netzwerkfehler beim Speichern.");
    } finally {
      setSavingTeamShare(false);
    }
  }

  async function handleRotateTeamToken() {
    if (!teamId) return;
    setError(null);
    const res = await fetch(
      `/api/v1/teams/${encodeURIComponent(teamId)}/calendar-share`,
      { method: "POST" }
    );
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      setError(data?.error?.message || "Team-Link konnte nicht erneuert werden.");
      return;
    }
    setTeamShare(data.teamShare);
    setTeamQrUrl(null);
    setNotice(
      "Neuer Team-Kalender-Link erstellt. Der bisherige Link funktioniert nicht mehr."
    );
  }

  function toggleTeamSelection(targetTeamId: string) {
    if (!settings) return;
    const allIds = settings.availableTeams.map((t) => t.teamId);
    const current =
      settings.preferences.selectedTeamIds.length === 0
        ? allIds
        : settings.preferences.selectedTeamIds;
    const next = current.includes(targetTeamId)
      ? current.filter((id) => id !== targetTeamId)
      : [...current, targetTeamId];
    if (next.length === 0) return; // Mindestens ein Team aktiv lassen
    const normalized = next.length === allIds.length ? [] : next;
    void patchPreferences({ selectedTeamIds: normalized });
  }

  const showTeamTabs = isStaff && Boolean(teamId);

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="max-w-xl"
          data-testid="calendar-sync-dialog"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-primary" />
              Mit deinem Kalender verbinden
            </DialogTitle>
            <DialogDescription>
              Trainings, Spiele, Treffpunkte &amp; deine Dienste erscheinen
              automatisch in deinem Smartphone- oder Büro-Kalender – auch bei
              Spielverlegungen.
            </DialogDescription>
          </DialogHeader>

          {showTeamTabs && (
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as "personal" | "team")}
            >
              <TabsList className="w-full">
                <TabsTrigger value="personal" className="flex-1">
                  Mein Kalender
                </TabsTrigger>
                <TabsTrigger value="team" className="flex-1">
                  <Share2 className="h-3.5 w-3.5" />
                  Team teilen
                </TabsTrigger>
              </TabsList>
            </Tabs>
          )}

          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900 dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200 flex items-center gap-2"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !settings ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Lade Kalender-Verbindung…
            </div>
          ) : activeTab === "personal" && settings ? (
            <div className="space-y-4">
              {/* 1. HAUPTBEREICH: Anbieter-Auswahl ohne Fachchinesisch */}
              <div className="space-y-2.5">
                {/* Apple Kalender (iPhone, iPad, Mac) */}
                <div className="rounded-xl border border-border p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-foreground">
                          Apple Kalender
                        </p>
                        {(platform === "ios" || platform === "macos") && (
                          <Badge variant="secondary">Dein Gerät</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        iPhone, iPad &amp; Mac – 1 Tipp genügt, aktualisiert sich
                        automatisch.
                      </p>
                    </div>
                    <Button
                      asChild
                      size="sm"
                      variant={
                        primaryChoice === "apple" ? "default" : "outline"
                      }
                      className="shrink-0"
                    >
                      <a href={settings.urls.webcalUrl}>
                        <Smartphone className="h-4 w-4" />
                        Abonnieren
                      </a>
                    </Button>
                  </div>
                </div>

                {/* Google Kalender (Echtzeit-OAuth wenn konfiguriert, sonst geführter Abo-/Mail-Flow) */}
                <div className="rounded-xl border border-border p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-foreground">
                          Google Kalender
                        </p>
                        {googleConnection?.status === "ACTIVE" && (
                          <Badge variant="fit">Echtzeit aktiv</Badge>
                        )}
                        {googleConnection?.status === "REAUTH_REQUIRED" && (
                          <Badge variant="injured">Neu verbinden</Badge>
                        )}
                        {!googleConnection &&
                          settings.capabilities.googleOAuthEnabled && (
                            <Badge variant="secondary">Echtzeit</Badge>
                          )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {googleConnection
                          ? `${googleConnection.externalAccountEmail ?? "Verbundenes Google-Konto"} · eigener „${googleConnection.externalCalendarName}“-Kalender`
                          : settings.capabilities.googleOAuthEnabled
                            ? "Legt einen eigenen „ThrowOff“-Kalender an und aktualisiert Änderungen in Sekunden."
                            : platform === "android"
                              ? "Am einfachsten per 1-Klick-E-Mail am PC oder Tablet verbinden – erscheint dann sofort auf dem Handy."
                              : "Im Browser mit 1 Klick hinzufügen – synchronisiert sich automatisch mit deinem Handy."}
                      </p>
                    </div>

                    {settings.capabilities.googleOAuthEnabled ? (
                      googleConnection ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {googleConnection.status === "REAUTH_REQUIRED" ? (
                            <Button asChild size="sm">
                              <a href="/api/v1/me/calendar/oauth/google/start?target=web">
                                Neu verbinden
                              </a>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={syncingProvider === "GOOGLE"}
                              onClick={() => void handleManualSync("GOOGLE")}
                            >
                              {syncingProvider === "GOOGLE" ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                              Sync
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Google Kalender trennen"
                            onClick={() => {
                              setDeleteRemoteOnDisconnect(true);
                              setDisconnectTarget(googleConnection);
                            }}
                          >
                            <Unlink className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          asChild
                          size="sm"
                          variant={
                            primaryChoice === "google-oauth"
                              ? "default"
                              : "outline"
                          }
                          className="shrink-0"
                        >
                          <a href="/api/v1/me/calendar/oauth/google/start?target=web">
                            Verbinden
                          </a>
                        </Button>
                      )
                    ) : platform === "android" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={
                          primaryChoice === "email-helper"
                            ? "default"
                            : "outline"
                        }
                        disabled={sendingEmail}
                        onClick={() => void handleSendSetupEmail()}
                        className="shrink-0"
                      >
                        {sendingEmail ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Mail className="h-4 w-4" />
                        )}
                        Link mailen
                      </Button>
                    ) : (
                      <Button
                        asChild
                        size="sm"
                        variant={
                          primaryChoice === "google-sub" ? "default" : "outline"
                        }
                        className="shrink-0"
                      >
                        <a
                          href={settings.urls.googleSubscribeUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Öffnen
                        </a>
                      </Button>
                    )}
                  </div>

                  {googleConnection?.lastSyncedAt && (
                    <p className="text-[11px] text-muted-foreground">
                      Zuletzt synchronisiert:{" "}
                      {formatGermanDateTime(googleConnection.lastSyncedAt, {
                        includeUhr: true,
                      })}{" "}
                      · {googleConnection.syncedEventCount} Einträge
                    </p>
                  )}
                  {googleConnection?.lastSyncError && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Hinweis: {googleConnection.lastSyncError}
                    </p>
                  )}
                </div>

                {/* Microsoft / Outlook (Privat & Beruf) */}
                <div className="rounded-xl border border-border p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-bold text-foreground">
                          Outlook &amp; Microsoft 365
                        </p>
                        {microsoftConnection?.status === "ACTIVE" && (
                          <Badge variant="fit">Echtzeit aktiv</Badge>
                        )}
                        {microsoftConnection?.status === "REAUTH_REQUIRED" && (
                          <Badge variant="injured">Neu verbinden</Badge>
                        )}
                        {!microsoftConnection &&
                          settings.capabilities.microsoftOAuthEnabled && (
                            <Badge variant="secondary">Echtzeit</Badge>
                          )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {microsoftConnection
                          ? `${microsoftConnection.externalAccountEmail ?? "Verbundenes Microsoft-Konto"} · eigener „${microsoftConnection.externalCalendarName}“-Kalender`
                          : settings.capabilities.microsoftOAuthEnabled
                            ? "Privat (Outlook.com) & Beruf (Microsoft 365) in einem eigenen Unterkalender."
                            : "Direkt im privaten Outlook.com oder geschäftlichen Microsoft 365 abonnieren."}
                      </p>
                    </div>

                    {settings.capabilities.microsoftOAuthEnabled ? (
                      microsoftConnection ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {microsoftConnection.status === "REAUTH_REQUIRED" ? (
                            <Button asChild size="sm">
                              <a href="/api/v1/me/calendar/oauth/microsoft/start?target=web">
                                Neu verbinden
                              </a>
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={syncingProvider === "MICROSOFT"}
                              onClick={() => void handleManualSync("MICROSOFT")}
                            >
                              {syncingProvider === "MICROSOFT" ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                              Sync
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label="Microsoft Kalender trennen"
                            onClick={() => {
                              setDeleteRemoteOnDisconnect(true);
                              setDisconnectTarget(microsoftConnection);
                            }}
                          >
                            <Unlink className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          asChild
                          size="sm"
                          variant={
                            primaryChoice === "microsoft-oauth"
                              ? "default"
                              : "outline"
                          }
                          className="shrink-0"
                        >
                          <a href="/api/v1/me/calendar/oauth/microsoft/start?target=web">
                            Verbinden
                          </a>
                        </Button>
                      )
                    ) : (
                      <div className="flex flex-wrap gap-1.5 shrink-0">
                        <Button asChild size="sm" variant="outline">
                          <a
                            href={settings.urls.outlookLiveSubscribeUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Privat
                          </a>
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <a
                            href={settings.urls.outlookOfficeSubscribeUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Beruf (M365)
                          </a>
                        </Button>
                      </div>
                    )}
                  </div>

                  {microsoftConnection?.lastSyncedAt && (
                    <p className="text-[11px] text-muted-foreground">
                      Zuletzt synchronisiert:{" "}
                      {formatGermanDateTime(microsoftConnection.lastSyncedAt, {
                        includeUhr: true,
                      })}{" "}
                      · {microsoftConnection.syncedEventCount} Einträge
                    </p>
                  )}
                  {microsoftConnection?.lastSyncError && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      Hinweis: {microsoftConnection.lastSyncError}
                    </p>
                  )}
                </div>

                {/* Vertrauens-Status für aktives Abo */}
                {settings.feedLastAccessedAt && (
                  <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Kalender-Abo aktiv · zuletzt abgerufen am{" "}
                      {formatGermanDateTime(settings.feedLastAccessedAt, {
                        includeUhr: true,
                      })}
                    </span>
                  </div>
                )}
              </div>

              {/* 2. PROGRESSIVE DISCLOSURE: Inhalte & Zeiten anpassen */}
              <div className="rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setShowCustomize((v) => !v)}
                  className="flex w-full items-center justify-between px-3.5 py-3 text-left text-sm font-semibold text-foreground hover:bg-muted/40 transition-colors rounded-xl cursor-pointer"
                  aria-expanded={showCustomize}
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-primary" />
                    Inhalte &amp; Zeiten anpassen
                  </span>
                  <span className="flex items-center gap-2 text-xs font-normal text-muted-foreground">
                    {savingPrefs && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {showCustomize ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {showCustomize && (
                  <div className="border-t border-border px-3.5 py-3.5 space-y-4 text-sm">
                    {settings.availableTeams.length > 1 && (
                      <div className="space-y-2">
                        <Label className="text-xs font-semibold text-muted-foreground">
                          Mannschaften &amp; Kinder im Kalender
                        </Label>
                        <div className="flex flex-wrap gap-1.5">
                          {settings.availableTeams.map((t) => {
                            const selected =
                              settings.preferences.selectedTeamIds.length ===
                                0 ||
                              settings.preferences.selectedTeamIds.includes(
                                t.teamId
                              );
                            return (
                              <button
                                key={t.teamId}
                                type="button"
                                disabled={savingPrefs}
                                onClick={() => toggleTeamSelection(t.teamId)}
                                className={cn(
                                  "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                                  selected
                                    ? "border-primary bg-primary/10 text-foreground"
                                    : "border-border bg-background text-muted-foreground"
                                )}
                              >
                                {selected ? "✓ " : ""}
                                {t.teamName}
                                <span className="opacity-70">
                                  {" "}
                                  ({t.relationLabel})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label className="text-xs font-semibold text-muted-foreground">
                        Welche Termine übertragen werden
                      </Label>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        {(
                          [
                            ["includeMatch", "Punktspiele"],
                            ["includeTraining", "Trainings"],
                            ["includeTournament", "Turniere"],
                            ["includeClubEvent", "Vereinstermine"],
                            ["includeDuties", "Meine Dienste"],
                            ["includeBuffetNotes", "Buffet-Mitbringsel"],
                          ] as const
                        ).map(([field, label]) => (
                          <label
                            key={field}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-2 cursor-pointer"
                          >
                            <span className="font-medium text-foreground">
                              {label}
                            </span>
                            <Switch
                              checked={settings.preferences[field]}
                              disabled={savingPrefs}
                              onCheckedChange={(checked) =>
                                void patchPreferences({ [field]: checked })
                              }
                            />
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <Label className="text-xs font-semibold">
                            Bei Spielen ab Treffpunkt blocken
                          </Label>
                          <p className="text-[11px] text-muted-foreground">
                            Blockiert die Anfahrtszeit mit, Titel zeigt den
                            Anwurf.
                          </p>
                        </div>
                        <Switch
                          checked={settings.preferences.blockFromMeetingTime}
                          disabled={savingPrefs}
                          onCheckedChange={(checked) =>
                            void patchPreferences({
                              blockFromMeetingTime: checked,
                            })
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <Label className="text-xs font-semibold">
                            Selbst abgesagte Termine ausblenden
                          </Label>
                          <p className="text-[11px] text-muted-foreground">
                            Hält deinen Kalender aufgeräumt, wenn du abgesagt
                            hast.
                          </p>
                        </div>
                        <Switch
                          checked={settings.preferences.hideDeclinedEvents}
                          disabled={savingPrefs}
                          onCheckedChange={(checked) =>
                            void patchPreferences({
                              hideDeclinedEvents: checked,
                            })
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <Label className="text-xs font-semibold">
                            Kurzfristige Änderungen (&lt; 24 Std.) per E-Mail
                          </Label>
                          <p className="text-[11px] text-muted-foreground">
                            Schickt bei kurzfristigen Absagen oder Hallenwechseln
                            sofort eine Mail mit .ics-Update.
                          </p>
                        </div>
                        <Switch
                          checked={settings.preferences.emailShortNoticeChanges}
                          disabled={savingPrefs}
                          onCheckedChange={(checked) =>
                            void patchPreferences({
                              emailShortNoticeChanges: checked,
                            })
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <Label
                          htmlFor="calendar-reminder-select"
                          className="text-xs font-semibold"
                        >
                          Erinnerung vor Terminen
                        </Label>
                        <SelectNative
                          id="calendar-reminder-select"
                          className="w-44 h-9 text-xs"
                          disabled={savingPrefs}
                          value={
                            settings.preferences.reminderMinutes === null
                              ? "default"
                              : String(settings.preferences.reminderMinutes)
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            const num = Number(val);
                            const nextReminder =
                              val === "default"
                                ? null
                                : (ALLOWED_REMINDER_MINUTES.find(
                                    (m) => m === num
                                  ) ?? null);
                            void patchPreferences({
                              reminderMinutes: nextReminder,
                            });
                          }}
                        >
                          <option value="default">
                            Kalender-Standard nutzen
                          </option>
                          {ALLOWED_REMINDER_MINUTES.map((m) => (
                            <option key={m} value={String(m)}>
                              {m} Minuten vorher
                            </option>
                          ))}
                        </SelectNative>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. PROGRESSIVE DISCLOSURE: Andere Kalender, QR-Code, E-Mail-Hilfe & Sicherheit */}
              <div className="rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setShowMoreOptions((v) => !v)}
                  className="flex w-full items-center justify-between px-3.5 py-3 text-left text-sm font-semibold text-foreground hover:bg-muted/40 transition-colors rounded-xl cursor-pointer"
                  aria-expanded={showMoreOptions}
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    Weitere Kalender, QR-Code &amp; Sicherheit
                  </span>
                  {showMoreOptions ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>

                {showMoreOptions && (
                  <div className="border-t border-border px-3.5 py-3.5 space-y-3.5 text-xs">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={sendingEmail}
                        onClick={() => void handleSendSetupEmail()}
                      >
                        {sendingEmail ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Mail className="h-3.5 w-3.5" />
                        )}
                        Einrichtungs-Link an meine E-Mail senden
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowPersonalQr((v) => !v)}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {showPersonalQr
                          ? "QR-Code ausblenden"
                          : "QR-Code fürs Handy"}
                      </Button>
                    </div>

                    {showPersonalQr && personalQrUrl && (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-white p-4 text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={personalQrUrl}
                          alt="QR-Code für dein persönliches Kalender-Abo"
                          width={180}
                          height={180}
                          className="rounded-lg"
                        />
                        <p className="text-[11px] text-zinc-600">
                          Mit der iPhone-Kamera scannen und direkt auf
                          „Abonnieren“ tippen.
                        </p>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Manueller Abo-Link (Samsung, Thunderbird, Nextcloud)
                      </Label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={settings.urls.feedUrl}
                          aria-label="Persönlicher Kalender-Abo-Link"
                          className="h-9 flex-1 rounded-lg border border-input bg-muted/40 px-2.5 font-mono text-[11px] text-foreground"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void copyToClipboard(
                              "personal",
                              settings.urls.feedUrl
                            )
                          }
                        >
                          {copiedKey === "personal" ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedKey === "personal" ? "Kopiert" : "Kopieren"}
                        </Button>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Dein Link ist geheim und nur für dich bestimmt. Fremde
                        Absagegründe, Verletzungen oder Notfallkontakte werden
                        niemals übertragen.
                      </p>
                    </div>

                    <div className="pt-1 border-t border-border flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        Link versehentlich weitergegeben?
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setConfirmRotatePersonal(true)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Link erneuern
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : activeTab === "team" && teamShare ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-border p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-foreground">
                      Teilbarer Spielplan für {teamName || teamShare.teamName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Für Familienkalender, Großeltern ohne Account oder die
                      Vereins-Website.
                    </p>
                  </div>
                  <Switch
                    checked={teamShare.isEnabled}
                    disabled={savingTeamShare}
                    onCheckedChange={(checked) =>
                      void patchTeamShare({ isEnabled: checked })
                    }
                  />
                </div>

                <div className="rounded-lg bg-muted/50 px-3 py-2 text-[11px] text-muted-foreground flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    DSGVO-sicher: Enthält ausschließlich allgemeine
                    Mannschaftstermine und Hallen – niemals Spielernamen,
                    Rückmeldungen, Dienste oder private Daten.
                  </span>
                </div>
              </div>

              {teamShare.isEnabled && teamShare.urls && (
                <>
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-muted-foreground">
                      Enthaltene Terminarten im Team-Kalender
                    </Label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {(
                        [
                          ["includeMatch", "Punktspiele"],
                          ["includeTournament", "Turniere"],
                          ["includeClubEvent", "Vereinstermine"],
                          ["includeTraining", "Trainingszeiten"],
                        ] as const
                      ).map(([field, label]) => (
                        <label
                          key={field}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-2 cursor-pointer"
                        >
                          <span className="font-medium text-foreground">
                            {label}
                          </span>
                          <Switch
                            checked={teamShare[field]}
                            disabled={savingTeamShare}
                            onCheckedChange={(checked) =>
                              void patchTeamShare({ [field]: checked })
                            }
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-semibold">
                      Teilbarer Abo-Link
                    </Label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={teamShare.urls.feedUrl}
                        aria-label="Teilbarer Team-Kalender-Link"
                        className="h-9 flex-1 rounded-lg border border-input bg-muted/40 px-2.5 font-mono text-[11px] text-foreground"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void copyToClipboard("team", teamShare.urls!.feedUrl)
                        }
                      >
                        {copiedKey === "team" ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedKey === "team" ? "Kopiert" : "Kopieren"}
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setShowTeamQr((v) => !v)}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        {showTeamQr ? "QR-Code ausblenden" : "QR-Code anzeigen"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setConfirmRotateTeam(true)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Link erneuern
                      </Button>
                    </div>

                    {showTeamQr && teamQrUrl && (
                      <div className="flex flex-col items-center gap-2 rounded-xl border border-border bg-white p-4 text-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={teamQrUrl}
                          alt="QR-Code für den Team-Spielplan"
                          width={180}
                          height={180}
                          className="rounded-lg"
                        />
                        <p className="text-[11px] text-zinc-600">
                          Ideal zum Ausdrucken am Hallenaushang oder für
                          Großeltern &amp; Familienkalender.
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmRotatePersonal}
        onOpenChange={setConfirmRotatePersonal}
        title="Persönlichen Kalender-Link erneuern?"
        description="Dein bisheriger Abo-Link wird sofort ungültig. Bereits verbundene Kalender-Abos müssen danach einmalig mit dem neuen Link verknüpft werden."
        confirmLabel="Neuen Link erstellen"
        onConfirm={handleRotatePersonalToken}
      />

      <ConfirmDialog
        open={confirmRotateTeam}
        onOpenChange={setConfirmRotateTeam}
        title="Team-Kalender-Link erneuern?"
        description="Der bisherige geteilte Spielplan-Link wird sofort ungültig."
        confirmLabel="Team-Link erneuern"
        onConfirm={handleRotateTeamToken}
      />

      <Dialog
        open={Boolean(disconnectTarget)}
        onOpenChange={(next) => !next && setDisconnectTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {disconnectTarget
                ? `${EXTERNAL_CALENDAR_PROVIDER_LABELS[disconnectTarget.provider]} trennen?`
                : "Verbindung trennen?"}
            </DialogTitle>
            <DialogDescription>
              Neue oder geänderte ThrowOff-Termine werden dann nicht mehr in
              Echtzeit in dieses Konto übertragen.
            </DialogDescription>
          </DialogHeader>
          <label className="flex items-start gap-2.5 rounded-lg border border-border p-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={deleteRemoteOnDisconnect}
              onChange={(e) => setDeleteRemoteOnDisconnect(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <span className="text-foreground">
              Den angelegten Unterkalender{" "}
              <strong>
                „{disconnectTarget?.externalCalendarName ?? "ThrowOff"}“
              </strong>{" "}
              im Konto direkt mitentfernen (sauberes Aufräumen).
            </span>
          </label>
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDisconnectTarget(null)}
            >
              Abbrechen
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleConfirmDisconnect()}
            >
              Verbindung trennen
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
