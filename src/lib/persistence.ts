import { isNeonConfigured } from "@/lib/neon/server";

export class PersistenceConfigurationError extends Error {
  readonly code = "PERSISTENCE_NOT_CONFIGURED";

  constructor(resource: string) {
    super(`${resource} requires Neon persistence in production. Configure DATABASE_URL, NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET in the deployment environment.`);
    this.name = "PersistenceConfigurationError";
  }
}

/**
 * Local JSON storage is only for the intentional demo fallback; it is not
 * durable on serverless hosts. In production it is allowed only when the
 * caller is serving a demo identity AND demo mode was explicitly enabled
 * (STUDENT_DEMO_MODE / TEACHER_DEMO_MODE = "true"). Production without
 * Neon and without explicit demo opt-in must fail loudly instead of
 * silently writing non-durable local files that vanish on redeploy.
 */
export function assertLocalPersistenceAllowed(resource: string, demoMode = false): void {
  if (process.env.NODE_ENV !== "production") return;
  const demoExplicitlyEnabled = process.env.STUDENT_DEMO_MODE === "true" || process.env.TEACHER_DEMO_MODE === "true";
  if (demoMode && demoExplicitlyEnabled) return;
  if (demoMode && isNeonConfigured()) return;
  throw new PersistenceConfigurationError(resource);
}

export function isPersistenceConfigurationError(error: unknown): error is PersistenceConfigurationError {
  return error instanceof PersistenceConfigurationError;
}

const FILESYSTEM_ERROR_CODES = new Set(["EROFS", "ENOENT", "EACCES", "EPERM", "ENOSPC", "EISDIR", "ENOTDIR"]);

export function isFilesystemError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && FILESYSTEM_ERROR_CODES.has(String((error as { code: unknown }).code)));
}

export function persistenceErrorDetails(error: unknown, fallbackCode: string, fallbackMessage: string): { code: string; message: string; status: 500 | 503 } {
  if (isPersistenceConfigurationError(error)) return { code: error.code, message: error.message, status: 503 };
  // Raw filesystem errors (e.g. EROFS on serverless) must never reach users.
  if (isFilesystemError(error)) {
    return { code: "STORAGE_UNAVAILABLE", message: "Saving is not available right now. Try again later.", status: 503 };
  }
  return { code: fallbackCode, message: fallbackMessage, status: 500 };
}
