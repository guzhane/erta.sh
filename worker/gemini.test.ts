import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { type GenerateContentParameters, ThinkingLevel, Type } from "@google/genai/web";
import { MISO_MAX_QUESTION_LENGTH, miso } from "../src/data/secrets.ts";
import { mapMisoResponse } from "../src/game/miso-client.ts";
import { buildMisoSystemInstruction, MISO_ALLOWLIST } from "../src/lib/miso-knowledge.ts";
import {
  askGemini,
  type GeminiClientFactory,
  type GeminiResponseLike,
  MISO_GEMINI_MAX_OUTPUT_TOKENS,
  MISO_GEMINI_MODEL,
  MISO_GEMINI_TEMPERATURE,
  MISO_GEMINI_TIMEOUT_MS,
  MISO_MAX_ANSWER_CHARS,
  MISO_RESPONSE_SCHEMA,
  MisoUpstreamError,
  mapGeminiResponse,
  parseGeminiReply,
  resolveGeminiModel,
  stripMarkdown,
} from "./gemini.ts";
import { handleRequest } from "./handler.ts";
import type { AssetsBinding, RateLimitBinding, WorkerEnv } from "./types.ts";

const GEMINI_MODULE_FILE = fileURLToPath(new URL("./gemini.ts", import.meta.url));
const WRANGLER_FILE = fileURLToPath(new URL("../wrangler.jsonc", import.meta.url));

function createEnv(apiKey?: string, model?: string): WorkerEnv {
  const assets: AssetsBinding = {
    async fetch() {
      return new Response("ok");
    },
  };
  const limiter: RateLimitBinding = {
    async limit() {
      return { success: true };
    },
  };
  return {
    ASSETS: assets,
    MISO_RATE_LIMIT: limiter,
    MISO_ENABLED: "true",
    ...(apiKey !== undefined ? { GOOGLE_AI_STUDIO_API_KEY: apiKey } : {}),
    ...(model !== undefined ? { MISO_MODEL: model } : {}),
  };
}

