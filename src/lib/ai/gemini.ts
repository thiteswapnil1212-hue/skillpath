// Server-only Gemini client for short, grounded JSON answers.
//
// Mirrors the teacher question route pattern (same model, same
// responseMimeType/responseSchema approach) so provider behaviour stays
// consistent across the app. Never import this from client components:
// GEMINI_API_KEY lives only in the server environment, and this module
// reads it only on the server. Callers must validate the returned JSON
// against their own schema and treat provider output as untrusted.

const MODEL = "gemini-3.8-flash";
const GENERATION_TEMPERATURE = 0.2;
const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_MAX_OUTPUT_TOKENS = 1024;

export interface GeminiJsonOptions {
  maxOutputTokens?: number;
  timeoutMs?: number;
  requestSignal?: AbortSignal;
}

function parseJson(text: string): unknown | null {
  try {
    return JSON.parse(text.replace(/^```json\s*/i, "").replace(/\s*```$/, "").trim());
  } catch {
    return null;
  }
}

function responseText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const parts = (candidates[0] as { content?: { parts?: unknown } }).content?.parts;
  if (!Array.isArray(parts)) return null;
  const text = parts
    .map((part) => (part && typeof part === "object" ? (part as { text?: unknown }).text : null))
    .filter((part): part is string => typeof part === "string")
    .join("");
  return text.trim().length > 0 ? text : null;
}

/**
 * Ask Gemini for a JSON object matching `responseSchema`.
 * Throws GEMINI_NOT_CONFIGURED when no key is set, GEMINI_TIMEOUT on
 * timeout, GEMINI_UNREACHABLE when the network fails, GEMINI_REQUEST_FAILED
 * on a non-2xx response, and INVALID_GEMINI_RESPONSE when the reply is not
 * usable JSON. Never throws a raw upstream body.
 */
export async function generateGeminiJson(
  prompt: string,
  responseSchema: Record<string, unknown>,
  options: GeminiJsonOptions = {},
): Promise<unknown> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_NOT_CONFIGURED");
  const timeoutMs = Number.isFinite(options.timeoutMs) && (options.timeoutMs as number) >= 1_000
    ? Math.min(options.timeoutMs as number, 120_000)
    : DEFAULT_TIMEOUT_MS;
  const maxOutputTokens = Number.isFinite(options.maxOutputTokens) && (options.maxOutputTokens as number) >= 128
    ? Math.min(Math.floor(options.maxOutputTokens as number), 8192)
    : DEFAULT_MAX_OUTPUT_TOKENS;

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException("Gemini request timed out.", "TimeoutError"));
  }, timeoutMs);
  const requestSignal = options.requestSignal;
  const abortFromCaller = () => controller.abort(requestSignal?.reason);
  if (requestSignal?.aborted) abortFromCaller();
  else requestSignal?.addEventListener("abort", abortFromCaller, { once: true });

  try {
    let upstream: Response;
    try {
      upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
        {
          method: "POST",
          // Key in a header, never the URL query (URLs land in logs).
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", responseSchema, temperature: GENERATION_TEMPERATURE, maxOutputTokens },
          }),
          signal: controller.signal,
        },
      );
    } catch {
      if (timedOut) throw new Error("GEMINI_TIMEOUT");
      if (requestSignal?.aborted) throw new Error("GEMINI_CANCELLED");
      throw new Error("GEMINI_UNREACHABLE");
    }
    const payload: unknown = await upstream.json().catch(() => null);
    if (!upstream.ok) throw new Error("GEMINI_REQUEST_FAILED");
    const text = responseText(payload);
    const parsed = text ? parseJson(text) : null;
    if (!parsed) throw new Error("INVALID_GEMINI_RESPONSE");
    return parsed;
  } finally {
    clearTimeout(timeoutId);
    requestSignal?.removeEventListener("abort", abortFromCaller);
  }
}
