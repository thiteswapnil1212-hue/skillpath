import { getNeonAuth } from "@/lib/auth/neon-auth";
import { apiFailure } from "@/types/api";

/**
 * Neon Auth (Managed Better Auth) proxy handler. The SDK instance is
 * created lazily per request so importing this route never throws when
 * the Neon environment is absent — demo mode answers 503 instead.
 */
async function handle(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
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
