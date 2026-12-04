// Gemini structured-output client for `/api/miso`.
// Imports `@google/genai/web` (pure Fetch API, zero Node builtins) so the same module runs in `node --test` and Cloudflare Workers without `nodejs_compat`.

import {
  type BlockedReason,
  type FinishReason,
  type GenerateContentParameters,
  GoogleGenAI,
  type Schema,
  ThinkingLevel,
  Type,
} from "@google/genai/web";
import { MISO_MAX_QUESTION_LENGTH } from "../src/data/secrets.ts";
import { buildMisoSystemInstruction, sanitizeMisoAction } from "../src/lib/miso-knowledge.ts";
import type { MisoHandlerReply, WorkerEnv } from "./types.ts";

export const MISO_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const MISO_GEMINI_TEMPERATURE = 0.3;
export const MISO_GEMINI_MAX_OUTPUT_TOKENS = 300;
export const MISO_GEMINI_TIMEOUT_MS = 9_000;
export const MISO_MAX_ANSWER_CHARS = 600;

// Built once per module load so the static prompt prefix stays byte-stable for Gemini implicit caching.
const MISO_SYSTEM_INSTRUCTION = buildMisoSystemInstruction();

export const MISO_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description: "Miso's brief plain-text answer in character (2 to 4 short sentences, at most 60 words, no markdown).",
    },
    action: {
      type: Type.OBJECT,
      description:
        "Optional navigation hint for the Show me button. Use type 'none' unless a stop or page directly helps answer.",
      properties: {
        type: {
          type: Type.STRING,
          enum: ["none", "go_to_stop", "open_page"],
          description: "Action type: 'none', 'go_to_stop', or 'open_page'.",
        },
        target: {
          type: Type.STRING,
          nullable: true,
          description:
            "Exact allowlisted stop id or internal site path when type is 'go_to_stop' or 'open_page'; omit or null when 'none'.",
        },
      },
      required: ["type"],
      propertyOrdering: ["type", "target"],
    },
  },
  required: ["answer", "action"],
  propertyOrdering: ["answer", "action"],
};

const BLOCKED_FINISH_REASONS = new Set<string>(["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII"]);
const SAFE_ERROR_NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const SAFE_REASON_TOKEN_RE = /^[A-Z0-9_]{1,40}$/;

export type MisoUpstreamReason =
  | "missing_api_key"
  | "invalid_question"
  | "client_init_error"
  | "timeout"
  | "api_error"
  | "empty_response"
  | "blocked"
  | "invalid_json";

export interface MisoUpstreamDetails {
  /** HTTP status code returned by the Gemini API when available (e.g. 429, 500, 503). */
  httpStatus?: number;
  /** Sanitized blockReason or finishReason token (e.g. "SAFETY", "MAX_TOKENS"). */
  finishReason?: string;
  /** Sanitized underlying error name (e.g. "ApiError", "TypeError") when available. */
  causeName?: string;
}

export interface GeminiUsageMetadataLike {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
}

export interface GeminiResponseLike {
  text?: string;
  promptFeedback?: { blockReason?: BlockedReason | string };
  candidates?: Array<{ finishReason?: FinishReason | string }>;
  usageMetadata?: GeminiUsageMetadataLike;
}

export interface GeminiClient {
  models: {
    generateContent(params: GenerateContentParameters): Promise<GeminiResponseLike>;
  };
}

export type GeminiClientFactory = (apiKey: string) => GeminiClient;

export interface AskGeminiOptions {
  clientFactory?: GeminiClientFactory;
  timeoutMs?: number;
}

/** Opaque upstream error thrown when Gemini is unconfigured, times out, blocks, or returns invalid output. */
export class MisoUpstreamError extends Error {
  readonly reason: MisoUpstreamReason;
  readonly details?: MisoUpstreamDetails;

  constructor(reason: MisoUpstreamReason = "api_error", details?: MisoUpstreamDetails, message = "Miso upstream unavailable") {
    super(message);
    this.name = "MisoUpstreamError";
    this.reason = reason;
    if (details && Object.keys(details).length > 0) {
      this.details = details;
    }
  }
}

