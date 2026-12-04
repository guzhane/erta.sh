// Pure Cloudflare Worker request router and `/api/miso` boundary checks.
// Injectable dependencies (`env`, `deps`) keep every branch testable offline in `node --test`.

import { MISO_MAX_QUESTION_LENGTH, miso } from "../src/data/secrets.ts";
import {
  isGameId,
  LEADERBOARD_LIMIT,
  parseScoreSubmission,
  SCORES_ENDPOINT_PATH,
  SCORES_MAX_BODY_BYTES,
} from "../src/lib/scores-schema.ts";
import {
  parseTelemetryBatch,
  TELEMETRY_ENDPOINT_PATH,
  TELEMETRY_MAX_BODY_BYTES,
  type TelemetryBatch,
} from "../src/lib/telemetry-schema.ts";
import { countQuestionsToday, logQuestion, type MisoQuestionLogEntry, parseDailyCap } from "./db.ts";
import { askGemini, MisoUpstreamError, resolveGeminiModel } from "./gemini.ts";
import { getTopScores, insertScore } from "./scores-db.ts";
import { insertTelemetryEvents, type TelemetryEventRow } from "./telemetry-db.ts";
import type { D1DatabaseBinding, WorkerDeps, WorkerEnv, WorkerExecutionContext } from "./types.ts";

export const MISO_ENDPOINT_PATH = "/api/miso";
export const MISO_MAX_BODY_BYTES = 2048;
export const MISO_RATE_LIMIT_RETRY_SECONDS = "60";
export const TELEMETRY_RATE_LIMIT_RETRY_SECONDS = "60";
export const SCORES_RATE_LIMIT_RETRY_SECONDS = "60";
export const PLAIN_HOSTS = new Set(["plain.erta.sh", "plain.staging.erta.sh"]);
export const STAGING_HOSTS = new Set(["staging.erta.sh", "plain.staging.erta.sh"]);

// `navigator.sendBeacon` may send either type, so both are accepted for telemetry.
const TELEMETRY_MEDIA_TYPES = new Set<string>(["application/json", "text/plain"]);

// Security and cache headers mirrored from `public/_headers` (tested in `worker/handler.test.ts` to stay in lockstep).
// Cloudflare Workers Static Assets does not apply `_headers` to requests intercepted by `run_worker_first` (`/` and
// `/index.html` in production; `/*` in staging), so the Worker attaches them on every `ASSETS.fetch` response.
export const ASSET_SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'sha256-WZRJfWvsnNCPcxzZwvyhovnZGqhZaC+8gPGPRbx6wTk=' 'sha256-KDR1+fWtUWx0cIQf2PbBNhRda2Ea/G9qLcnCc+j9Qrc='; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
} as const;
export const ASSET_DEFAULT_CACHE_CONTROL = "public, max-age=0, must-revalidate";
export const ASSET_IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
} as const;

const ALLOWED_ORIGINS = new Set<string>(["https://erta.sh", "https://staging.erta.sh"]);
const SAFE_ERROR_NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;

type BodyReadResult = { ok: true; text: string } | { ok: false; reason: "too_large" | "invalid_utf8" | "unreadable" };
type QuestionParseResult = { ok: true; question: string } | { ok: false; error: string };

function sanitizeErrorName(error: unknown): string {
  if (error instanceof Error && typeof error.name === "string" && SAFE_ERROR_NAME_RE.test(error.name)) {
    return error.name;
  }
  return "UnknownError";
}

/** Logs a sanitized structured error event via `console.error` without leaking secrets, IPs, headers, or raw messages. */
export function logWorkerError(event: string, error?: unknown, meta?: Record<string, string | number | boolean>): void {
  const payload: Record<string, string | number | boolean> = { event };
  if (error !== undefined) {
    payload.error = sanitizeErrorName(error);
  }
  if (meta) {
    for (const [key, value] of Object.entries(meta)) {
      payload[key] = value;
    }
  }
  console.error("[miso]", JSON.stringify(payload));
}

