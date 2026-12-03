import assert from "node:assert/strict";
import { test } from "node:test";
import { MISO_MAX_QUESTION_LENGTH, miso } from "../src/data/secrets.ts";
import { mapMisoResponse } from "../src/game/miso-client.ts";
import { handleRequest, MISO_MAX_BODY_BYTES } from "./handler.ts";
import worker from "./index.ts";
import type {
  AssetsBinding,
  D1DatabaseBinding,
  D1PreparedStatementBinding,
  RateLimitBinding,
  RateLimitOptions,
  WorkerEnv,
  WorkerExecutionContext,
} from "./types.ts";

interface LoggedQuestionRow {
  asked_at: string;
  question: string;
  answer: string | null;
  action: string | null;
  model: string;
  input_tokens: number | null;
  output_tokens: number | null;
  ok: number;
}

interface RecordedDbQuery {
  sql: string;
  bindings: unknown[];
}

function createTestEnv(
  overrides: {
    enabled?: string;
    dailyCap?: string;
    model?: string;
    googleAiStudioApiKey?: string;
    rateLimit?: (options: RateLimitOptions) => Promise<{ success: boolean }>;
    assetsFetch?: AssetsBinding["fetch"];
    omitRateLimit?: boolean;
    omitDb?: boolean;
    initialRows?: LoggedQuestionRow[];
    countOverride?: () => Promise<number>;
    insertError?: Error;
    pruneError?: Error;
  } = {},
): {
  env: WorkerEnv;
  rateLimitCalls: RateLimitOptions[];
  assetsCalls: Request[];
  dbRows: LoggedQuestionRow[];
  dbQueries: RecordedDbQuery[];
} {
  const rateLimitCalls: RateLimitOptions[] = [];
  const assetsCalls: Request[] = [];
  const dbRows: LoggedQuestionRow[] = [...(overrides.initialRows ?? [])];
  const dbQueries: RecordedDbQuery[] = [];

  const limiter: RateLimitBinding = {
    async limit(options) {
      rateLimitCalls.push(options);
      if (overrides.rateLimit) return overrides.rateLimit(options);
      return { success: true };
    },
  };

  const assets: AssetsBinding = {
    async fetch(input, init) {
      const req = input instanceof Request ? input : new Request(input, init);
      assetsCalls.push(req);
      if (overrides.assetsFetch) return overrides.assetsFetch(req);
      return new Response("asset-ok", { status: 200, headers: { "X-From-Assets": "1" } });
    },
  };

  const db: D1DatabaseBinding = {
    prepare(sql: string): D1PreparedStatementBinding {
      const recorded: RecordedDbQuery = { sql, bindings: [] };
      const stmt: D1PreparedStatementBinding = {
        bind(...values: unknown[]) {
          recorded.bindings = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>() {
          dbQueries.push(recorded);
          if (sql.startsWith("SELECT COUNT(*)")) {
            if (overrides.countOverride) {
              return { count: await overrides.countOverride() } as T;
            }
            const dayStart = String(recorded.bindings[0]);
            const onlyOk = sql.includes("ok = 1");
            const count = dbRows.filter((row) => row.asked_at >= dayStart && (!onlyOk || row.ok === 1)).length;
            return { count } as T;
          }
          return null;
        },
        async run() {
          dbQueries.push(recorded);
          if (sql.startsWith("INSERT INTO questions")) {
            if (overrides.insertError) throw overrides.insertError;
            const [asked_at, question, answer, action, model, input_tokens, output_tokens, ok] = recorded.bindings;
            dbRows.push({
              asked_at: asked_at as string,
              question: question as string,
              answer: answer as string | null,
              action: action as string | null,
              model: model as string,
              input_tokens: input_tokens as number | null,
              output_tokens: output_tokens as number | null,
              ok: ok as number,
            });
          } else if (sql.startsWith("DELETE FROM questions")) {
            if (overrides.pruneError) throw overrides.pruneError;
            const cutoff = String(recorded.bindings[0]);
            for (let i = dbRows.length - 1; i >= 0; i -= 1) {
              if (dbRows[i].asked_at < cutoff) {
                dbRows.splice(i, 1);
              }
            }
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };

  const env: WorkerEnv = {
    ASSETS: assets,
    MISO_RATE_LIMIT: overrides.omitRateLimit ? (undefined as unknown as RateLimitBinding) : limiter,
    ...(overrides.omitDb ? {} : { MISO_DB: db }),
    MISO_ENABLED: overrides.enabled ?? "true",
    ...(overrides.dailyCap !== undefined ? { MISO_DAILY_CAP: overrides.dailyCap } : {}),
    ...(overrides.model !== undefined ? { MISO_MODEL: overrides.model } : {}),
    ...(overrides.googleAiStudioApiKey !== undefined ? { GOOGLE_AI_STUDIO_API_KEY: overrides.googleAiStudioApiKey } : {}),
  };

  return { env, rateLimitCalls, assetsCalls, dbRows, dbQueries };
}

function createMockCtx(): { ctx: WorkerExecutionContext; waitUntilPromises: Promise<unknown>[] } {
  const waitUntilPromises: Promise<unknown>[] = [];
  const ctx: WorkerExecutionContext = {
    waitUntil(promise) {
      waitUntilPromises.push(promise);
    },
    passThroughOnException() {},
  };
  return { ctx, waitUntilPromises };
}

function makeMisoRequest(
  body: string | Uint8Array | null,
  options: {
    method?: string;
    headers?: Record<string, string>;
    url?: string;
  } = {},
): Request {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.headers === undefined) {
    headers.set("Content-Type", "application/json");
  }
  const init: RequestInit = {
    method: options.method ?? "POST",
    headers,
  };
  if (body !== null && init.method !== "GET" && init.method !== "HEAD") {
    init.body = body instanceof Uint8Array ? new Blob([Uint8Array.from(body)]) : body;
  }
  return new Request(options.url ?? "https://erta.sh/api/miso", init);
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  assert.equal(response.headers.get("Content-Type"), "application/json; charset=utf-8");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex");
  return (await response.json()) as Record<string, unknown>;
}

test("non-POST requests to /api/miso return 405 with Allow: POST regardless of kill switch", async () => {
  for (const enabled of ["false", "true"]) {
    for (const method of ["GET", "PUT", "DELETE", "PATCH"]) {
      const { env, rateLimitCalls, assetsCalls } = createTestEnv({ enabled });
      const res = await handleRequest(new Request("https://erta.sh/api/miso", { method }), env);
      assert.equal(res.status, 405);
      assert.equal(res.headers.get("Allow"), "POST");
      const body = await readJson(res);
      assert.equal(typeof body.error, "string");
      assert.equal(rateLimitCalls.length, 0);
      assert.equal(assetsCalls.length, 0);
    }
  }
});

test("unknown /api/* paths return 404 JSON with no-store", async () => {
  for (const path of ["/api/foo", "/api/", "/api"]) {
    const { env, rateLimitCalls, assetsCalls } = createTestEnv();
    const res = await handleRequest(new Request(`https://erta.sh${path}`), env);
    assert.equal(res.status, 404);
    assert.deepEqual(await readJson(res), { error: "Not found" });
    assert.equal(rateLimitCalls.length, 0);
    assert.equal(assetsCalls.length, 0);
  }
});

test("MISO_ENABLED kill switch returns 503 without calling rate limit or assets", async () => {
  for (const enabled of ["false", "", "0", undefined]) {
    const { env, rateLimitCalls, assetsCalls } = createTestEnv({ enabled });
    if (enabled === undefined) delete env.MISO_ENABLED;
    const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Who is Oguzhan?" })), env);
    assert.equal(res.status, 503);
    const body = await readJson(res);
    assert.deepEqual(body, { reason: "off", error: miso.canned.napping });
    assert.deepEqual(mapMisoResponse(res.status, body), {
      ok: false,
      reason: "off",
      message: miso.canned.napping,
    });
    assert.equal(rateLimitCalls.length, 0);
    assert.equal(assetsCalls.length, 0);
  }
});

test("missing or non-JSON Content-Type returns 415", async () => {
  const invalidHeaders: Array<Record<string, string>> = [
    {},
    { "Content-Type": "text/plain" },
    { "Content-Type": "application/problem+json" },
  ];
  for (const headers of invalidHeaders) {
    const { env, rateLimitCalls } = createTestEnv();
    const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" }), { headers }), env);
    assert.equal(res.status, 415);
    const body = await readJson(res);
    assert.equal(typeof body.error, "string");
    assert.equal(rateLimitCalls.length, 0);
  }

  // Case-insensitive application/json with charset parameter passes Content-Type check.
  const { env } = createTestEnv();
  const okHeaderRes = await handleRequest(
    makeMisoRequest(JSON.stringify({ question: "Hi?" }), {
      headers: { "Content-Type": "Application/JSON; charset=utf-8" },
    }),
    env,
  );
  assert.equal(okHeaderRes.status, 503);
  assert.equal((await readJson(okHeaderRes)).reason, "upstream");
});

test("oversized Content-Length and oversized raw UTF-8 body return 413 without rate limiting", async () => {
  // Fast Content-Length check rejects before reading body.
  {
    const { env, rateLimitCalls } = createTestEnv();
    const res = await handleRequest(
      makeMisoRequest(JSON.stringify({ question: "short" }), {
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(MISO_MAX_BODY_BYTES + 1),
        },
      }),
      env,
    );
    assert.equal(res.status, 413);
    const body = await readJson(res);
    assert.equal(typeof body.error, "string");
    assert.equal(rateLimitCalls.length, 0);
  }

  // Invalid Content-Length header returns 400.
  for (const badLength of ["", "-5", "12.5", "abc"]) {
    const { env } = createTestEnv();
    const res = await handleRequest(
      makeMisoRequest(JSON.stringify({ question: "short" }), {
        headers: {
          "Content-Type": "application/json",
          "Content-Length": badLength,
        },
      }),
      env,
    );
    assert.equal(res.status, 400);
    await readJson(res);
  }

  // Oversized ASCII body without Content-Length returns 413.
  {
    const { env, rateLimitCalls } = createTestEnv();
    const bigPayload = JSON.stringify({ question: "x".repeat(MISO_MAX_BODY_BYTES) });
    const res = await handleRequest(makeMisoRequest(bigPayload), env);
    assert.equal(res.status, 413);
    await readJson(res);
    assert.equal(rateLimitCalls.length, 0);
  }

  // Multi-byte UTF-8 body with string.length < MISO_MAX_BODY_BYTES but > MISO_MAX_BODY_BYTES bytes returns 413.
  {
    const { env, rateLimitCalls } = createTestEnv();
    const emojiPayload = JSON.stringify({ question: "🐱".repeat(600) }); // 600 * 2 UTF-16 units = 1200 chars, 2400+ UTF-8 bytes
    assert.ok(emojiPayload.length < MISO_MAX_BODY_BYTES);
    assert.ok(new TextEncoder().encode(emojiPayload).byteLength > MISO_MAX_BODY_BYTES);
    const res = await handleRequest(makeMisoRequest(emojiPayload), env);
    assert.equal(res.status, 413);
    await readJson(res);
    assert.equal(rateLimitCalls.length, 0);
  }

  // Spoofed small Content-Length with an oversized streamed ReadableStream body returns 413 without rate limiting.
  {
    const { env, rateLimitCalls } = createTestEnv();
    let streamCanceled = false;
    let pulledChunks = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulledChunks += 1;
        if (pulledChunks <= 3) {
          controller.enqueue(new Uint8Array(1100));
        } else {
          controller.close();
        }
      },
      cancel() {
        streamCanceled = true;
      },
    });
    const init: RequestInit & { duplex: "half" } = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": "10",
      },
      body: stream,
      duplex: "half",
    };
    const res = await handleRequest(new Request("https://erta.sh/api/miso", init), env);
    assert.equal(res.status, 413);
    await readJson(res);
    assert.equal(streamCanceled, true);
    assert.equal(pulledChunks, 2);
    assert.equal(rateLimitCalls.length, 0);
  }
});

