import { createNeonAuth } from "@neon/auth/next/server";
import { isNeonConfigured } from "@/lib/neon/server";

type NeonAuth = ReturnType<typeof createNeonAuth>;

let cachedAuth: NeonAuth | null = null;

/**
 * The Neon Auth (Managed Better Auth) server instance, created lazily so
 * importing this module never throws when the Neon environment is absent
 * (demo mode, build time, tests). Returns null when unconfigured; callers
 * fall back to demo sessions or answer AUTH_NOT_CONFIGURED.
 */
export function getNeonAuth(): NeonAuth | null {
  if (!isNeonConfigured()) return null;
  cachedAuth ??= createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL as string,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET as string },
  });
  return cachedAuth;
}