test("worker/gemini.ts uses @google/genai/web without Node builtins and wrangler.jsonc configures MISO_MODEL without nodejs_compat", () => {
  const source = readFileSync(GEMINI_MODULE_FILE, "utf8");
  assert.match(source, /from\s+"@google\/genai\/web"/);
  assert.doesNotMatch(source, /["']node:/);
  assert.doesNotMatch(source, /\bprocess\.env\b/);

  const wrangler = readFileSync(WRANGLER_FILE, "utf8");
  assert.doesNotMatch(wrangler, /nodejs_compat/);
  assert.match(wrangler, /"MISO_MODEL"\s*:\s*"gemini-3\.5-flash-lite"/);
  assert.match(wrangler, /"observability"\s*:\s*\{\s*"enabled"\s*:\s*true\s*\}/);
});

test("resolveGeminiModel uses trimmed MISO_MODEL override and falls back to MISO_GEMINI_MODEL", () => {
  assert.equal(resolveGeminiModel({}), MISO_GEMINI_MODEL);
  assert.equal(resolveGeminiModel({ MISO_MODEL: undefined }), "gemini-3.5-flash-lite");
  assert.equal(resolveGeminiModel({ MISO_MODEL: "" }), MISO_GEMINI_MODEL);
  assert.equal(resolveGeminiModel({ MISO_MODEL: "   \t  " }), MISO_GEMINI_MODEL);
  assert.equal(resolveGeminiModel({ MISO_MODEL: "  gemini-4-hydrogen  " }), "gemini-4-hydrogen");
});

test("askGemini sends exact model, byte-stable systemInstruction, minimal thinking, schema, trimmed question, and token metadata", async () => {
  const seenApiKeys: string[] = [];
  const seenParams: GenerateContentParameters[] = [];

  const clientFactory: GeminiClientFactory = (apiKey) => {
    seenApiKeys.push(apiKey);
    return {
      models: {
        async generateContent(params) {
          seenParams.push(params);
          return {
            text: JSON.stringify({
              answer: "  My human works at Reyz as a Founding Engineer.  ",
              action: { type: "go_to_stop", target: "reyz" },
            }),
            usageMetadata: {
              promptTokenCount: 7210,
              candidatesTokenCount: 84,
              thoughtsTokenCount: 16,
            },
          };
        },
      },
    };
  };

  const env = createEnv("  test-gemini-key  ");
  const first = await askGemini("  Where does Oguzhan work?  ", env, { clientFactory });
  const second = await askGemini("What is his role?", createEnv("  test-gemini-key  ", "  gemini-4-hydrogen  "), {
    clientFactory,
  });

  assert.deepEqual(seenApiKeys, ["test-gemini-key", "test-gemini-key"]);
  assert.equal(seenParams.length, 2);

  const [p1, p2] = seenParams;
  assert.equal(p1.model, "gemini-3.5-flash-lite");
  assert.equal(p1.model, MISO_GEMINI_MODEL);
  assert.equal(p2.model, "gemini-4-hydrogen");
  assert.equal(p1.contents, "Where does Oguzhan work?");
  assert.equal(p2.contents, "What is his role?");

  // Static system instruction must be byte-identical across requests for implicit caching.
  const expectedInstruction = buildMisoSystemInstruction();
  assert.equal(p1.config?.systemInstruction, expectedInstruction);
  assert.equal(p2.config?.systemInstruction, expectedInstruction);
  assert.equal(p1.config?.systemInstruction, p2.config?.systemInstruction);

  // ThinkingLevel.MINIMAL with no thinkingBudget.
  assert.deepEqual(p1.config?.thinkingConfig, { thinkingLevel: ThinkingLevel.MINIMAL });
  assert.equal(p1.config?.thinkingConfig?.thinkingLevel, "MINIMAL");
  assert.equal(Object.hasOwn(p1.config?.thinkingConfig ?? {}, "thinkingBudget"), false);

  // Structured JSON output config & tight schema.
  assert.equal(p1.config?.responseMimeType, "application/json");
  assert.equal(p1.config?.responseSchema, MISO_RESPONSE_SCHEMA);
  assert.equal(MISO_RESPONSE_SCHEMA.type, Type.OBJECT);
  assert.equal(MISO_RESPONSE_SCHEMA.properties?.answer?.type, Type.STRING);
  assert.equal(MISO_RESPONSE_SCHEMA.properties?.action?.type, Type.OBJECT);
  assert.deepEqual(MISO_RESPONSE_SCHEMA.properties?.action?.properties?.type?.enum, ["none", "go_to_stop", "open_page"]);
  assert.equal(MISO_RESPONSE_SCHEMA.properties?.action?.properties?.target?.type, Type.STRING);
  assert.equal(MISO_RESPONSE_SCHEMA.properties?.action?.properties?.target?.nullable, true);
  assert.deepEqual(MISO_RESPONSE_SCHEMA.properties?.action?.required, ["type"]);
  assert.deepEqual(MISO_RESPONSE_SCHEMA.required, ["answer", "action"]);

  // Generation parameters & timeout AbortSignal.
  assert.equal(p1.config?.temperature, MISO_GEMINI_TEMPERATURE);
  assert.equal(p1.config?.maxOutputTokens, MISO_GEMINI_MAX_OUTPUT_TOKENS);
  assert.ok(p1.config?.abortSignal instanceof AbortSignal);
  assert.equal(MISO_GEMINI_TIMEOUT_MS, 9_000);

  // Normalized return shape with model & token metadata (candidatesTokenCount + thoughtsTokenCount).
  assert.deepEqual(first, {
    answer: "My human works at Reyz as a Founding Engineer.",
    action: { type: "go_to_stop", target: "reyz" },
    meta: {
      model: "gemini-3.5-flash-lite",
      inputTokens: 7210,
      outputTokens: 100,
    },
  });
  assert.deepEqual(second, {
    answer: "My human works at Reyz as a Founding Engineer.",
    action: { type: "go_to_stop", target: "reyz" },
    meta: {
      model: "gemini-4-hydrogen",
      inputTokens: 7210,
      outputTokens: 100,
    },
  });
});

test("mapGeminiResponse extracts promptTokenCount, candidates+thoughts outputTokens, and null when metadata is missing", () => {
  const validText = JSON.stringify({ answer: "Check the plain site.", action: { type: "open_page", target: "/plain/" } });

  assert.deepEqual(
    mapGeminiResponse({
      text: validText,
      usageMetadata: { promptTokenCount: 500, candidatesTokenCount: 40 },
    }),
    {
      answer: "Check the plain site.",
      action: { type: "open_page", target: "/plain/" },
      meta: { model: MISO_GEMINI_MODEL, inputTokens: 500, outputTokens: 40 },
    },
  );

  assert.deepEqual(
    mapGeminiResponse(
      {
        text: validText,
        usageMetadata: { promptTokenCount: 500, thoughtsTokenCount: 25 },
      },
      "gemini-4-hydrogen",
    ),
    {
      answer: "Check the plain site.",
      action: { type: "open_page", target: "/plain/" },
      meta: { model: "gemini-4-hydrogen", inputTokens: 500, outputTokens: 25 },
    },
  );

  assert.deepEqual(
    mapGeminiResponse({
      text: validText,
      usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0, thoughtsTokenCount: 0 },
    }),
    {
      answer: "Check the plain site.",
      action: { type: "open_page", target: "/plain/" },
      meta: { model: MISO_GEMINI_MODEL, inputTokens: 0, outputTokens: 0 },
    },
  );

  for (const usageMetadata of [
    undefined,
    {},
    { promptTokenCount: Number.NaN, candidatesTokenCount: Number.POSITIVE_INFINITY, thoughtsTokenCount: -1 },
  ]) {
    assert.deepEqual(mapGeminiResponse({ text: validText, usageMetadata }), {
      answer: "Check the plain site.",
      action: { type: "open_page", target: "/plain/" },
      meta: { model: MISO_GEMINI_MODEL, inputTokens: null, outputTokens: null },
    });
  }
});

test("askGemini and parseGeminiReply handle valid actions, code fences, and answer clamping", async () => {
  // open_page target ("/blog/") and client-side mapMisoResponse compatibility.
  const blogReply = await askGemini("Does he have a blog?", createEnv("key"), {
    clientFactory: () => ({
      models: {
        async generateContent() {
          return {
            text: JSON.stringify({
              answer: "Yes, check out his writing on the blog.",
              action: { type: "open_page", target: "/blog/" },
            }),
          };
        },
      },
    }),
  });
  assert.deepEqual(blogReply, {
    answer: "Yes, check out his writing on the blog.",
    action: { type: "open_page", target: "/blog/" },
    meta: { model: MISO_GEMINI_MODEL, inputTokens: null, outputTokens: null },
  });
  assert.deepEqual(mapMisoResponse(200, blogReply, MISO_ALLOWLIST), {
    ok: true,
    answer: "Yes, check out his writing on the blog.",
    action: { type: "open_page", target: "/blog/" },
  });

  // Directory route without trailing slash normalizes to canonical "/blog/".
  assert.deepEqual(
    parseGeminiReply(JSON.stringify({ answer: "See the blog.", action: { type: "open_page", target: "/blog" } })),
    {
      answer: "See the blog.",
      action: { type: "open_page", target: "/blog/" },
    },
  );

  // Specific blog post path and go_to_stop work cleanly.
  assert.deepEqual(
    parseGeminiReply(
      JSON.stringify({
        answer: "He wrote about the trip site.",
        action: { type: "open_page", target: "/blog/anniversary-trip-website/" },
      }),
    ),
    {
      answer: "He wrote about the trip site.",
      action: { type: "open_page", target: "/blog/anniversary-trip-website/" },
    },
  );

  // Markdown code fence wrapper around JSON is unwrapped safely.
  assert.deepEqual(
    parseGeminiReply('```json\n{"answer":"Mrrp. Check the plain site.","action":{"type":"open_page","target":"/plain/"}}\n```'),
    {
      answer: "Mrrp. Check the plain site.",
      action: { type: "open_page", target: "/plain/" },
    },
  );

  // Explicit none action (with or without null/blank target) drops action cleanly.
  for (const action of [{ type: "none" }, { type: "none", target: null }, { type: "none", target: "   " }]) {
    const parsed = parseGeminiReply(JSON.stringify({ answer: "I'm a Scottish fold.", action }));
    assert.deepEqual(parsed, { answer: "I'm a Scottish fold." });
    assert.equal(Object.hasOwn(parsed ?? {}, "action"), false);
    assert.deepEqual(mapMisoResponse(200, parsed, MISO_ALLOWLIST), {
      ok: true,
      answer: "I'm a Scottish fold.",
    });
  }

  // Overlong answer is clamped cleanly at a word boundary without exceeding MISO_MAX_ANSWER_CHARS.
  const longWords = Array.from({ length: 140 }, () => "biscuit").join(" ");
  const clamped = parseGeminiReply(JSON.stringify({ answer: longWords, action: { type: "none" } }));
  assert.ok(clamped);
  assert.ok(clamped.answer.length <= MISO_MAX_ANSWER_CHARS);
  assert.ok(clamped.answer.endsWith("…"));

  // Stray markdown is stripped defensively while preserving snake_case identifiers.
  assert.equal(
    stripMarkdown("## Heading\n- **Mrrp.** Check `snake_case_id`, *Pinlet*, _Pergamon_, and [the resume](/resume/)."),
    "Heading Mrrp. Check snake_case_id, Pinlet, Pergamon, and the resume.",
  );
  assert.deepEqual(
    parseGeminiReply(
      JSON.stringify({
        answer: "**Mrrp.** Visit [plain.erta.sh](/plain/) or check `Pinlet`.",
        action: { type: "open_page", target: "/plain" },
      }),
    ),
    {
      answer: "Mrrp. Visit plain.erta.sh or check Pinlet.",
      action: { type: "open_page", target: "/plain/" },
    },
  );
  assert.equal(parseGeminiReply(JSON.stringify({ answer: "###   ", action: { type: "none" } })), null);
});

test("disallowed or adversarial actions are stripped while preserving a valid answer", async () => {
  const disallowedActions: unknown[] = [
    { type: "go_to_stop", target: null },
    { type: "open_page", target: null },
    { type: "open_page", target: "https://evil.com" },
    { type: "open_page", target: "http://erta.sh/resume/" },
    { type: "open_page", target: "//evil.com/resume/" },
    { type: "open_page", target: "javascript:alert(1)" },
    { type: "open_page", target: "/blog/../resume/" },
    { type: "go_to_stop", target: "unknown" },
    { type: "go_to_stop", target: "wanderer" },
    { type: "go_to_stop", target: "/blog/" },
    { type: "run_js", target: "alert(1)" },
    { type: "none", target: "reyz" },
    null,
    "reyz",
  ];

  for (const badAction of disallowedActions) {
    const reply = await askGemini("Where does he work?", createEnv("key"), {
      clientFactory: () => ({
        models: {
          async generateContent() {
            return {
              text: JSON.stringify({
                answer: "My human builds at Reyz.",
                action: badAction,
              }),
            };
          },
        },
      }),
    });
    assert.deepEqual(reply, {
      answer: "My human builds at Reyz.",
      meta: { model: MISO_GEMINI_MODEL, inputTokens: null, outputTokens: null },
    });
    assert.equal(Object.hasOwn(reply, "action"), false);
  }
});

test("askGemini fails closed on missing GOOGLE_AI_STUDIO_API_KEY, SDK errors, timeouts, blocked responses, and malformed output without leaking secrets", async () => {
  const secretKey = "AIzaSy-secret-key-must-never-appear";
  const secretPrompt = "Where does he live?";

  // Missing / whitespace key never constructs a client.
  let factoryCalled = false;
  const neverCalledFactory: GeminiClientFactory = () => {
    factoryCalled = true;
    throw new Error("should not run");
  };
  for (const badKey of [undefined, "", "   \n\t "]) {
    await assert.rejects(() => askGemini("Hello?", createEnv(badKey), { clientFactory: neverCalledFactory }), MisoUpstreamError);
  }
  assert.equal(factoryCalled, false);

  // Empty or overlong questions never construct a client.
  for (const badQuestion of ["", "   ", "x".repeat(MISO_MAX_QUESTION_LENGTH + 1)]) {
    await assert.rejects(
      () => askGemini(badQuestion, createEnv(secretKey), { clientFactory: neverCalledFactory }),
      MisoUpstreamError,
    );
  }
  assert.equal(factoryCalled, false);

  // SDK throw containing key & prompt never leaks either into thrown error or HTTP 503 response.
  const throwingFactory: GeminiClientFactory = (key) => ({
    models: {
      async generateContent(params) {
        throw new Error(`upstream failed key=${key} contents=${String(params.contents)} stack=internal`);
      },
    },
  });
  let caughtError: unknown;
  try {
    await askGemini(secretPrompt, createEnv(secretKey), { clientFactory: throwingFactory });
    assert.fail("expected askGemini to throw");
  } catch (error) {
    caughtError = error;
  }
  assert.ok(caughtError instanceof MisoUpstreamError);
  assert.equal(caughtError.message.includes(secretKey), false);
  assert.equal(caughtError.message.includes(secretPrompt), false);
  assert.equal(caughtError.message.includes("upstream failed"), false);

  // Sync factory error maps cleanly too.
  await assert.rejects(
    () =>
      askGemini("Hello?", createEnv(secretKey), {
        clientFactory: () => {
          throw new Error(`init failed ${secretKey}`);
        },
      }),
    (err: unknown) => err instanceof MisoUpstreamError && !err.message.includes(secretKey),
  );

  // Timeout when client honors abortSignal AND when client ignores abortSignal.
  await assert.rejects(
    () =>
      askGemini("Slow?", createEnv(secretKey), {
        timeoutMs: 10,
        clientFactory: () => ({
          models: {
            generateContent(params) {
              return new Promise((_resolve, reject) => {
                params.config?.abortSignal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), {
                  once: true,
                });
              });
            },
          },
        }),
      }),
    MisoUpstreamError,
  );

  await assert.rejects(
    () =>
      askGemini("Hung?", createEnv(secretKey), {
        timeoutMs: 10,
        clientFactory: () => ({
          models: {
            generateContent() {
              return new Promise(() => {});
            },
          },
        }),
      }),
    MisoUpstreamError,
  );

  // Blocked responses & malformed/empty JSON map to null in mapGeminiResponse and MisoUpstreamError in askGemini.
  const badResponses: Array<GeminiResponseLike | undefined> = [
    undefined,
    { text: undefined },
    { text: "" },
    { text: "   " },
    { text: "not json at all" },
    { text: '{"answer":"unclosed' },
    { text: "[]" },
    { text: "null" },
    { text: '"just a string"' },
    { text: "{}" },
    { text: JSON.stringify({ answer: "" }) },
    { text: JSON.stringify({ answer: "   \n  " }) },
    { text: JSON.stringify({ answer: 123 }) },
    {
      text: JSON.stringify({ answer: "Blocked text", action: { type: "none" } }),
      promptFeedback: { blockReason: "SAFETY" },
    },
    {
      text: JSON.stringify({ answer: "Unsafe text", action: { type: "none" } }),
      candidates: [{ finishReason: "SAFETY" }],
    },
    {
      text: JSON.stringify({ answer: "Prohibited", action: { type: "none" } }),
      candidates: [{ finishReason: "PROHIBITED_CONTENT" }],
    },
  ];

  for (const response of badResponses) {
    assert.equal(mapGeminiResponse(response), null);
    await assert.rejects(
      () =>
        askGemini("Test?", createEnv(secretKey), {
          clientFactory: () => ({
            models: {
              async generateContent() {
                return response as GeminiResponseLike;
              },
            },
          }),
        }),
      MisoUpstreamError,
    );
  }

  // End-to-end through handleRequest when GOOGLE_AI_STUDIO_API_KEY is missing/blank -> 503 napping without leaking anything.
  const handlerRes = await handleRequest(
    new Request("https://erta.sh/api/miso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: secretPrompt }),
    }),
    createEnv("   "),
  );
  assert.equal(handlerRes.status, 503);
  const handlerBody = (await handlerRes.json()) as Record<string, unknown>;
  assert.deepEqual(handlerBody, { reason: "upstream", error: miso.canned.napping });
  assert.deepEqual(mapMisoResponse(handlerRes.status, handlerBody), {
    ok: false,
    reason: "upstream",
    message: miso.canned.napping,
  });
});