test("invalid JSON, non-object bodies, invalid UTF-8, empty or overlong questions return 400", async () => {
  const invalidPayloads: Array<string | Uint8Array | null> = [
    null,
    "",
    "{bad json",
    "null",
    "[]",
    '"hello"',
    "42",
    JSON.stringify({}),
    JSON.stringify({ question: 123 }),
    JSON.stringify({ question: null }),
    JSON.stringify({ question: ["hi"] }),
    JSON.stringify({ question: "" }),
    JSON.stringify({ question: "   \t\n  " }),
    JSON.stringify({ question: "a".repeat(MISO_MAX_QUESTION_LENGTH + 1) }),
    JSON.stringify({ question: `   ${"a".repeat(MISO_MAX_QUESTION_LENGTH + 1)}   ` }),
    new Uint8Array([0xff, 0xfe, 0xfd]),
  ];

  for (const payload of invalidPayloads) {
    const { env, rateLimitCalls } = createTestEnv();
    const res = await handleRequest(makeMisoRequest(payload, { headers: { "Content-Type": "application/json" } }), env);
    assert.equal(res.status, 400);
    const body = await readJson(res);
    assert.equal(typeof body.error, "string");
    assert.deepEqual(mapMisoResponse(res.status, body), {
      ok: false,
      reason: "bad_input",
      message: miso.canned.napping,
    });
    assert.equal(rateLimitCalls.length, 0);
  }

  // Exact MISO_MAX_QUESTION_LENGTH after trimming passes validation.
  {
    const { env, rateLimitCalls } = createTestEnv();
    const maxQuestion = `  ${"a".repeat(MISO_MAX_QUESTION_LENGTH)}  `;
    const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: maxQuestion })), env);
    assert.equal(res.status, 503);
    assert.equal(rateLimitCalls.length, 1);
  }
});

