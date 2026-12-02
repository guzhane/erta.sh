// Client helper for asking Miso: input normalization, action validation, response mapping, timeout, and dev mock.
// Pure + async (no DOM references) so it runs directly under node --test.

import { MISO_MAX_QUESTION_LENGTH, miso } from "../data/secrets.ts";
import { MISO_ALLOWLIST, type MisoAllowlist } from "../lib/miso-allowlist.ts";
import { TREAT_COUNT } from "./treats.ts";

export const MISO_TIMEOUT_MS = 15_000;
export const MAX_QUESTION_LENGTH = MISO_MAX_QUESTION_LENGTH;

export type MisoAction = { type: "go_to_stop" | "open_page"; target: string };
export type { MisoAllowlist };
export type MisoFailureReason = "rate" | "cap" | "off" | "upstream" | "bad_input" | "network" | "timeout";

export type MisoResult =
  | { ok: true; answer: string; action?: MisoAction }
  | { ok: false; reason: MisoFailureReason; message: string };

export type AskMisoOptions = {
  mock?: boolean;
  mockDelayMs?: number;
  mockAction?: MisoAction;
  signal?: AbortSignal;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  allowlist?: MisoAllowlist;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function createAbortError(): Error {
  return new DOMException("The operation was aborted.", "AbortError");
}

function fail(reason: MisoFailureReason, message: string = miso.canned.napping): MisoResult {
  return { ok: false, reason, message };
}

/** Trims a visitor question and rejects blank or overlong input. */
export function normalizeQuestion(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_QUESTION_LENGTH) return null;
  return trimmed;
}

/** Validates an optional Miso action object and drops targets outside `allowlist` when provided. */
export function validateAction(raw: unknown, allowlist?: MisoAllowlist): MisoAction | undefined {
  if (!isRecord(raw)) return undefined;
  const { type, target } = raw;
  if (type !== "go_to_stop" && type !== "open_page") return undefined;
  if (typeof target !== "string" || target.trim().length === 0) return undefined;
  if (allowlist) {
    const allowed = type === "go_to_stop" ? allowlist.stops : allowlist.pages;
    if (!allowed.has(target)) return undefined;
  }
  return { type, target };
}

/** Maps an HTTP status and parsed JSON body from `/api/miso` to a safe result or canned error line. */
export function mapMisoResponse(status: number, body: unknown, allowlist: MisoAllowlist = MISO_ALLOWLIST): MisoResult {
  const record = isRecord(body) ? body : null;

  if (status === 200) {
    const rawAnswer = record && typeof record.answer === "string" ? record.answer.trim() : "";
    if (!rawAnswer) return fail("upstream");
    const action = validateAction(record?.action, allowlist);
    return action ? { ok: true, answer: rawAnswer, action } : { ok: true, answer: rawAnswer };
  }

  if (status === 429) {
    return record?.reason === "cap" ? fail("cap", miso.canned.cap) : fail("rate", miso.canned.rate);
  }

  if (status === 503) {
    return record?.reason === "off" ? fail("off") : fail("upstream");
  }

  if (status === 400) {
    return fail("bad_input");
  }

  return fail("upstream");
}

/** Dev-only `?miso=mock` flag so screenshots and local testing work without calling the API. */
export function isMockEnabled(search: string, isDev: boolean): boolean {
  return isDev && new URLSearchParams(search).get("miso") === "mock";
}

/** Dev-only `?treats=<n>` seed when `?miso=mock` is active, clamped to `0..TREAT_COUNT`. */
export function mockTreatsFromSearch(search: string, isDev: boolean): number | null {
  if (!isMockEnabled(search, isDev)) return null;
  const raw = new URLSearchParams(search).get("treats");
  if (raw === null || raw.trim() === "") return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  const clamped = Math.min(TREAT_COUNT, Math.max(0, Math.round(parsed)));
  return clamped === 0 ? 0 : clamped;
}

/** Dev-only `?action=<type>:<target>` seed when `?miso=mock` is active, validated against `MISO_ALLOWLIST`. */
export function mockActionFromSearch(search: string, isDev: boolean): MisoAction | undefined {
  if (!isMockEnabled(search, isDev)) return undefined;
  const raw = new URLSearchParams(search).get("action");
  if (!raw) return undefined;
  const sep = raw.indexOf(":");
  if (sep <= 0) return undefined;
  const type = raw.slice(0, sep);
  const target = raw.slice(sep + 1);
  return validateAction({ type, target }, MISO_ALLOWLIST);
}

function waitWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(createAbortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(
      () => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      },
      Math.max(0, ms),
    );
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Sends a question to `/api/miso` (or returns the canned mock answer in dev mock mode).
 * Rejects with `AbortError` when aborted via `options.signal`; maps internal timeouts and network failures to results.
 */
export async function askMiso(question: string, options: AskMisoOptions = {}): Promise<MisoResult> {
  const { signal } = options;
  if (signal?.aborted) throw createAbortError();

  const normalized = normalizeQuestion(question);
  if (!normalized) return fail("bad_input");

  const allowlist = options.allowlist ?? MISO_ALLOWLIST;
  if (options.mock) {
    await waitWithSignal(options.mockDelayMs ?? 300, signal);
    const body = options.mockAction ? { answer: miso.mockAnswer, action: options.mockAction } : { answer: miso.mockAnswer };
    return mapMisoResponse(200, body, allowlist);
  }

  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = Math.max(0, options.timeoutMs ?? MISO_TIMEOUT_MS);
  const requestController = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => requestController.abort(createAbortError());
  signal?.addEventListener("abort", onExternalAbort, { once: true });

  const timer = setTimeout(() => {
    timedOut = true;
    requestController.abort();
  }, timeoutMs);

  let onRequestAbort: (() => void) | undefined;
  const abortRace = new Promise<{ kind: "user" | "timeout" }>((resolve) => {
    onRequestAbort = () => resolve({ kind: signal?.aborted ? "user" : "timeout" });
    requestController.signal.addEventListener("abort", onRequestAbort, { once: true });
  });

  const fetchWork = (async (): Promise<MisoResult> => {
    const response = await fetchFn("/api/miso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: normalized }),
      signal: requestController.signal,
    });
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      if (requestController.signal.aborted) throw createAbortError();
      body = null;
    }
    return mapMisoResponse(response.status, body, allowlist);
  })();
  // Prevent unhandled rejection warnings if timeout/abort wins the race before `fetchWork` settles.
  fetchWork.catch(() => {});

  try {
    const outcome = await Promise.race([fetchWork.then((result) => ({ kind: "done" as const, result })), abortRace]);
    if (outcome.kind === "done") return outcome.result;
    if (outcome.kind === "user") throw createAbortError();
    return fail("timeout");
  } catch (error) {
    if (signal?.aborted) throw createAbortError();
    if (timedOut) return fail("timeout");
    if (error instanceof Error && error.name === "AbortError" && signal?.aborted) throw error;
    return fail("network");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
    if (onRequestAbort) requestController.signal.removeEventListener("abort", onRequestAbort);
  }
}
