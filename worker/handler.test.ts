import assert from "node:assert/strict";
import { test } from "node:test";
import { MISO_MAX_QUESTION_LENGTH, miso } from "../src/data/secrets.ts";
import { mapMisoResponse } from "../src/game/miso-client.ts";
import { handleRequest, MISO_MAX_BODY_BYTES } from "./handler.ts";
import worker from "./index.ts";
import type { AssetsBinding, RateLimitBinding, RateLimitOptions, WorkerEnv } from "./types.ts";

function createTestEnv(
  overrides: {
    enabled?: string;
    googleAiStudioApiKey?: string;
    rateLimit?: (options: RateLimitOptions) => Promise<{ success: boolean }>;
    assetsFetch?: AssetsBinding["fetch"];
    omitRateLimit?: boolean;
  } = {},
): {
  env: WorkerEnv;
  rateLimitCalls: RateLimitOptions[];
  assetsCalls: Request[];
} {
  const rateLimitCalls: RateLimitOptions[] = [];
  const assetsCalls: Request[] = [];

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

  const env: WorkerEnv = {
    ASSETS: assets,
    MISO_RATE_LIMIT: overrides.omitRateLimit ? (undefined as unknown as RateLimitBinding) : limiter,
    MISO_ENABLED: overrides.enabled ?? "true",
    ...(overrides.googleAiStudioApiKey !== undefined ? { GOOGLE_AI_STUDIO_API_KEY: overrides.googleAiStudioApiKey } : {}),
  };

  return { env, rateLimitCalls, assetsCalls };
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
  const seenConsoleCalls: unknown[][] = [];
  const origLog = console.log;
  const origWarn = console.warn;
  const origError = console.error;
  const origInfo = console.info;
  console.log = (...args) => seenConsoleCalls.push(args);
  console.warn = (...args) => seenConsoleCalls.push(args);
  console.error = (...args) => seenConsoleCalls.push(args);
  console.info = (...args) => seenConsoleCalls.push(args);

  try {
    // Uses CF-Connecting-IP when present.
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

    // Fails closed if rate limit binding errors or is absent.
    {
      const { env } = createTestEnv({
        rateLimit: async () => {
          throw new Error("rate limit error");
        },
      });
      const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" })), env);
      assert.equal(res.status, 503);
      assert.deepEqual(await readJson(res), { reason: "upstream", error: miso.canned.napping });
    }
    {
      const { env } = createTestEnv({ omitRateLimit: true });
      const res = await handleRequest(makeMisoRequest(JSON.stringify({ question: "Hi?" })), env);
      assert.equal(res.status, 503);
      assert.deepEqual(await readJson(res), { reason: "upstream", error: miso.canned.napping });
    }

    assert.equal(seenConsoleCalls.length, 0);
  } finally {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;
    console.info = origInfo;
  }
});

test("POST /api/miso without GOOGLE_AI_STUDIO_API_KEY returns 503 napping response offline via worker.fetch", async () => {
  for (const googleAiStudioApiKey of [undefined, "", "   \t  "]) {
    const { env, rateLimitCalls, assetsCalls } = createTestEnv({ googleAiStudioApiKey });
    const res = await worker.fetch(makeMisoRequest(JSON.stringify({ question: "What is Pinlet?" })), env);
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