test("rate limit uses CF-Connecting-IP (or anonymous fallback), never logs headers/IP, and returns 429 when exceeded", async () => {
  const seenNonErrorCalls: unknown[][] = [];
  const seenErrorCalls: unknown[][] = [];
  const origLog = console.log;
  const origWarn = console.warn;
  const origError = console.error;
  const origInfo = console.info;
  console.log = (...args) => seenNonErrorCalls.push(args);
  console.warn = (...args) => seenNonErrorCalls.push(args);
  console.error = (...args) => seenErrorCalls.push(args);
  console.info = (...args) => seenNonErrorCalls.push(args);

  try {
    // Uses CF-Connecting-IP when present and emits zero logs on normal 429 rejection.
    {
      const { env, rateLimitCalls } = createTestEnv({
        rateLimit: async () => ({ success: false }),
      });
      const res = await handleRequest(
        makeMisoRequest(JSON.stringify({ question: "Where is his CV?" }), {
          headers: {
            "Content-Type": "application/json",
            "CF-Connecting-IP": "203.0.113.42",
            "User-Agent": "TestBrowser/1.0",
            Cookie: "session=secret",
          },
        }),
        env,
      );
      assert.deepEqual(rateLimitCalls, [{ key: "203.0.113.42" }]);
      assert.equal(res.status, 429);
      assert.equal(res.headers.get("Retry-After"), "60");
      const body = await readJson(res);
      assert.deepEqual(body, { reason: "rate", error: miso.canned.rate });
      assert.deepEqual(mapMisoResponse(res.status, body), {
        ok: false,
        reason: "rate",
        message: miso.canned.rate,
      });
      assert.equal(seenErrorCalls.length, 0);
    }

    // Anonymous fallback when CF-Connecting-IP is missing or whitespace.
    {
      const { env, rateLimitCalls } = createTestEnv();
      await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" })), env);
      await handleRequest(
        makeMisoRequest(JSON.stringify({ question: "Hi?" }), {
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": "   " },
        }),
        env,
      );
      assert.deepEqual(rateLimitCalls, [{ key: "local-dev" }, { key: "local-dev" }]);
    }

    // Fails closed if rate limit binding errors or is absent, logging sanitized events only.
    {
      const { env } = createTestEnv({
        rateLimit: async () => {
          throw new Error("rate limit error with 203.0.113.42");
        },
      });
      const res = await handleRequest(
        makeMisoRequest(JSON.stringify({ question: "Hi?" }), {
          headers: {
            "Content-Type": "application/json",
            "CF-Connecting-IP": "203.0.113.42",
            "User-Agent": "TestBrowser/1.0",
            Cookie: "session=secret",
          },
        }),
        env,
      );
      assert.equal(res.status, 503);
      assert.deepEqual(await readJson(res), { reason: "upstream", error: miso.canned.napping });
    }
    {
      const { env } = createTestEnv({ omitRateLimit: true });
      const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" })), env);
      assert.equal(res.status, 503);
      assert.deepEqual(await readJson(res), { reason: "upstream", error: miso.canned.napping });
    }

    assert.equal(seenNonErrorCalls.length, 0);
    const serializedErrors = seenErrorCalls.map((call) => call.map(String).join(" ")).join("\n");
    assert.ok(serializedErrors.includes('"event":"rate_limit_error"'));
    assert.ok(serializedErrors.includes('"event":"rate_limit_missing"'));
    assert.equal(serializedErrors.includes("203.0.113.42"), false);
    assert.equal(serializedErrors.includes("TestBrowser"), false);
    assert.equal(serializedErrors.includes("session=secret"), false);
    assert.equal(serializedErrors.includes("rate limit error"), false);
  } finally {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;
    console.info = origInfo;
  }
});