function isAllowedOrigin(originHeader: string | null, requestUrl: string): boolean {
  if (originHeader === null) return true;
  const trimmed = originHeader.trim();
  if (trimmed.length === 0) return false;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(trimmed);
  } catch {
    return false;
  }

  // Require an exact serialized origin (no path, query, fragment, or credentials).
  if (parsedOrigin.origin !== trimmed) return false;

  if (parsedOrigin.origin === new URL(requestUrl).origin) return true;
  if (ALLOWED_ORIGINS.has(parsedOrigin.origin)) return true;
  if (parsedOrigin.protocol === "http:" && (parsedOrigin.hostname === "localhost" || parsedOrigin.hostname === "127.0.0.1")) {
    return true;
  }

  return false;
}

function jsonResponse(body: Record<string, unknown>, status: number, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers(JSON_HEADERS);
  if (extraHeaders) {
    for (const [name, value] of Object.entries(extraHeaders)) {
      headers.set(name, value);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isPlainHost(hostname: string): boolean {
  return PLAIN_HOSTS.has(hostname.toLowerCase());
}

function isStagingHost(hostname: string): boolean {
  return STAGING_HOSTS.has(hostname.toLowerCase());
}

function withAssetHeaders(response: Response, pathname: string, staging: boolean): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(ASSET_SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  headers.set("Cache-Control", pathname.startsWith("/_astro/") ? ASSET_IMMUTABLE_CACHE_CONTROL : ASSET_DEFAULT_CACHE_CONTROL);
  if (staging) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function isJsonContentType(header: string | null): boolean {
  if (!header) return false;
  const mediaType = header.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === "application/json";
}

function isTelemetryContentType(header: string | null): boolean {
  if (!header) return false;
  const mediaType = header.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType !== undefined && TELEMETRY_MEDIA_TYPES.has(mediaType);
}

function parseContentLength(header: string | null): number | null | "invalid" {
  if (header === null) return null;
  const trimmed = header.trim();
  if (!/^\d+$/.test(trimmed)) return "invalid";
  return Number(trimmed);
}

function rateLimitKey(request: Request): string {
  // Use Cloudflare edge IP when present; anonymous constant fallback keeps local dev working without logging any header.
  const ip = request.headers.get("CF-Connecting-IP")?.trim();
  return ip && ip.length > 0 ? ip : "local-dev";
}

async function readBodyWithinLimit(request: Request, maxBytes: number): Promise<BodyReadResult> {
  if (request.body === null) return { ok: true, text: "" };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, reason: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "unreadable" };
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true }).decode(combined) };
  } catch {
    return { ok: false, reason: "invalid_utf8" };
  }
}

function parseQuestionBody(rawBody: string): QuestionParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return { ok: false, error: "Request body must be valid JSON" };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: "Request body must be a JSON object" };
  }

  if (!Object.hasOwn(parsed, "question") || typeof (parsed as Record<string, unknown>).question !== "string") {
    return { ok: false, error: "Field 'question' must be a string" };
  }

  const question = (parsed as { question: string }).question.trim();
  if (question.length === 0) {
    return { ok: false, error: "Question must not be empty" };
  }

  if (question.length > MISO_MAX_QUESTION_LENGTH) {
    return { ok: false, error: `Question must be at most ${MISO_MAX_QUESTION_LENGTH} characters` };
  }

  return { ok: true, question };
}

function scheduleLog(db: D1DatabaseBinding, entry: MisoQuestionLogEntry, ctx?: WorkerExecutionContext): Promise<void> {
  const writePromise = logQuestion(db, entry).catch((error) => {
    logWorkerError("d1_write_error", error);
  });
  if (ctx) {
    ctx.waitUntil(writePromise);
    return Promise.resolve();
  }
  return writePromise;
}

function scheduleTelemetryInsert(db: D1DatabaseBinding, rows: TelemetryEventRow[], ctx?: WorkerExecutionContext): Promise<void> {
  const writePromise = insertTelemetryEvents(db, rows).catch((error) => {
    logWorkerError("telemetry_d1_write_error", error);
  });
  if (ctx) {
    ctx.waitUntil(writePromise);
    return Promise.resolve();
  }
  return writePromise;
}

function toTelemetryRows(batch: TelemetryBatch, receivedAt: string): TelemetryEventRow[] {
  return batch.events.map((ev) => ({
    receivedAt,
    visitId: batch.visitId,
    eventType: ev.type,
    target: ev.target ?? null,
    meta: ev.meta ? JSON.stringify(ev.meta) : null,
    offsetMs: ev.offsetMs ?? null,
  }));
}

