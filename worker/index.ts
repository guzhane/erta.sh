// Cloudflare Worker entry point routing `/api/*` ahead of static assets and running daily log cleanup.

import { pruneOldQuestions } from "./db.ts";
import { handleRequest, logWorkerError } from "./handler.ts";
import { pruneOldEvents } from "./telemetry-db.ts";
import type { WorkerEnv, WorkerExecutionContext, WorkerScheduledController } from "./types.ts";

export default {
  async fetch(request: Request, env: WorkerEnv, ctx?: WorkerExecutionContext): Promise<Response> {
    return handleRequest(request, env, {}, ctx);
  },
  async scheduled(_controller: WorkerScheduledController, env: WorkerEnv, ctx?: WorkerExecutionContext): Promise<void> {
    if (!env.MISO_DB) return;
    const db = env.MISO_DB;
    const now = new Date();
    // Each prune catches its own error so a failure in one table never blocks the other.
    const prunePromise = Promise.all([
      pruneOldQuestions(db, now).catch((error) => {
        logWorkerError("d1_prune_error", error);
      }),
      pruneOldEvents(db, now).catch((error) => {
        logWorkerError("telemetry_d1_prune_error", error);
      }),
    ]).then(() => undefined);
    if (ctx) {
      ctx.waitUntil(prunePromise);
      return;
    }
    await prunePromise;
  },
};