test("POST /api/miso without GOOGLE_AI_STUDIO_API_KEY returns 503 napping response offline via worker.fetch", async () => {
  for (const googleAiStudioApiKey of [undefined, "", "   \t  "]) {
    const { env, rateLimitCalls, assetsCalls, dbRows } = createTestEnv({ googleAiStudioApiKey });
    const { ctx, waitUntilPromises } = createMockCtx();
    const res = await worker.fetch(makeMisoRequest(JSON.stringify({ question: "What is Pinlet?" })), env, ctx);
    assert.equal(res.status, 503);
    const body = await readJson(res);
    assert.deepEqual(body, { reason: "upstream", error: miso.canned.napping });
    assert.deepEqual(mapMisoResponse(res.status, body), {
      ok: false,
      reason: "upstream",
      message: miso.canned.napping,
    });
    assert.equal(rateLimitCalls.length, 1);
    assert.equal(assetsCalls.length, 0);
    assert.equal(waitUntilPromises.length, 1);
    await Promise.all(waitUntilPromises);
    assert.equal(dbRows.length, 1);
    assert.equal(dbRows[0].ok, 0);
  }
});

test("injected askMiso dependency receives trimmed question, strips meta, and maps success, none action, or upstream error", async () => {
  const receivedQuestions: string[] = [];
  const { env } = createTestEnv({ googleAiStudioApiKey: "secret-test-key-never-leak" });

  const okRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: "  Where did he work?  " })), env, {
    askMiso: async (question) => {
      receivedQuestions.push(question);
      return {
        answer: "My human builds at Reyz.",
        action: { type: "go_to_stop", target: "reyz" },
        meta: { model: "gemini-3.5-flash-lite", inputTokens: 7100, outputTokens: 95 },
      };
    },
  });
  assert.deepEqual(receivedQuestions, ["Where did he work?"]);
  assert.equal(okRes.status, 200);
  const okBody = await readJson(okRes);
  assert.equal(Object.hasOwn(okBody, "meta"), false);
  assert.deepEqual(okBody, {
    answer: "My human builds at Reyz.",
    action: { type: "go_to_stop", target: "reyz" },
  });
  assert.deepEqual(mapMisoResponse(okRes.status, okBody), {
    ok: true,
    answer: "My human builds at Reyz.",
    action: { type: "go_to_stop", target: "reyz" },
  });

  // Explicit { type: "none" } action and internal meta are omitted cleanly from the HTTP response body.
  const noneRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Do you like treats?" })), env, {
    askMiso: async () => ({
      answer: "Mrrp. Only fish biscuits.",
      action: { type: "none" },
      meta: { model: "gemini-3.5-flash-lite", inputTokens: 7050, outputTokens: 42 },
    }),
  });
  assert.equal(noneRes.status, 200);
  const noneBody = await readJson(noneRes);
  assert.deepEqual(noneBody, { answer: "Mrrp. Only fish biscuits." });
  assert.equal(Object.hasOwn(noneBody, "action"), false);
  assert.equal(Object.hasOwn(noneBody, "meta"), false);
  assert.deepEqual(mapMisoResponse(noneRes.status, noneBody), {
    ok: true,
    answer: "Mrrp. Only fish biscuits.",
  });

  // Upstream failure from askMiso maps to 503 upstream error without leaking key or exception message.
  const errRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hello?" })), env, {
    askMiso: async () => {
      throw new Error("boom with secret-test-key-never-leak");
    },
  });
  assert.equal(errRes.status, 503);
  const rawErrText = await errRes.text();
  assert.equal(rawErrText.includes("secret-test-key-never-leak"), false);
  assert.equal(rawErrText.includes("boom"), false);
  assert.deepEqual(JSON.parse(rawErrText), { reason: "upstream", error: miso.canned.napping });
});