async function handleTelemetryRequest(
  request: Request,
  env: WorkerEnv,
  deps: WorkerDeps,
  ctx?: WorkerExecutionContext,
): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "POST" });
  }

  if (!isAllowedOrigin(request.headers.get("Origin"), request.url)) {
    return jsonResponse({ error: "Origin not allowed" }, 403);
  }

  // Silent 204 when disabled so clients never log console errors for the kill switch.
  if (env.ANALYTICS_ENABLED !== "true") {
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  }

  if (!isTelemetryContentType(request.headers.get("Content-Type"))) {
    return jsonResponse({ error: "Content-Type must be application/json or text/plain" }, 415);
  }

  const contentLength = parseContentLength(request.headers.get("Content-Length"));
  if (contentLength === "invalid") {
    return jsonResponse({ error: "Invalid Content-Length header" }, 400);
  }
  if (contentLength !== null && contentLength > TELEMETRY_MAX_BODY_BYTES) {
    return jsonResponse({ error: "Request body too large" }, 413);
  }

  const bodyResult = await readBodyWithinLimit(request, TELEMETRY_MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    if (bodyResult.reason === "too_large") {
      return jsonResponse({ error: "Request body too large" }, 413);
    }
    return jsonResponse({ error: "Request body must be valid UTF-8 JSON" }, 400);
  }

  const parsed = parseTelemetryBatch(bodyResult.text);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, 400);
  }

  if (env.TELEMETRY_RATE_LIMIT) {
    let allowed = false;
    try {
      const outcome = await env.TELEMETRY_RATE_LIMIT.limit({ key: rateLimitKey(request) });
      allowed = outcome.success;
    } catch (error) {
      logWorkerError("telemetry_rate_limit_error", error);
      return jsonResponse({ error: "Telemetry unavailable" }, 503);
    }

    if (!allowed) {
      return jsonResponse({ error: "Too many requests" }, 429, {
        "Retry-After": TELEMETRY_RATE_LIMIT_RETRY_SECONDS,
      });
    }
  }

  const db = env.MISO_DB;
  if (!db) {
    logWorkerError("telemetry_d1_missing");
    return jsonResponse({ error: "Telemetry unavailable" }, 503);
  }

  const receivedAt = (deps.now ?? (() => new Date()))().toISOString();
  await scheduleTelemetryInsert(db, toTelemetryRows(parsed.batch, receivedAt), ctx);

  return jsonResponse({ ok: true }, 202);
}

const SCORES_UNAVAILABLE_ERROR = "Leaderboards are currently unavailable.";

async function handleScoresGet(url: URL, env: WorkerEnv): Promise<Response> {
  if (env.SCORES_ENABLED !== "true") {
    return jsonResponse({ error: SCORES_UNAVAILABLE_ERROR }, 503);
  }

  const game = url.searchParams.get("game");
  if (!isGameId(game)) {
    return jsonResponse({ error: "Invalid game." }, 400);
  }

  const db = env.MISO_DB;
  if (!db) {
    logWorkerError("scores_d1_missing");
    return jsonResponse({ error: SCORES_UNAVAILABLE_ERROR }, 503);
  }

  try {
    const scores = await getTopScores(db, game, LEADERBOARD_LIMIT);
    return jsonResponse({ game, scores }, 200);
  } catch (error) {
    logWorkerError("scores_get_failed", error);
    return jsonResponse({ error: SCORES_UNAVAILABLE_ERROR }, 503);
  }
}

