import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Neon (Postgres + Managed Better Auth) configuration, server-only.
 *
 * Production persistence/auth needs all three variables:
 *   DATABASE_URL            Neon Postgres connection string
 *   NEON_AUTH_BASE_URL      Neon Auth URL for this branch/project
 *   NEON_AUTH_COOKIE_SECRET 32+ character secret for the session cookie cache
 *
 * Partial configuration counts as unconfigured: with any variable missing
 * the app stays in demo mode exactly as it did before Neon existed, so the
 * public demo keeps working with no environment at all. Nothing here throws
 * at import or build time; the SQL client is created lazily on first use.
 */
export function isNeonConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL
    && process.env.NEON_AUTH_BASE_URL
    && process.env.NEON_AUTH_COOKIE_SECRET,
  );
}

type SqlClient = NeonQueryFunction<false, false>;

let cachedClient: SqlClient | null = null;
let cachedUrl: string | null = null;

/**
 * The server-side SQL client, or null when Neon is not configured.
 * Callers treat null as "demo mode" (local/demo store or a 503), never as
 * an error. Every query must scope by the verified session user id with
 * bound parameters — there is no row-level security underneath anymore,
 * the predicates in each query are the authorization boundary.
 */
export function getDb(): SqlClient | null {
  if (!isNeonConfigured()) return null;
  const url = process.env.DATABASE_URL as string;
  if (!cachedClient || cachedUrl !== url) {
    cachedClient = neon(url);
    cachedUrl = url;
  }
  return cachedClient;
}

/** Runs one parameterized query. Returns null when Neon is unconfigured. */
export async function dbQuery<T extends Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[] | null> {
  const sql = getDb();
  if (!sql) return null;
  const rows = await sql.query(text, params);
  return rows as T[];
}