test("non-/api/* paths delegate directly to ASSETS.fetch", async () => {
  for (const url of [
    "https://erta.sh/",
    "https://erta.sh/about/",
    "https://erta.sh/does-not-exist",
    "https://erta.sh/api-info",
  ]) {
    const assetResponse = new Response(`asset:${url}`, {
      status: url.endsWith("does-not-exist") ? 404 : 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
    const { env, assetsCalls, rateLimitCalls } = createTestEnv({
      assetsFetch: async () => assetResponse,
    });
    const req = new Request(url);
    const res = await handleRequest(req, env);
    assert.equal(res, assetResponse);
    assert.equal(assetsCalls.length, 1);
    assert.equal(assetsCalls[0].url, url);
    assert.equal(rateLimitCalls.length, 0);
  }
});

test("plain subdomain root rewrites to /plain/ while subpaths delegate unchanged", async () => {
  for (const [input, expected, expectNoindex] of [
    ["https://plain.erta.sh/", "https://plain.erta.sh/plain/", false],
    ["https://plain.erta.sh/index.html", "https://plain.erta.sh/plain/", false],
    ["https://plain.staging.erta.sh/", "https://plain.staging.erta.sh/plain/", true],
    ["https://plain.erta.sh/blog/hello/", "https://plain.erta.sh/blog/hello/", false],
    ["https://plain.erta.sh/blog/", "https://plain.erta.sh/blog/", false],
  ] as const) {
    const assetResponse = new Response(`asset:${expected}`, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
    const { env, assetsCalls } = createTestEnv({
      assetsFetch: async () => assetResponse,
    });
    const res = await handleRequest(new Request(input), env);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), `asset:${expected}`);
    assert.equal(res.headers.get("X-Robots-Tag"), expectNoindex ? "noindex, nofollow" : null);
    assert.equal(assetsCalls.length, 1);
    assert.equal(assetsCalls[0].url, expected);
  }
});

test("staging hosts disallow crawling via robots.txt and X-Robots-Tag", async () => {
  for (const host of ["staging.erta.sh", "plain.staging.erta.sh"]) {
    const { env, assetsCalls } = createTestEnv();

    const robotsRes = await handleRequest(new Request(`https://${host}/robots.txt`), env);
    assert.equal(robotsRes.status, 200);
    assert.equal(robotsRes.headers.get("Content-Type"), "text/plain; charset=utf-8");
    assert.equal(robotsRes.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(await robotsRes.text(), "User-agent: *\nDisallow: /\n");
    assert.equal(assetsCalls.length, 0);

    const pageRes = await handleRequest(new Request(`https://${host}/blog/`), env);
    assert.equal(pageRes.status, 200);
    assert.equal(pageRes.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(assetsCalls.length, 1);
  }
});

test("missing MISO_DB, throwing countQuestionsToday, and invalid MISO_DAILY_CAP fail closed with 503 without calling Gemini", async () => {
  let askCalls = 0;
  const askMiso = async () => {
    askCalls += 1;
    return { answer: "should not run" };
  };

  {
    const { env } = createTestEnv({ omitDb: true });
    const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" })), env, { askMiso });
    assert.equal(res.status, 503);
    assert.deepEqual(await readJson(res), { reason: "upstream", error: miso.canned.napping });
  }

  {
    const { env } = createTestEnv({
      countOverride: async () => {
        throw new Error("d1 outage");
      },
    });
    const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" })), env, { askMiso });
    assert.equal(res.status, 503);
    assert.deepEqual(await readJson(res), { reason: "upstream", error: miso.canned.napping });
  }

  for (const dailyCap of ["-1", "12.5", "not-a-number"]) {
    const { env } = createTestEnv({ dailyCap });
    const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" })), env, { askMiso });
    assert.equal(res.status, 503);
    assert.deepEqual(await readJson(res), { reason: "upstream", error: miso.canned.napping });
  }

  assert.equal(askCalls, 0);
});

test("UTC daily cap returns 429 cap without calling Gemini and resets after UTC midnight", async () => {
  let askCalls = 0;
  const askMiso = async () => {
    askCalls += 1;
    return {
      answer: "Mrrp. Checked.",
      meta: { model: "gemini-3.5-flash-lite", inputTokens: 100, outputTokens: 20 },
    };
  };

  // Cap of 1 allows the first question, rejects the second on the same UTC day, and allows again after UTC midnight.
  {
    let clock = new Date("2026-12-01T23:58:00.000Z");
    const { env, dbRows } = createTestEnv({ dailyCap: "1" });
    const deps = { askMiso, now: () => clock };

    const first = await handleRequest(makeMisoRequest(JSON.stringify({ question: "First?" })), env, deps);
    assert.equal(first.status, 200);
    assert.equal(dbRows.length, 1);

    const second = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Second?" })), env, deps);
    assert.equal(second.status, 429);
    const capBody = await readJson(second);
    assert.deepEqual(capBody, { reason: "cap", error: miso.canned.cap });
    assert.deepEqual(mapMisoResponse(second.status, capBody), {
      ok: false,
      reason: "cap",
      message: miso.canned.cap,
    });

    clock = new Date("2026-12-02T00:00:01.000Z");
    const nextDay = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Next UTC day?" })), env, deps);
    assert.equal(nextDay.status, 200);
    assert.equal(dbRows.length, 2);
    assert.equal(askCalls, 2);
  }

  // Default cap (300) when MISO_DAILY_CAP is unset allows count 299 and blocks count 300.
  {
    let count = 299;
    const { env } = createTestEnv({
      countOverride: async () => count,
    });
    const underRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: "299th?" })), env, { askMiso });
    assert.equal(underRes.status, 200);

    count = 300;
    const atCapRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: "300th?" })), env, { askMiso });
    assert.equal(atCapRes.status, 429);
    assert.deepEqual(await readJson(atCapRes), { reason: "cap", error: miso.canned.cap });
  }

  // Explicit cap "0" rejects immediately.
  {
    const { env } = createTestEnv({ dailyCap: "0" });
    const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Zero cap?" })), env, { askMiso });
    assert.equal(res.status, 429);
    assert.deepEqual(await readJson(res), { reason: "cap", error: miso.canned.cap });
  }

  assert.equal(askCalls, 3);
});

