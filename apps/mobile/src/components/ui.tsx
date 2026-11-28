import NetInfo from "@react-native-community/netinfo";
import { useIsRestoring, useQuery } from "@tanstack/react-query";
import {
  formatGermanDateTime,
  getAvatarToneIndex,
  getUserInitials,
  resolveAvatarImageUrl,
} from "@throwoff/shared";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { getAuthHeaders } from "../lib/auth-client";
import { API_URL } from "../lib/config";
import { colors, radius, spacing } from "../theme";

export function Screen({ children, style, ...rest }: ViewProps) {
  return (
    <View style={[styles.screen, style]} {...rest}>
      <OfflineBanner />
      {children}
    </View>
  );
}

export function Card({ children, style, ...rest }: ViewProps) {
  return (
    <View style={[styles.card, style]} {...rest}>
      {children}
    </View>
  );
}

export function Title({ children }: { children: React.ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Muted({ children }: { children: React.ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

export function Body({ children }: { children: React.ReactNode }) {
  return <Text style={styles.body}>{children}</Text>;
}

const AVATAR_SIZES = {
  "2xs": { box: 20, fontSize: 9 },
  xs: { box: 24, fontSize: 10 },
  sm: { box: 32, fontSize: 12 },
  md: { box: 40, fontSize: 14 },
  lg: { box: 56, fontSize: 18 },
} as const;

const AVATAR_TONES: ReadonlyArray<{ bg: string; fg: string; border: string }> = [
  { bg: "#1e293b", fg: "#e2e8f0", border: "#334155" },
  { bg: "#0c2d48", fg: "#7dd3fc", border: "#164e63" },
  { bg: "#063b2d", fg: "#6ee7b7", border: "#065f46" },
  { bg: "#1e1b4b", fg: "#c7d2fe", border: "#3730a3" },
  { bg: "#451a03", fg: "#fcd34d", border: "#78350f" },
  { bg: "#4c0519", fg: "#fda4af", border: "#881337" },
];

export type MobileAvatarSize = keyof typeof AVATAR_SIZES;

export interface MobileUserAvatarProps {
  src?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  email?: string | null;
  size?: MobileAvatarSize;
  style?: StyleProp<ViewStyle>;
}

export function UserAvatar({
  src,
  firstName,
  lastName,
  name,
  email,
  size = "md",
  style,
}: MobileUserAvatarProps) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const resolvedUri = resolveAvatarImageUrl(src, API_URL);
  const isApiImage = Boolean(resolvedUri && resolvedUri.startsWith(API_URL));

  const authHeadersQuery = useQuery({
    queryKey: ["auth-image-headers"],
    queryFn: getAuthHeaders,
    enabled: isApiImage,
    staleTime: 60_000,
  });

  const initials = getUserInitials({ firstName, lastName, name, email });
  const seed =
    [firstName?.trim(), lastName?.trim()].filter(Boolean).join(" ") ||
    name?.trim() ||
    email?.trim() ||
    initials;
  const tone = AVATAR_TONES[getAvatarToneIndex(seed, AVATAR_TONES.length)];
  const dims = AVATAR_SIZES[size];
  const half = dims.box / 2;

  const canRenderImage = Boolean(
    resolvedUri &&
      failedUri !== resolvedUri &&
      (!isApiImage || authHeadersQuery.data !== undefined)
  );

  return (
    <View
      style={[
        styles.avatarCircle,
        {
          width: dims.box,
          height: dims.box,
          borderRadius: half,
          backgroundColor: tone.bg,
          borderColor: tone.border,
        },
        style,
      ]}
    >
      {canRenderImage && resolvedUri ? (
        <Image
          source={
            isApiImage
              ? { uri: resolvedUri, headers: authHeadersQuery.data }
              : { uri: resolvedUri }
          }
          onError={() => setFailedUri(resolvedUri)}
          style={{
            width: dims.box,
            height: dims.box,
            borderRadius: half,
          }}
          resizeMode="cover"
        />
      ) : (
        <Text
          numberOfLines={1}
          style={[
            styles.avatarInitials,
            { fontSize: dims.fontSize, color: tone.fg },
          ]}
        >
          {initials}
        </Text>
      )}
    </View>
  );
}

export function Button({
  label,
  variant = "primary",
  loading,
  disabled,
  ...rest
}: PressableProps & {
  label: string;
  variant?: "primary" | "secondary" | "danger";
  loading?: boolean;
}) {
  const bg =
    variant === "primary"
      ? colors.primary
      : variant === "danger"
        ? colors.danger
        : colors.surfaceAlt;
  const fg = variant === "primary" ? colors.primaryText : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: pressed || disabled ? 0.7 : 1 },
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text style={[styles.buttonLabel, { color: fg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <View style={styles.center}>
      <Muted>{text}</Muted>
    </View>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  const message =
    error instanceof Error ? error.message : "Unbekannter Fehler.";
  return (
    <View style={styles.center}>
      <Text style={{ color: colors.danger }}>{message}</Text>
    </View>
  );
}

/** Zeigt an, wenn die App offline ist und zwischengespeicherte Daten angezeigt werden. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  const restoring = useIsRestoring();

  useEffect(
    () =>
      NetInfo.addEventListener((state) => {
        setOffline(state.isConnected === false);
      }),
    []
  );

  if (!offline && !restoring) return null;
  return (
    <View style={styles.offline}>
      <Text style={styles.offlineText}>
        {restoring
          ? "Lade gespeicherte Daten …"
          : "Offline – du siehst zwischengespeicherte Daten."}
      </Text>
    </View>
  );
}

export function formatDateTime(iso: string | null | undefined): string {
  return formatGermanDateTime(iso, { includeWeekday: true, includeUhr: true });
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing(4),
    gap: spacing(1.5),
  },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  muted: { color: colors.textMuted, fontSize: 14 },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  avatarCircle: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
  },
  avatarInitials: {
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  button: {
    minHeight: 44,
    borderRadius: radius.sm,
    paddingHorizontal: spacing(4),
    alignItems: "center",
    justifyContent: "center",
  },
  buttonLabel: { fontSize: 15, fontWeight: "700" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing(6),
  },
  offline: {
    backgroundColor: colors.warning,
    paddingVertical: spacing(1.5),
    paddingHorizontal: spacing(4),
  },
  offlineText: { color: colors.primaryText, fontWeight: "600", fontSize: 13 },
});