function sanitizeFinishReason(token: unknown): MisoUpstreamDetails | undefined {
  if (typeof token === "string" && SAFE_REASON_TOKEN_RE.test(token)) {
    return { finishReason: token };
  }
  return undefined;
}

function extractSdkErrorDetails(error: unknown): MisoUpstreamDetails | undefined {
  const details: MisoUpstreamDetails = {};
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status: unknown }).status;
    if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599) {
      details.httpStatus = status;
    }
  }
  if (error instanceof Error && typeof error.name === "string" && SAFE_ERROR_NAME_RE.test(error.name)) {
    details.causeName = error.name;
  }
  return Object.keys(details).length > 0 ? details : undefined;
}

function diagnoseInvalidGeminiResponse(response: GeminiResponseLike | null | undefined): {
  reason: "empty_response" | "blocked" | "invalid_json";
  details?: MisoUpstreamDetails;
} {
  if (!response) return { reason: "empty_response" };

  const blockReason = response.promptFeedback?.blockReason;
  if (blockReason && blockReason !== "BLOCKED_REASON_UNSPECIFIED") {
    return { reason: "blocked", details: sanitizeFinishReason(blockReason) };
  }

  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason && BLOCKED_FINISH_REASONS.has(finishReason)) {
    return { reason: "blocked", details: sanitizeFinishReason(finishReason) };
  }

  if (typeof response.text !== "string" || response.text.trim().length === 0) {
    return { reason: "empty_response", details: sanitizeFinishReason(finishReason) };
  }

  return { reason: "invalid_json", details: sanitizeFinishReason(finishReason) };
}

function createDefaultGeminiClient(apiKey: string): GeminiClient {
  return new GoogleGenAI({ apiKey });
}