test("askGemini produces zero console output on success or failure", async () => {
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
    await askGemini("Who is Miso?", createEnv("fake-key"), {
      clientFactory: () => ({
        models: {
          async generateContent() {
            return { text: JSON.stringify({ answer: "I am Miso.", action: { type: "none" } }) };
          },
        },
      }),
    });

    await assert.rejects(
      () =>
        askGemini("Fail?", createEnv("fake-key"), {
          clientFactory: () => ({
            models: {
              async generateContent() {
                throw new Error("secret-stack");
              },
            },
          }),
        }),
      MisoUpstreamError,
    );

    assert.equal(seenConsoleCalls.length, 0);
  } finally {
    console.log = origLog;
    console.warn = origWarn;
    console.error = origError;
    console.info = origInfo;
  }
});

test("askGemini attaches safe diagnostic reason and details to MisoUpstreamError without leaking raw messages", async () => {
  const secret = "AIzaSy-never-leak-this";

  await assert.rejects(
    () => askGemini("Hello?", createEnv("")),
    (err: unknown) => err instanceof MisoUpstreamError && err.reason === "missing_api_key" && err.details === undefined,
  );

  await assert.rejects(
    () => askGemini("   ", createEnv(secret)),
    (err: unknown) => err instanceof MisoUpstreamError && err.reason === "invalid_question" && err.details === undefined,
  );

  await assert.rejects(
    () =>
      askGemini("Hello?", createEnv(secret), {
        clientFactory: () => {
          throw new TypeError(`init failed ${secret}`);
        },
      }),
    (err: unknown) =>
      err instanceof MisoUpstreamError &&
      err.reason === "client_init_error" &&
      err.details?.causeName === "TypeError" &&
      !err.message.includes(secret),
  );

  // Timeout (abort-honoring and hung).
  await assert.rejects(
    () =>
      askGemini("Slow?", createEnv(secret), {
        timeoutMs: 10,
        clientFactory: () => ({
          models: {
            generateContent(params) {
              return new Promise((_resolve, reject) => {
                params.config?.abortSignal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), {
                  once: true,
                });
              });
            },
          },
        }),
      }),
    (err: unknown) => err instanceof MisoUpstreamError && err.reason === "timeout",
  );

  await assert.rejects(
    () =>
      askGemini("Hung?", createEnv(secret), {
        timeoutMs: 10,
        clientFactory: () => ({
          models: {
            generateContent() {
              return new Promise(() => {});
            },
          },
        }),
      }),
    (err: unknown) => err instanceof MisoUpstreamError && err.reason === "timeout",
  );

  // API error with HTTP status (like @google/genai ApiError).
  await assert.rejects(
    () =>
      askGemini("Rate limited?", createEnv(secret), {
        clientFactory: () => ({
          models: {
            async generateContent() {
              const apiErr = Object.assign(new Error(`503 overloaded key=${secret}`), { name: "ApiError", status: 503 });
              throw apiErr;
            },
          },
        }),
      }),
    (err: unknown) =>
      err instanceof MisoUpstreamError &&
      err.reason === "api_error" &&
      err.details?.httpStatus === 503 &&
      err.details?.causeName === "ApiError" &&
      !err.message.includes(secret),
  );

  // Blocked response (promptFeedback.blockReason and candidate finishReason).
  await assert.rejects(
    () =>
      askGemini("Blocked?", createEnv(secret), {
        clientFactory: () => ({
          models: {
            async generateContent() {
              return { promptFeedback: { blockReason: "SAFETY" } };
            },
          },
        }),
      }),
    (err: unknown) => err instanceof MisoUpstreamError && err.reason === "blocked" && err.details?.finishReason === "SAFETY",
  );

  await assert.rejects(
    () =>
      askGemini("Blocked candidate?", createEnv(secret), {
        clientFactory: () => ({
          models: {
            async generateContent() {
              return { text: "{}", candidates: [{ finishReason: "PROHIBITED_CONTENT" }] };
            },
          },
        }),
      }),
    (err: unknown) =>
      err instanceof MisoUpstreamError && err.reason === "blocked" && err.details?.finishReason === "PROHIBITED_CONTENT",
  );

  // Empty response and truncated/invalid JSON with MAX_TOKENS finishReason.
  await assert.rejects(
    () =>
      askGemini("Empty?", createEnv(secret), {
        clientFactory: () => ({
          models: {
            async generateContent() {
              return { text: "", candidates: [{ finishReason: "MAX_TOKENS" }] };
            },
          },
        }),
      }),
    (err: unknown) =>
      err instanceof MisoUpstreamError && err.reason === "empty_response" && err.details?.finishReason === "MAX_TOKENS",
  );

  await assert.rejects(
    () =>
      askGemini("Truncated?", createEnv(secret), {
        clientFactory: () => ({
          models: {
            async generateContent() {
              return { text: '{"answer":"cut off', candidates: [{ finishReason: "MAX_TOKENS" }] };
            },
          },
        }),
      }),
    (err: unknown) =>
      err instanceof MisoUpstreamError && err.reason === "invalid_json" && err.details?.finishReason === "MAX_TOKENS",
  );
});