test("logs ok=1 and ok=0 rows anonymously via ctx.waitUntil without storing visitor identifiers", async () => {
  const fixedNow = new Date("2026-12-01T19:00:00.000Z");
  const { env, dbRows } = createTestEnv({ model: "gemini-4-hydrogen" });
  const { ctx, waitUntilPromises } = createMockCtx();

  // Success with action + token metadata + visitor headers that must never reach D1.
  const okRes = await handleRequest(
    makeMisoRequest(JSON.stringify({ question: "  Where is his CV?  " }), {
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": "198.51.100.77",
        "User-Agent": "PrivacyCheckBrowser/9.0",
        Cookie: "secret_session=abc",
      },
    }),
    env,
    {
      now: () => fixedNow,
      askMiso: async () => ({
        answer: "Try the CV PDF.",
        action: { type: "open_page", target: "/oguzhan-ertas-cv.pdf" },
        meta: { model: "gemini-3.5-flash-lite", inputTokens: 7200, outputTokens: 110 },
      }),
    },
    ctx,
  );
  assert.equal(okRes.status, 200);
  assert.equal(waitUntilPromises.length, 1);
  await Promise.all(waitUntilPromises);

  // Success with type: "none" action stores action = null and falls back to env.MISO_MODEL when meta is absent.
  const noneRes = await handleRequest(
    makeMisoRequest(JSON.stringify({ question: "Who are you?" })),
    env,
    {
      now: () => fixedNow,
      askMiso: async () => ({
        answer: "I am Miso.",
        action: { type: "none" },
      }),
    },
    ctx,
  );
  assert.equal(noneRes.status, 200);
  assert.equal(waitUntilPromises.length, 2);
  await Promise.all(waitUntilPromises);

  // Failure logs ok = 0 with null answer/action/tokens and fallback model.
  const failRes = await handleRequest(
    makeMisoRequest(JSON.stringify({ question: "Broken upstream?" })),
    env,
    {
      now: () => fixedNow,
      askMiso: async () => {
        throw new Error("upstream boom");
      },
    },
    ctx,
  );
  assert.equal(failRes.status, 503);
  assert.equal(waitUntilPromises.length, 3);
  await Promise.all(waitUntilPromises);

  assert.deepEqual(dbRows, [
    {
      asked_at: "2026-12-01T19:00:00.000Z",
      question: "Where is his CV?",
      answer: "Try the CV PDF.",
      action: '{"type":"open_page","target":"/oguzhan-ertas-cv.pdf"}',
      model: "gemini-3.5-flash-lite",
      input_tokens: 7200,
      output_tokens: 110,
      ok: 1,
    },
    {
      asked_at: "2026-12-01T19:00:00.000Z",
      question: "Who are you?",
      answer: "I am Miso.",
      action: null,
      model: "gemini-4-hydrogen",
      input_tokens: null,
      output_tokens: null,
      ok: 1,
    },
    {
      asked_at: "2026-12-01T19:00:00.000Z",
      question: "Broken upstream?",
      answer: null,
      action: null,
      model: "gemini-4-hydrogen",
      input_tokens: null,
      output_tokens: null,
      ok: 0,
    },
  ]);

  const serializedRows = JSON.stringify(dbRows);
  assert.equal(serializedRows.includes("198.51.100.77"), false);
  assert.equal(serializedRows.includes("PrivacyCheckBrowser"), false);
  assert.equal(serializedRows.includes("secret_session"), false);
});

