// Cloudflare Worker entry point routing `/api/*` ahead of static assets.

import { handleRequest } from "./handler.ts";
import type { WorkerEnv, WorkerExecutionContext } from "./types.ts";

export default {
  async fetch(request: Request, env: WorkerEnv, _ctx?: WorkerExecutionContext): Promise<Response> {
    return handleRequest(request, env);
  },
};
