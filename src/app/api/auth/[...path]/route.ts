import { getNeonAuth } from "@/lib/auth/neon-auth";
import { checkRateLimit, rateLimitKey, rateLimitResponse } from "@/lib/rate-limit";
import { apiFailure } from "@/types/api";
import { crossOriginResponse, isSameOriginRequest } from "@/lib/request-origin";

/**
 * Neon Auth (Managed Better Auth) proxy handler. The SDK instance is
 * created lazily per request so importing this route never throws when
 * the Neon environment is absent — demo mode answers 503 instead.
 */
async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  // The proxy must not be a credential-stuffing bypass around the custom
  // sign-in/sign-up limits: mutations get the same-origin check, credential
  // endpoints the tight bucket, and every other mutation the general cap.
  if (request.method.toUpperCase() !== "GET") {
    if (!isSameOriginRequest(request)) return crossOriginResponse();
    const path = new URL(request.url).pathname.toLowerCase();
    const credentialPath = path.includes("sign-in") || path.includes("sign-up")
      || path.includes("signin") || path.includes("signup")
      || path.includes("forget-password") || path.includes("reset-password");
    const limit = checkRateLimit(
      rateLimitKey(request, credentialPath ? "auth-proxy-credential" : "auth-proxy"),
      credentialPath ? 10 : 20,
      60_000,
    );
    if (!limit.allowed) return rateLimitResponse(limit.retryAfterSeconds);
  }
  const auth = getNeonAuth();
  if (!auth) {
    return Response.json(apiFailure(
      "AUTH_NOT_CONFIGURED",
      "Real accounts are not configured yet. Use Try demo on the home page for now.",
    ), { status: 503 });
  }
  const handlers = auth.handler();
  const method = request.method.toUpperCase() as keyof typeof handlers;
  const handler = handlers[method];
  if (!handler) {
    return Response.json(apiFailure("METHOD_NOT_ALLOWED", "Method not allowed."), { status: 405 });
  }
  return handler(request, context);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