async function handleScoresPost(request: Request, env: WorkerEnv, deps: WorkerDeps): Promise<Response> {
  if (env.SCORES_ENABLED !== "true") {
    return jsonResponse({ error: SCORES_UNAVAILABLE_ERROR }, 503);
  }

  if (!isAllowedOrigin(request.headers.get("Origin"), request.url)) {
    return jsonResponse({ error: "Origin not allowed" }, 403);
  }

  if (!isJsonContentType(request.headers.get("Content-Type"))) {
    return jsonResponse({ error: "Content-Type must be application/json" }, 415);
  }

  const contentLength = parseContentLength(request.headers.get("Content-Length"));
  if (contentLength === "invalid") {
    return jsonResponse({ error: "Invalid Content-Length header" }, 400);
  }
  if (contentLength !== null && contentLength > SCORES_MAX_BODY_BYTES) {
    return jsonResponse({ error: "Request body too large" }, 413);
  }

  const bodyResult = await readBodyWithinLimit(request, SCORES_MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    if (bodyResult.reason === "too_large") {
      return jsonResponse({ error: "Request body too large" }, 413);
    }
    return jsonResponse({ error: "Request body must be valid UTF-8 JSON" }, 400);
  }

  let rawPayload: unknown;
  try {
    rawPayload = JSON.parse(bodyResult.text);
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON" }, 400);
  }

  const parsed = parseScoreSubmission(rawPayload);
  if (!parsed.ok) {
    return jsonResponse({ error: parsed.error }, 400);
  }

  if (env.SCORES_RATE_LIMIT) {
    let allowed = false;
    try {
      const outcome = await env.SCORES_RATE_LIMIT.limit({ key: rateLimitKey(request) });
      allowed = outcome.success;
    } catch (error) {
      logWorkerError("scores_rate_limit_error", error);
      return jsonResponse({ error: SCORES_UNAVAILABLE_ERROR }, 503);
    }

    if (!allowed) {
      return jsonResponse({ error: "Too many requests" }, 429, {
        "Retry-After": SCORES_RATE_LIMIT_RETRY_SECONDS,
      });
    }
  }

  const db = env.MISO_DB;
  if (!db) {
    logWorkerError("scores_d1_missing");
    return jsonResponse({ error: SCORES_UNAVAILABLE_ERROR }, 503);
  }

  const createdAt = (deps.now ?? (() => new Date()))().toISOString();
  try {
    const entry = await insertScore(db, parsed.submission, createdAt);
    const scores = await getTopScores(db, parsed.submission.game, LEADERBOARD_LIMIT);
    return jsonResponse({ game: parsed.submission.game, entry, scores }, 201);
  } catch (error) {
    logWorkerError("scores_post_failed", error);
    return jsonResponse({ error: SCORES_UNAVAILABLE_ERROR }, 503);
  }
}

async function handleScoresRequest(request: Request, url: URL, env: WorkerEnv, deps: WorkerDeps): Promise<Response> {
  if (request.method === "GET") {
    return handleScoresGet(url, env);
  }
  if (request.method === "POST") {
    return handleScoresPost(request, env, deps);
  }
  return jsonResponse({ error: "Method not allowed." }, 405, { Allow: "GET, POST" });
}

