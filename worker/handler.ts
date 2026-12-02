// Pure Cloudflare Worker request router and `/api/miso` boundary checks.
// Injectable dependencies (`env`, `deps`) keep every branch testable offline in `node --test`.

import { MISO_MAX_QUESTION_LENGTH, miso } from "../src/data/secrets.ts";
import { countQuestionsToday, logQuestion, type MisoQuestionLogEntry, parseDailyCap } from "./db.ts";
import { askGemini, resolveGeminiModel } from "./gemini.ts";
import type { D1DatabaseBinding, WorkerDeps, WorkerEnv, WorkerExecutionContext } from "./types.ts";

export const MISO_ENDPOINT_PATH = "/api/miso";
export const MISO_MAX_BODY_BYTES = 2048;
export const MISO_RATE_LIMIT_RETRY_SECONDS = "60";
export const PLAIN_HOSTS = new Set(["plain.erta.sh", "plain.staging.erta.sh"]);

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

type BodyReadResult = { ok: true; text: string } | { ok: false; reason: "too_large" | "invalid_utf8" | "unreadable" };
type QuestionParseResult = { ok: true; question: string } | { ok: false; error: string };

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

function isJsonContentType(header: string | null): boolean {
  if (!header) return false;
  const mediaType = header.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === "application/json";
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
  const writePromise = logQuestion(db, entry).catch(() => {});
  if (ctx) {
    ctx.waitUntil(writePromise);
    return Promise.resolve();
  }
  return writePromise;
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
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  let allowed = false;
  try {
    const outcome = await limiter.limit({ key: rateLimitKey(request) });
    allowed = outcome.success;
  } catch {
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  if (!allowed) {
    return jsonResponse({ reason: "rate", error: miso.canned.rate }, 429, {
      "Retry-After": MISO_RATE_LIMIT_RETRY_SECONDS,
    });
  }

  const db = env.MISO_DB;
  if (!db) {
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  const dailyCap = parseDailyCap(env.MISO_DAILY_CAP);
  if (dailyCap === null) {
    return jsonResponse({ reason: "upstream", error: miso.canned.napping }, 503);
  }

  const now = (deps.now ?? (() => new Date()))();
  let countToday = 0;
  try {
    countToday = await countQuestionsToday(db, now);
  } catch {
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
  } catch {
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

  if (isApiPath(pathname)) {
    return jsonResponse({ error: "Not found" }, 404);
  }

  if (isPlainHost(url.hostname) && (pathname === "/" || pathname === "/index.html")) {
    const rewritten = new URL(url);
    rewritten.pathname = "/plain/";
    return env.ASSETS.fetch(new Request(rewritten, request));
  }

  return env.ASSETS.fetch(request);
}
