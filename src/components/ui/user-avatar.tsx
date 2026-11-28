"use client";

import { useState } from "react";
import { getAvatarToneIndex, getUserInitials } from "@/domain/avatar";
import { cn } from "@/lib/utils";

export type UserAvatarSize = "2xs" | "xs" | "sm" | "md" | "lg" | "xl";

export interface UserAvatarProps {
  src?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  email?: string | null;
  size?: UserAvatarSize;
  /** Optionale Trikotnummer als dezenter Eck-Chip (z. B. im Kader) */
  jerseyNumber?: number | null;
  /** Versteckt den Avatar für Screenreader, wenn der Name direkt daneben steht */
  decorative?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<UserAvatarSize, string> = {
  "2xs": "h-4 w-4 text-[9px]",
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-9 w-9 text-xs",
  lg: "h-11 w-11 text-sm",
  xl: "h-16 w-16 text-lg",
};

const JERSEY_BADGE_SIZE: Record<UserAvatarSize, string> = {
  "2xs": "px-1 text-[8px]",
  xs: "px-1 text-[8px]",
  sm: "px-1 text-[9px]",
  md: "px-1 py-px text-[9px]",
  lg: "px-1.5 py-px text-[10px]",
  xl: "px-1.5 py-0.5 text-[11px]",
};

/**
 * Ruhige, kontraststarke Initialen-Hintergründe (Light & Dark Mode) ohne
 * die Signal-Farbe `--primary` als Deko zu überladen.
 */
const INITIALS_TONES = [
  "bg-slate-200/90 text-slate-800 dark:bg-slate-700/80 dark:text-slate-100",
  "bg-sky-100 text-sky-900 dark:bg-sky-900/60 dark:text-sky-100",
  "bg-teal-100 text-teal-900 dark:bg-teal-900/60 dark:text-teal-100",
  "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-100",
  "bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-100",
  "bg-indigo-100 text-indigo-900 dark:bg-indigo-900/60 dark:text-indigo-100",
] as const;

function buildDisplayName(props: {
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  email?: string | null;
}): string {
  const combined = [props.firstName?.trim(), props.lastName?.trim()]
    .filter(Boolean)
    .join(" ");
  if (combined) return combined;
  if (props.name?.trim()) return props.name.trim();
  if (props.email?.trim()) return props.email.trim();
  return "Benutzer";
}

export function UserAvatar({
  src,
  firstName,
  lastName,
  name,
  email,
  size = "sm",
  jerseyNumber,
  decorative = false,
  className,
}: UserAvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const normalizedSrc = src?.trim() || null;
  const showImage = Boolean(normalizedSrc && failedSrc !== normalizedSrc);

  const displayName = buildDisplayName({ firstName, lastName, name, email });
  const initials = getUserInitials({ firstName, lastName, name, email });
  const toneClass =
    INITIALS_TONES[getAvatarToneIndex(displayName, INITIALS_TONES.length)];

  const avatarCircle = (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/70 font-semibold leading-none tracking-tight select-none",
        SIZE_CLASSES[size],
        !showImage && toneClass,
        showImage && "bg-muted",
        jerseyNumber == null && className
      )}
      aria-hidden={decorative || undefined}
      title={decorative ? undefined : displayName}
      data-testid="user-avatar"
    >
      {showImage ? (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={normalizedSrc!}
          alt={decorative ? "" : `Profilbild von ${displayName}`}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailedSrc(normalizedSrc)}
        />
      ) : (
        <span aria-label={decorative ? undefined : displayName}>
          {initials}
        </span>
      )}
    </span>
  );

  if (jerseyNumber === null || jerseyNumber === undefined) {
    return avatarCircle;
  }

  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      {avatarCircle}
      <span
        className={cn(
          "absolute -bottom-1 -right-1 rounded-full bg-secondary font-mono font-bold leading-tight text-secondary-foreground ring-2 ring-card",
          JERSEY_BADGE_SIZE[size]
        )}
      >
        #{jerseyNumber}
      </span>
    </span>
  );
}
