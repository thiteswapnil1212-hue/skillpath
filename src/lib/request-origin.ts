/**
 * Same-origin guard for cookie-authenticated POST routes (CSRF defence in
 * depth on top of SameSite=Lax cookies). Browsers always send Origin on
 * POST; when Origin/Referer is present it must match the Host. Requests
 * with no Origin and no Referer (non-browser clients, some privacy
 * setups) are allowed — SameSite cookies still block the classic
 * cross-site form POST, and rejecting header-less clients would break
 * legitimate API use without stopping a determined attacker.
 */
export function isSameOriginRequest(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") return false;
  const host = request.headers.get("host");
  if (!host) return true;
  const origin = request.headers.get("origin") ?? request.headers.get("referer");
  if (!origin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function crossOriginResponse(): Response {
  return Response.json(
    { ok: false, error: { code: "CROSS_ORIGIN_REQUEST", message: "This request did not come from SkillPath. Reload the page and try again." } },
    { status: 403 },
  );
}
