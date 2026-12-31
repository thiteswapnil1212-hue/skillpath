import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * HMAC-signed identity cookies for anonymous and demo identities.
 *
 * An unsigned cookie value is a claim anyone can forge (the P0 audit found
 * the learner cookie trusted as account identity). Values issued here are
 * `v1.<purpose>.<id>.<signature>`; the purpose is inside the signed payload
 * so an anonymous-learner cookie can never be replayed as a demo-student
 * or demo-teacher cookie. Account identity never travels in these cookies
 * at all — signed-in identity comes from the Neon Auth session only.
 *
 * Secret: SKILLPATH_COOKIE_SECRET, falling back to NEON_AUTH_COOKIE_SECRET,
 * at least 32 characters. In production a missing/short secret fails
 * closed (no anonymous/demo identity is issued or accepted). Outside
 * production an ephemeral per-process secret keeps local development
 * working; cookies simply stop verifying after a restart.
 */

export type SignedCookiePurpose = "anon-learner" | "demo-student" | "demo-teacher";

const MIN_SECRET_LENGTH = 32;
const ID_PATTERN = /^[A-Za-z0-9:_-]{1,160}$/;

const ephemeral = globalThis as typeof globalThis & { __skillpathEphemeralCookieSecret?: string };

export class CookieSecretNotConfiguredError extends Error {
  readonly code = "COOKIE_SECRET_NOT_CONFIGURED";
  constructor() {
    super("Anonymous and demo identities need a server cookie secret. Set SKILLPATH_COOKIE_SECRET (32+ characters) in the deployment environment.");
    this.name = "CookieSecretNotConfiguredError";
  }
}

function cookieSecret(): string | null {
  const configured = process.env.SKILLPATH_COOKIE_SECRET || process.env.NEON_AUTH_COOKIE_SECRET;
  if (configured && configured.length >= MIN_SECRET_LENGTH) return configured;
  if (process.env.NODE_ENV === "production") return null;
  ephemeral.__skillpathEphemeralCookieSecret ??= randomBytes(32).toString("hex");
  return ephemeral.__skillpathEphemeralCookieSecret;
}

export function isCookieSigningConfigured(): boolean {
  return cookieSecret() !== null;
}

function signature(secret: string, purpose: SignedCookiePurpose, id: string): string {
  return createHmac("sha256", secret).update(`v1.${purpose}.${id}`).digest("base64url");
}

/** Signs an identity id for one purpose. Throws when no secret is configured. */
export function signIdentityCookie(purpose: SignedCookiePurpose, id: string): string {
  if (!ID_PATTERN.test(id)) throw new TypeError("Invalid identity id.");
  const secret = cookieSecret();
  if (!secret) throw new CookieSecretNotConfiguredError();
  return `v1.${purpose}.${id}.${signature(secret, purpose, id)}`;
}

/**
 * Returns the id only when the cookie was issued by this server for this
 * exact purpose. Unsigned, tampered, cross-purpose, or legacy plain-id
 * cookies all return null.
 */
export function verifyIdentityCookie(
  purpose: SignedCookiePurpose,
  value: string | undefined | null,
): string | null {
  if (!value) return null;
  const secret = cookieSecret();
  if (!secret) return null;
  const parts = value.split(".");
  if (parts.length !== 4 || parts[0] !== "v1" || parts[1] !== purpose) return null;
  const id = parts[2];
  if (!ID_PATTERN.test(id)) return null;
  const expected = Buffer.from(signature(secret, purpose, id));
  const presented = Buffer.from(parts[3]);
  if (expected.length !== presented.length || !timingSafeEqual(expected, presented)) return null;
  return id;
}