async function handleMisoRequest(
  request: Request,
  env: WorkerEnv,
  deps: WorkerDeps,
  ctx?: WorkerExecutionContext,
): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405, { Allow: "POST" });
  }

  if (!isAllowedOrigin(request.headers.get("Origin"), request.url)) {
    return jsonResponse({ error: "Origin not allowed" }, 403);
  }

  if (env.MISO_ENABLED !== "true") {
    return jsonResponse({ reason: "off", error: miso.canned.napping }, 503);
  }

  if (!isJsonContentType(request.headers.get("Content-Type"))) {
    return jsonResponse({ error: "Content-Type must be application/json" }, 415);
  }

  const contentLength = parseContentLength(request.headers.get("Content-Length"));
  if (contentLength === "invalid") {
    return jsonResponse({ error: "Invalid Content-Length header" }, 400);
  }
  if (contentLength !== null && contentLength > MISO_MAX_BODY_BYTES) {
    return jsonResponse({ error: "Request body too large" }, 413);
  }

  const bodyResult = await readBodyWithinLimit(request, MISO_MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    if (bodyResult.reason === "too_large") {
      return jsonResponse({ error: "Request body too large" }, 413);
    }
    return jsonResponse({ error: "Request body must be valid UTF-8 JSON" }, 400);
  }

  const parsedQuestion = parseQuestionBody(bodyResult.text);
  if (!parsedQuestion.ok) {
    return jsonResponse({ error: parsedQuestion.error }, 400);
  }

  const limiter = env.MISO_RATE_LIMIT;
  if (!limiter) {
    logWorkerError("rate_limit_missing");
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  let allowed = false;
  try {
    const outcome = await limiter.limit({ key: rateLimitKey(request) });
    allowed = outcome.success;
  } catch (error) {
    logWorkerError("rate_limit_error", error);
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  if (!allowed) {
    return jsonResponse({ reason: "rate", error: miso.canned.rate }, 429, {
      "Retry-After": MISO_RATE_LIMIT_RETRY_SECONDS,
    });
  }

  const db = env.MISO_DB;
  if (!db) {
    logWorkerError("d1_missing");
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  const dailyCap = parseDailyCap(env.MISO_DAILY_CAP);
  if (dailyCap === null) {
    logWorkerError("daily_cap_invalid");
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  const now = (deps.now ?? (() => new Date()))();
  let countToday = 0;
  try {
    countToday = await countQuestionsToday(db, now);
  } catch (error) {
    logWorkerError("d1_read_error", error);
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  if (countToday >= dailyCap) {
    return jsonResponse({ reason: "cap", error: miso.canned.cap }, 429);
  }

  const askedAt = now.toISOString();
  const fallbackModel = resolveGeminiModel(env);
  const responder = deps.askMiso ?? askGemini;
  try {
    const reply = await responder(parsedQuestion.question, env);
    const action = reply.action && reply.action.type !== "none" ? reply.action : null;
    const payload: Record<string, unknown> = action ? { answer: reply.answer, action } : { answer: reply.answer };

    await scheduleLog(
      db,
      {
        askedAt,
        question: parsedQuestion.question,
        answer: reply.answer,
        action: action ? JSON.stringify(action) : null,
        model: reply.meta?.model ?? fallbackModel,
        inputTokens: reply.meta?.inputTokens ?? null,
        outputTokens: reply.meta?.outputTokens ?? null,
        ok: 1,
      },
      ctx,
    );

    return jsonResponse(payload, 200);
  } catch (error) {
    const upstreamMeta: Record<string, string | number | boolean> = {
      model: fallbackModel,
      hasApiKey: typeof env.GOOGLE_AI_STUDIO_API_KEY === "string" && env.GOOGLE_AI_STUDIO_API_KEY.trim().length > 0,
    };
    if (error instanceof MisoUpstreamError) {
      upstreamMeta.reason = error.reason;
      if (error.details?.httpStatus !== undefined) {
        upstreamMeta.httpStatus = error.details.httpStatus;
      }
      if (error.details?.finishReason !== undefined) {
        upstreamMeta.finishReason = error.details.finishReason;
      }
      if (error.details?.causeName !== undefined) {
        upstreamMeta.causeName = error.details.causeName;
      }
    }
    logWorkerError("upstream_error", error, upstreamMeta);
    await scheduleLog(
      db,
      {
        askedAt,
        question: parsedQuestion.question,
        answer: null,
        action: null,
        model: fallbackModel,
        inputTokens: null,
        outputTokens: null,
        ok: 0,
      },
      ctx,
    );
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }
}

/** Routes `/api/*` requests to Worker handlers, rewrites plain-subdomain root to `/plain/`, and delegates everything else to static assets (`ASSETS`). */
export async function handleRequest(
  request: Request,
  env: WorkerEnv,
  deps: WorkerDeps = {},
  ctx?: WorkerExecutionContext,
): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  if (pathname === MISO_ENDPOINT_PATH) {
    return handleMisoRequest(request, env, deps, ctx);
  }

  if (pathname === TELEMETRY_ENDPOINT_PATH) {
    return handleTelemetryRequest(request, env, deps, ctx);
  }

  if (pathname === SCORES_ENDPOINT_PATH) {
    return handleScoresRequest(request, url, env, deps);
  }

  if (isApiPath(pathname)) {
    return jsonResponse({ error: "Not found" }, 404);
  }

  const staging = isStagingHost(url.hostname);
  if (staging && pathname === "/robots.txt") {
    return new Response("User-agent: *\nDisallow: /\n", {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  let response: Response;
  if (isPlainHost(url.hostname) && (pathname === "/" || pathname === "/index.html")) {
    const rewritten = new URL(url);
    rewritten.pathname = "/plain/";
    response = await env.ASSETS.fetch(new Request(rewritten, request));
  } else {
    response = await env.ASSETS.fetch(request);
  }

  return withAssetHeaders(response, pathname, staging);
}
