import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
} from "node:crypto";

const VERSION_PREFIX = "v1";
const HKDF_SALT = Buffer.from("throwoff-calendar-secret-box-salt", "utf-8");
const HKDF_INFO = Buffer.from("throwoff-calendar-aes256gcm-v1", "utf-8");

function resolveMasterSecret(): string {
  const dedicated = process.env.CALENDAR_ENCRYPTION_KEY?.trim();
  if (dedicated && dedicated.length >= 16) {
    return dedicated;
  }
  const authSecret = process.env.BETTER_AUTH_SECRET?.trim();
  if (authSecret && authSecret.length >= 16) {
    return authSecret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "CALENDAR_ENCRYPTION_KEY oder BETTER_AUTH_SECRET muss in Produktion gesetzt sein."
    );
  }
  return "throwoff-dev-calendar-secret-fallback-do-not-use-in-prod";
}

function deriveAesKey(masterSecret = resolveMasterSecret()): Buffer {
  const derived = hkdfSync(
    "sha256",
    Buffer.from(masterSecret, "utf-8"),
    HKDF_SALT,
    HKDF_INFO,
    32
  );
  return Buffer.from(derived);
}

/**
 * Verschlüsselt ein Geheimnis (OAuth Access/Refresh Token, Feed-Token, PKCE-Verifier)
 * authentifiziert mittels AES-256-GCM.
 */
export function encryptSecret(
  plaintext: string,
  masterSecret?: string
): string {
  const key = deriveAesKey(masterSecret);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf-8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return [
    VERSION_PREFIX,
    iv.toString("base64url"),
    authTag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

/**
 * Entschlüsselt einen mit `encryptSecret` erzeugten AES-256-GCM-Ciphertext.
 */
export function decryptSecret(
  payload: string,
  masterSecret?: string
): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error("Ungültiges verschlüsseltes Token-Format.");
  }
  const [, ivB64, tagB64, cipherB64] = parts;
  const key = deriveAesKey(masterSecret);
  const iv = Buffer.from(ivB64, "base64url");
  const authTag = Buffer.from(tagB64, "base64url");
  const ciphertext = Buffer.from(cipherB64, "base64url");

  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf-8");
}

/**
 * Erzeugt einen kryptografisch zufälligen, URL-sicheren 256-Bit-Token.
 */
export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/**
 * Deterministischer SHA-256-Hash (Hex) für O(1)-Datenbank-Lookups geheimer Tokens.
 */
export function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf-8").digest("hex");
}

/**
 * Erzeugt ein RFC 7636 PKCE-Paar (S256) für OAuth 2.0 Flows (Google & Microsoft).
 */
export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256")
    .update(codeVerifier, "ascii")
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}