/** Resolves the configured Gemini model ID from `MISO_MODEL`, falling back to `MISO_GEMINI_MODEL`. */
export function resolveGeminiModel(env: Pick<WorkerEnv, "MISO_MODEL">): string {
  const trimmed = typeof env.MISO_MODEL === "string" ? env.MISO_MODEL.trim() : "";
  return trimmed || MISO_GEMINI_MODEL;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

/** Defensively strips stray markdown formatting so Miso's speech bubble always renders clean plain text. */
export function stripMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/(^|[^\w*])\*([^*]+)\*(?=[^\w*]|$)/g, "$1$2")
    .replace(/(^|[^\w_])_([^_]+)_(?=[^\w_]|$)/g, "$1$2")
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, "")
    .replace(/^[ \t]*[-*•][ \t]+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function clampAnswer(text: string, maxChars: number = MISO_MAX_ANSWER_CHARS): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const head = lastSpace > Math.floor(maxChars * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${head.trimEnd()}…`;
}

function toFiniteTokenCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function extractUsageTokens(usage: GeminiUsageMetadataLike | undefined): {
  inputTokens: number | null;
  outputTokens: number | null;
} {
  const inputTokens = toFiniteTokenCount(usage?.promptTokenCount);
  const candidates = toFiniteTokenCount(usage?.candidatesTokenCount);
  const thoughts = toFiniteTokenCount(usage?.thoughtsTokenCount);
  const outputTokens = candidates !== null || thoughts !== null ? (candidates ?? 0) + (thoughts ?? 0) : null;
  return { inputTokens, outputTokens };
}

/** Parses raw model JSON text into a sanitized `MisoHandlerReply`, returning `null` if invalid or empty. */
export function parseGeminiReply(rawText: string): MisoHandlerReply | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonCodeFence(rawText));
  } catch {
    return null;
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (typeof record.answer !== "string") return null;

  const trimmedAnswer = stripMarkdown(record.answer);
  if (trimmedAnswer.length === 0) return null;

  const answer = clampAnswer(trimmedAnswer);
  const sanitizedAction = sanitizeMisoAction(record.action);
  return sanitizedAction.type === "none" ? { answer } : { answer, action: sanitizedAction };
}

/** Validates a Gemini SDK response, rejecting blocked or empty outputs, sanitizing actions, and attaching usage metadata. */
export function mapGeminiResponse(
  response: GeminiResponseLike | null | undefined,
  model: string = MISO_GEMINI_MODEL,
): MisoHandlerReply | null {
  if (!response) return null;

  const blockReason = response.promptFeedback?.blockReason;
  if (blockReason && blockReason !== "BLOCKED_REASON_UNSPECIFIED") {
    return null;
  }

  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason && BLOCKED_FINISH_REASONS.has(finishReason)) {
    return null;
  }

  if (typeof response.text !== "string") return null;
  const reply = parseGeminiReply(response.text);
  if (!reply) return null;

  const { inputTokens, outputTokens } = extractUsageTokens(response.usageMetadata);
  return {
    ...reply,
    meta: {
      model,
      inputTokens,
      outputTokens,
    },
  };
}

/** Calls Gemini (`MISO_MODEL` or `gemini-3.5-flash-lite`) with structured JSON output and returns a validated Miso reply. */
export async function askGemini(
  question: string,
  env: Pick<WorkerEnv, "GOOGLE_AI_STUDIO_API_KEY" | "MISO_MODEL">,
  options: AskGeminiOptions = {},
): Promise<MisoHandlerReply> {
  const apiKey = typeof env.GOOGLE_AI_STUDIO_API_KEY === "string" ? env.GOOGLE_AI_STUDIO_API_KEY.trim() : "";
  if (!apiKey) {
    throw new MisoUpstreamError("missing_api_key");
  }

  const trimmedQuestion = question.trim();
  if (trimmedQuestion.length === 0 || trimmedQuestion.length > MISO_MAX_QUESTION_LENGTH) {
    throw new MisoUpstreamError("invalid_question");
  }

  const model = resolveGeminiModel(env);
  const timeoutMs = Math.max(0, options.timeoutMs ?? MISO_GEMINI_TIMEOUT_MS);
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  let onAbort: (() => void) | undefined;
  const abortPromise = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(new MisoUpstreamError("timeout"));
    if (controller.signal.aborted) {
      onAbort();
      return;
    }
    controller.signal.addEventListener("abort", onAbort, { once: true });
  });
  abortPromise.catch(() => {});

  let generatePromise: Promise<GeminiResponseLike>;
  try {
    const client = (options.clientFactory ?? createDefaultGeminiClient)(apiKey);
    const params: GenerateContentParameters = {
      model,
      contents: trimmedQuestion,
      config: {
        systemInstruction: MISO_SYSTEM_INSTRUCTION,
        temperature: MISO_GEMINI_TEMPERATURE,
        maxOutputTokens: MISO_GEMINI_MAX_OUTPUT_TOKENS,
        responseMimeType: "application/json",
        responseSchema: MISO_RESPONSE_SCHEMA,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.MINIMAL,
        },
        abortSignal: controller.signal,
      },
    };
    generatePromise = client.models.generateContent(params);
    generatePromise.catch(() => {});
  } catch (error) {
    clearTimeout(timer);
    if (onAbort) controller.signal.removeEventListener("abort", onAbort);
    throw new MisoUpstreamError("client_init_error", extractSdkErrorDetails(error));
  }

  let response: GeminiResponseLike;
  try {
    response = await Promise.race([generatePromise, abortPromise]);
  } catch (error) {
    if (error instanceof MisoUpstreamError) throw error;
    if (controller.signal.aborted) throw new MisoUpstreamError("timeout");
    throw new MisoUpstreamError("api_error", extractSdkErrorDetails(error));
  } finally {
    clearTimeout(timer);
    if (onAbort) controller.signal.removeEventListener("abort", onAbort);
  }

  const reply = mapGeminiResponse(response, model);
  if (!reply) {
    const diagnosis = diagnoseInvalidGeminiResponse(response);
    throw new MisoUpstreamError(diagnosis.reason, diagnosis.details);
  }
  return reply;
}
