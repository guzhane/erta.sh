// Pure Cloudflare Worker binding and handler interfaces so worker code typechecks and tests cleanly without external runtime types.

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

/** Minimal execution context subset passed to Cloudflare Workers module fetch handlers. */
export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

/** Worker environment bindings and variables configured in `wrangler.jsonc`. */
export interface WorkerEnv {
  ASSETS: AssetsBinding;
  MISO_RATE_LIMIT: RateLimitBinding;
  MISO_ENABLED?: string;
}

/** Optional navigation hint attached to a Miso answer. */
export interface MisoHandlerAction {
  type: "go_to_stop" | "open_page";
  target: string;
}

/** Successful reply shape returned by an injected Miso responder (wired to Gemini in Task 9). */
export interface MisoHandlerReply {
  answer: string;
  action?: MisoHandlerAction;
}

/** Injectable dependencies so `/api/miso` handler runs offline in `node --test`. */
export interface WorkerDeps {
  askMiso?: (question: string, env: WorkerEnv) => Promise<MisoHandlerReply>;
}