test("D1 log write failure does not break 200 answer or 503 upstream response", async () => {
  const { env } = createTestEnv({ insertError: new Error("d1 write failed") });
  const { ctx, waitUntilPromises } = createMockCtx();

  const resWithCtx = await handleRequest(
    makeMisoRequest(JSON.stringify({ question: "Works despite D1 write error?" })),
    env,
    { askMiso: async () => ({ answer: "Still answering." }) },
    ctx,
  );
  assert.equal(resWithCtx.status, 200);
  assert.deepEqual(await readJson(resWithCtx), { answer: "Still answering." });
  await Promise.all(waitUntilPromises);

  const resWithoutCtx = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Works without ctx?" })), env, {
    askMiso: async () => ({ answer: "Still answering inline." }),
  });
  assert.equal(resWithoutCtx.status, 200);
  assert.deepEqual(await readJson(resWithoutCtx), { answer: "Still answering inline." });

  const errRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Upstream error too?" })), env, {
    askMiso: async () => {
      throw new Error("upstream failed");
    },
  });
  assert.equal(errRes.status, 503);
  assert.deepEqual(await readJson(errRes), { reason: "upstream", error: miso.canned.napping });
});

test("worker.scheduled prunes rows older than 90 days via ctx.waitUntil and logs sanitized error on D1 failure", async () => {
  const now = Date.now();
  const ninetyOneDaysAgo = new Date(now - 91 * 86_400_000).toISOString();
  const tenDaysAgo = new Date(now - 10 * 86_400_000).toISOString();

  const seenNonErrorCalls: unknown[][] = [];
  const seenErrorCalls: unknown[][] = [];
  const origLog = console.log;
  const origWarn = console.warn;
  const origError = console.error;
  const origInfo = console.info;
  console.log = (...args) => seenNonErrorCalls.push(args);
  console.warn = (...args) => seenNonErrorCalls.push(args);
  console.error = (...args) => seenErrorCalls.push(args);
  console.info = (...args) => seenNonErrorCalls.push(args);

  try {
    const { env, dbRows, dbQueries } = createTestEnv({
      initialRows: [
        {
          asked_at: ninetyOneDaysAgo,
          question: "Old question",
          answer: "Old answer",
          action: null,
          model: "gemini-3.5-flash-lite",
          input_tokens: 10,
          output_tokens: 5,
          ok: 1,
        },
        {
          asked_at: tenDaysAgo,
          question: "Recent question",
          answer: "Recent answer",
          action: null,
          model: "gemini-3.5-flash-lite",
          input_tokens: 10,
          output_tokens: 5,
          ok: 1,
        },
      ],
    });
    const { ctx, waitUntilPromises } = createMockCtx();

    await worker.scheduled({ scheduledTime: now, cron: "0 3 * * *" }, env, ctx);
    assert.equal(waitUntilPromises.length, 1);
    await Promise.all(waitUntilPromises);

    assert.equal(dbQueries.length, 1);
    assert.equal(dbQueries[0].sql, "DELETE FROM questions WHERE asked_at < ?");
    assert.equal(dbRows.length, 1);
    assert.equal(dbRows[0].question, "Recent question");

    // Missing MISO_DB is a safe no-op with zero console output.
    const { env: noDbEnv } = createTestEnv({ omitDb: true });
    await worker.scheduled({ scheduledTime: now, cron: "0 3 * * *" }, noDbEnv, ctx);
    assert.equal(seenErrorCalls.length, 0);

    // D1 prune error does not reject and logs a sanitized event without leaking raw error message.
    const { env: errDbEnv } = createTestEnv({ pruneError: new Error("secret-db-err") });
    await worker.scheduled({ scheduledTime: now, cron: "0 3 * * *" }, errDbEnv, ctx);
    await Promise.all(waitUntilPromises);

    assert.equal(seenNonErrorCalls.length, 0);
    assert.equal(seenErrorCalls.length, 1);
    const serialized = seenErrorCalls.map((call) => call.map(String).join(" ")).join("\n");
    assert.ok(serialized.includes('"event":"d1_prune_error"'));
    assert.ok(serialized.includes('"error":"Error"'));
    assert.equal(serialized.includes("secret-db-err"), false);
  } finally {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;
    console.info = origInfo;
  }
});

