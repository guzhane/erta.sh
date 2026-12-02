// Cloudflare Worker entry point routing `/api/*` ahead of static assets and running daily log cleanup.

import { pruneOldQuestions } from "./db.ts";
import { handleRequest, logWorkerError } from "./handler.ts";
import type { WorkerEnv, WorkerExecutionContext, WorkerScheduledController } from "./types.ts";

export default {
  async fetch(request: Request, env: WorkerEnv, ctx?: WorkerExecutionContext): Promise<Response> {
    return handleRequest(request, env, {}, ctx);
  },
  async scheduled(_controller: WorkerScheduledController, env: WorkerEnv, ctx?: WorkerExecutionContext): Promise<void> {
    if (!env.MISO_DB) return;
    const prunePromise = pruneOldQuestions(env.MISO_DB, new Date()).catch((error) => {
      logWorkerError("d1_prune_error", error);
    });
    if (ctx) {
      ctx.waitUntil(prunePromise);
      return;
    }
    await prunePromise;
  },
};
