import { DomainError } from "./errors";
import {
  ALLOWED_CLUB_LOGO_MIME_TYPES,
  detectImageMimeType,
  type AllowedClubLogoMimeType,
} from "./services/nuliga-club-logo";

export const MAX_USER_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
export const MIN_USER_AVATAR_BYTES = 32;

export const ALLOWED_USER_AVATAR_MIME_TYPES = ALLOWED_CLUB_LOGO_MIME_TYPES;
export type AllowedUserAvatarMimeType = AllowedClubLogoMimeType;

export interface ValidatedUserAvatar {
  data: Uint8Array;
  mimeType: AllowedUserAvatarMimeType;
}

export interface UserInitialsInput {
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  email?: string | null;
}

function extractLeadingLetter(value: string): string {
  const match = value.match(/[\p{L}\p{N}]/u);
  return match ? match[0] : "";
}

function extractLetters(value: string): string[] {
  const matches = value.match(/[\p{L}\p{N}]/gu);
  return matches ?? [];
}

/**
 * Erzeugt ein 1- bis 2-stelliges Kürzel (Initialen) aus Vor-/Nachname,
 * vollständigem Anzeigenamen oder E-Mail-Adresse (Unicode-/Umlaut-sicher).
 */
export function getUserInitials(
  input: UserInitialsInput | string | null | undefined
): string {
  if (!input) return "?";

  const normalized: UserInitialsInput =
    typeof input === "string" ? { name: input } : input;

  const first = normalized.firstName?.trim() ?? "";
  const last = normalized.lastName?.trim() ?? "";

  if (first && last) {
    const a = extractLeadingLetter(first);
    const b = extractLeadingLetter(last);
    const combined = `${a}${b}`;
    if (combined) return combined.toLocaleUpperCase("de-DE").slice(0, 2);
  }

  const fullName = normalized.name?.trim() || first || last;
  if (fullName) {
    const parts = fullName.split(/\s+/).filter((p) => extractLeadingLetter(p));
    if (parts.length >= 2) {
      const a = extractLeadingLetter(parts[0]);
      const b = extractLeadingLetter(parts[parts.length - 1]);
      const combined = `${a}${b}`;
      if (combined) return combined.toLocaleUpperCase("de-DE").slice(0, 2);
    }
    if (parts.length === 1) {
      const letters = extractLetters(parts[0]);
      if (letters.length > 0) {
        return letters
          .slice(0, 2)
          .join("")
          .toLocaleUpperCase("de-DE")
          .slice(0, 2);
      }
    }
  }

  const emailLocal = normalized.email?.trim().split("@")[0] ?? "";
  if (emailLocal) {
    const letters = extractLetters(emailLocal);
    if (letters.length > 0) {
      return letters
        .slice(0, 2)
        .join("")
        .toLocaleUpperCase("de-DE")
        .slice(0, 2);
    }
  }

  return "?";
}

/**
 * Ermittelt aus einem Namen oder einer User-ID deterministisch einen
 * Paletten-Index (für ruhige, konsistente Avatar-Hintergrundfarben ohne Bild).
 */
export function getAvatarToneIndex(
  seed: string | null | undefined,
  paletteSize: number
): number {
  if (paletteSize <= 1) return 0;
  const text = (seed ?? "").trim().toLowerCase();
  if (!text) return 0;
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash % paletteSize;
}

/**
 * Baut den versionierten API-Pfad für ein gespeichertes Benutzer-Profilbild.
 */
export function buildUserAvatarUrl(
  userId: string,
  version: number = Date.now()
): string {
  return `/api/v1/users/${encodeURIComponent(userId)}/avatar?v=${version}`;
}

/**
 * Löst relative `/api/v1/...`-Avatar-URLs optional gegen eine Basis-URL auf
 * (z. B. `API_URL` in der nativen Mobile-App).
 */
export function resolveAvatarImageUrl(
  avatarUrl: string | null | undefined,
  baseUrl?: string
): string | null {
  const trimmed = avatarUrl?.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("/")) {
    const cleanBase = (baseUrl ?? "").replace(/\/+$/, "");
    return cleanBase ? `${cleanBase}${trimmed}` : trimmed;
  }
  return null;
}

/**
 * Validiert Profilbild-Uploads streng anhand von Größe und Magic Bytes
 * (PNG, JPEG, WebP, GIF – blockiert SVG/HTML und manipulierte Dateien).
 */
export function validateUserAvatarBinary(
  bytes: Uint8Array
): ValidatedUserAvatar {
  if (bytes.length < MIN_USER_AVATAR_BYTES) {
    throw DomainError.validation(
      "Die hochgeladene Datei ist leer oder ungültig.",
      {
        file: ["Bitte wähle eine gültige Bilddatei (PNG, JPG, WebP oder GIF)."],
      }
    );
  }

  if (bytes.length > MAX_USER_AVATAR_BYTES) {
    throw DomainError.validation(
      "Das Profilbild darf maximal 2 MB groß sein.",
      {
        file: ["Bitte wähle ein Bild mit maximal 2 MB Dateigröße."],
      }
    );
  }

  const mimeType = detectImageMimeType(bytes);
  if (!mimeType) {
    throw DomainError.validation(
      "Nicht unterstütztes Bildformat. Erlaubt sind PNG, JPG, WebP und GIF.",
      {
        file: ["Bitte lade eine PNG-, JPG-, WebP- oder GIF-Datei hoch."],
      }
    );
  }

  return { data: bytes, mimeType };
}