test("failed upstream calls (ok = 0) do not count toward MISO_DAILY_CAP", async () => {
  const fixedNow = new Date("2026-12-01T15:00:00.000Z");
  const { env, dbRows } = createTestEnv({ dailyCap: "1" });
  const deps = { now: () => fixedNow };

  // Two failed upstream calls log ok = 0 rows and do not exhaust the daily cap of 1.
  for (let i = 0; i < 2; i += 1) {
    const failRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: `Retry ${i}?` })), env, {
      ...deps,
      askMiso: async () => {
        throw new Error("transient gemini outage");
      },
    });
    assert.equal(failRes.status, 503);
    assert.deepEqual(await readJson(failRes), { reason: "upstream", error: miso.canned.napping });
  }
  assert.equal(dbRows.length, 2);
  assert.equal(
    dbRows.every((row) => row.ok === 0),
    true,
  );

  // Subsequent successful call is still allowed and logs ok = 1.
  const okRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Finally works?" })), env, {
    ...deps,
    askMiso: async () => ({ answer: "Mrrp. Back awake." }),
  });
  assert.equal(okRes.status, 200);
  assert.deepEqual(await readJson(okRes), { answer: "Mrrp. Back awake." });
  assert.equal(dbRows.length, 3);
  assert.equal(dbRows[2].ok, 1);

  // Now the daily cap of 1 successful call is reached.
  const capRes = await handleRequest(makeMisoRequest(JSON.stringify({ question: "One more?" })), env, {
    ...deps,
    askMiso: async () => ({ answer: "Should not run." }),
  });
  assert.equal(capRes.status, 429);
  assert.deepEqual(await readJson(capRes), { reason: "cap", error: miso.canned.cap });
});

test("POST /api/miso validates Origin header when present and rejects mismatched origins with 403", async () => {
  const askMiso = async () => ({ answer: "Mrrp. Allowed." });

  const allowedCases: Array<{ url: string; origin?: string }> = [
    { url: "https://erta.sh/api/miso" },
    { url: "https://erta.sh/api/miso", origin: "https://erta.sh" },
    { url: "https://erta.sh/api/miso", origin: "https://staging.erta.sh" },
    { url: "https://erta.sh/api/miso", origin: "http://localhost:4321" },
    { url: "https://erta.sh/api/miso", origin: "http://127.0.0.1:8787" },
    { url: "https://pr-42.erta-sh.workers.dev/api/miso", origin: "https://pr-42.erta-sh.workers.dev" },
  ];

  for (const { url, origin } of allowedCases) {
    const { env } = createTestEnv();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (origin !== undefined) headers.Origin = origin;
    const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" }), { url, headers }), env, {
      askMiso,
    });
    assert.equal(res.status, 200, `expected 200 for origin=${String(origin)} url=${url}`);
    assert.deepEqual(await readJson(res), { answer: "Mrrp. Allowed." });
  }

  const rejectedOrigins = [
    "",
    "   ",
    "null",
    "https://evil.com",
    "https://erta.sh.evil.com",
    "http://erta.sh",
    "https://erta.sh/",
    "https://erta.sh/about",
    "https://evil.localhost",
    "https://localhost:4321",
    "not-a-url",
  ];

  for (const origin of rejectedOrigins) {
    const { env, rateLimitCalls } = createTestEnv();
    let askCalled = false;
    const res = await handleRequest(
      makeMisoRequest(JSON.stringify({ question: "Hi?" }), {
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
        },
      }),
      env,
      {
        askMiso: async () => {
          askCalled = true;
          return { answer: "Should not run." };
        },
      },
    );
    assert.equal(res.status, 403, `expected 403 for origin=${JSON.stringify(origin)}`);
    const body = await readJson(res);
    assert.equal(typeof body.error, "string");
    assert.equal(rateLimitCalls.length, 0);
    assert.equal(askCalled, false);
  }
});

test("handler logs sanitized console.error events on D1 read/write and Gemini upstream failures without leaking secrets", async () => {
  const seenErrorCalls: unknown[][] = [];
  const origError = console.error;
  console.error = (...args) => seenErrorCalls.push(args);

  try {
    // D1 read error.
    {
      const { env } = createTestEnv({
        countOverride: async () => {
          throw new Error("secret-d1-read-message");
        },
      });
      const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "D1 read fail?" })), env);
      assert.equal(res.status, 503);
    }

    // D1 write error + Gemini upstream error with secret API key in env and error message.
    {
      const { env } = createTestEnv({
        googleAiStudioApiKey: "AIzaSy-super-secret-key",
        model: "gemini-3.5-flash-lite",
        insertError: new Error("secret-d1-write-message"),
      });
      const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Sensitive visitor question?" })), env, {
        askMiso: async () => {
          throw new Error("upstream failed with AIzaSy-super-secret-key");
        },
      });
      assert.equal(res.status, 503);
    }

    const serialized = seenErrorCalls.map((call) => call.map(String).join(" ")).join("\n");
    assert.ok(serialized.includes('"event":"d1_read_error"'));
    assert.ok(serialized.includes('"event":"upstream_error"'));
    assert.ok(serialized.includes('"model":"gemini-3.5-flash-lite"'));
    assert.ok(serialized.includes('"hasApiKey":true'));
    assert.ok(serialized.includes('"event":"d1_write_error"'));

    for (const secret of [
      "AIzaSy-super-secret-key",
      "secret-d1-read-message",
      "secret-d1-write-message",
      "Sensitive visitor question?",
    ]) {
      assert.equal(serialized.includes(secret), false, `log output must not contain ${secret}`);
    }
  } finally {
    console.error = origError;
  }
});
