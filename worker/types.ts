// Pure Cloudflare Worker binding and handler interfaces so worker code typechecks and tests cleanly without external runtime types.

import type { MisoNavAction } from "../src/lib/miso-knowledge.ts";

/** Cloudflare Workers static assets binding (`ASSETS`). */
export interface AssetsBinding {
  fetch(input: Request | URL | string, init?: RequestInit): Promise<Response>;
}

/** Options accepted by Cloudflare Workers Rate Limiting binding (`limit`). */
export interface RateLimitOptions {
  key: string;
  delta?: number;
}

/** Outcome returned by Cloudflare Workers Rate Limiting binding (`limit`). */
export interface RateLimitOutcome {
  success: boolean;
}

/** Cloudflare Workers Rate Limiting binding (`ratelimits`). */
export interface RateLimitBinding {
  limit(options: RateLimitOptions): Promise<RateLimitOutcome>;
}

/** Minimal execution context subset passed to Cloudflare Workers module fetch and scheduled handlers. */
export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

/** Minimal Cloudflare D1 prepared statement subset used by Miso cap, logging, and scores queries. */
export interface D1PreparedStatementBinding {
  bind(...values: unknown[]): D1PreparedStatementBinding;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all?<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
}

/** Minimal Cloudflare D1 database binding (`MISO_DB`). */
export interface D1DatabaseBinding {
  prepare(query: string): D1PreparedStatementBinding;
  batch?(statements: D1PreparedStatementBinding[]): Promise<unknown>;
}

/** Minimal controller passed to Cloudflare Workers module `scheduled` handlers. */
export interface WorkerScheduledController {
  scheduledTime: number;
  cron: string;
  noRetry?: () => void;
}

/** Worker environment bindings and variables configured in `wrangler.jsonc`. */
export interface WorkerEnv {
  ASSETS: AssetsBinding;
  MISO_RATE_LIMIT: RateLimitBinding;
  MISO_DB?: D1DatabaseBinding;
  MISO_ENABLED?: string;
  MISO_MODEL?: string;
  MISO_DAILY_CAP?: string;
  GOOGLE_AI_STUDIO_API_KEY?: string;
  TELEMETRY_RATE_LIMIT?: RateLimitBinding;
  ANALYTICS_ENABLED?: string;
  SCORES_RATE_LIMIT?: RateLimitBinding;
  SCORES_ENABLED?: string;
}

/** Optional navigation hint attached to a Miso answer. */
export type MisoHandlerAction = MisoNavAction | { type: "none" };

/** Internal model and token metadata used for D1 logging (never exposed in HTTP responses). */
export interface MisoReplyMeta {
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

/** Successful reply shape returned by a Miso responder. */
export interface MisoHandlerReply {
  answer: string;
  action?: MisoHandlerAction;
  meta?: MisoReplyMeta;
}

/** Injectable dependencies so `/api/miso` handler runs offline in `node --test`. */
export interface WorkerDeps {
  askMiso?: (question: string, env: WorkerEnv) => Promise<MisoHandlerReply>;
  now?: () => Date;
}
