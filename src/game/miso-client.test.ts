import assert from "node:assert/strict";
import test from "node:test";
import { miso, misoCharCount, misoTreatsLeft } from "../data/secrets.ts";
import {
  askMiso,
  isMockEnabled,
  MAX_QUESTION_LENGTH,
  MISO_TIMEOUT_MS,
  type MisoAllowlist,
  mapMisoResponse,
  mockTreatsFromSearch,
  normalizeQuestion,
  validateAction,
} from "./miso-client.ts";
import { TREAT_COUNT } from "./treats.ts";

const ALLOWLIST: MisoAllowlist = {
  stops: new Set(["reyz", "atolye15", "pinlet"]),
  pages: new Set(["/about/", "/resume/", "/blog/"]),
};

test("miso copy helpers format treat counts, character counters, and constants", () => {
  assert.equal(MISO_TIMEOUT_MS, 15_000);
  assert.equal(MAX_QUESTION_LENGTH, 200);
  assert.equal(miso.maxLength, MAX_QUESTION_LENGTH);
  assert.equal(misoTreatsLeft(0), "0 treats left today");
  assert.equal(misoTreatsLeft(1), "1 treat left today");
  assert.equal(misoTreatsLeft(3), "3 treats left today");
  assert.equal(misoCharCount(0, 200), "0 / 200");
  assert.equal(misoCharCount(42, 200), "42 / 200");
  assert.ok(miso.mockAnswer.trim().split(/\s+/).length <= 60);
});

test("normalizeQuestion trims text and rejects empty or overlong input", () => {
  assert.equal(normalizeQuestion("  Where is his CV?  "), "Where is his CV?");
  assert.equal(normalizeQuestion(""), null);
  assert.equal(normalizeQuestion("   \t\n "), null);

  const exact = "a".repeat(MAX_QUESTION_LENGTH);
  assert.equal(normalizeQuestion(`  ${exact}  `), exact);
  assert.equal(normalizeQuestion("a".repeat(MAX_QUESTION_LENGTH + 1)), null);
});

test("validateAction accepts valid shapes and enforces the allowlist when provided", () => {
  assert.deepEqual(validateAction({ type: "go_to_stop", target: "reyz" }), { type: "go_to_stop", target: "reyz" });
  assert.deepEqual(validateAction({ type: "open_page", target: "/about/" }), { type: "open_page", target: "/about/" });

  assert.deepEqual(validateAction({ type: "go_to_stop", target: "reyz" }, ALLOWLIST), { type: "go_to_stop", target: "reyz" });
  assert.deepEqual(validateAction({ type: "open_page", target: "/resume/" }, ALLOWLIST), {
    type: "open_page",
    target: "/resume/",
  });

  // Unlisted targets or mismatched type/target combinations are dropped.
  assert.equal(validateAction({ type: "go_to_stop", target: "unknown-stop" }, ALLOWLIST), undefined);
  assert.equal(validateAction({ type: "open_page", target: "https://evil.example/" }, ALLOWLIST), undefined);
  assert.equal(validateAction({ type: "open_page", target: "reyz" }, ALLOWLIST), undefined);
  assert.equal(validateAction({ type: "go_to_stop", target: "/about/" }, ALLOWLIST), undefined);

  // Invalid shapes are dropped even without an allowlist.
  for (const invalid of [
    undefined,
    null,
    "reyz",
    42,
    [],
    {},
    { type: "run_js", target: "alert(1)" },
    { type: "go_to_stop", target: "" },
    { type: "go_to_stop", target: "   " },
    { type: "open_page", target: 123 },
  ]) {
    assert.equal(validateAction(invalid), undefined);
  }
});

test("mapMisoResponse maps 200 answers, actions, rate/cap limits, kill switch, and upstream failures", () => {
  assert.deepEqual(mapMisoResponse(200, { answer: "  He works at Reyz.  " }), {
    ok: true,
    answer: "He works at Reyz.",
  });

  assert.deepEqual(
    mapMisoResponse(200, { answer: "Right over here.", action: { type: "go_to_stop", target: "reyz" } }, ALLOWLIST),
    {
      ok: true,
      answer: "Right over here.",
      action: { type: "go_to_stop", target: "reyz" },
    },
  );

  // Unlisted action is stripped while keeping the answer.
  assert.deepEqual(
    mapMisoResponse(200, { answer: "Check the resume.", action: { type: "open_page", target: "/secret" } }, ALLOWLIST),
    {
      ok: true,
      answer: "Check the resume.",
    },
  );

  // Malformed or empty 200 payloads map to upstream error.
  for (const badBody of [null, undefined, "plain text", [], {}, { answer: "" }, { answer: "   " }, { answer: 42 }]) {
    assert.deepEqual(mapMisoResponse(200, badBody), {
      ok: false,
      reason: "upstream",
      message: miso.canned.napping,
    });
  }

  // 429 rate and cap limits.
  assert.deepEqual(mapMisoResponse(429, { reason: "cap" }), {
    ok: false,
    reason: "cap",
    message: miso.canned.cap,
  });
  assert.deepEqual(mapMisoResponse(429, { reason: "rate" }), {
    ok: false,
    reason: "rate",
    message: miso.canned.rate,
  });
  assert.deepEqual(mapMisoResponse(429, null), {
    ok: false,
    reason: "rate",
    message: miso.canned.rate,
  });

  // 503 kill switch and upstream.
  assert.deepEqual(mapMisoResponse(503, { reason: "off" }), {
    ok: false,
    reason: "off",
    message: miso.canned.napping,
  });
  assert.deepEqual(mapMisoResponse(503, { reason: "upstream" }), {
    ok: false,
    reason: "upstream",
    message: miso.canned.napping,
  });
  assert.deepEqual(mapMisoResponse(503, null), {
    ok: false,
    reason: "upstream",
    message: miso.canned.napping,
  });

  // 400 and unexpected statuses.
  assert.deepEqual(mapMisoResponse(400, { error: "too long" }), {
    ok: false,
    reason: "bad_input",
    message: miso.canned.napping,
  });
  for (const status of [404, 500, 502, 504]) {
    assert.deepEqual(mapMisoResponse(status, {}), {
      ok: false,
      reason: "upstream",
      message: miso.canned.napping,
    });
  }
});

test("isMockEnabled and mockTreatsFromSearch require dev mode and clamp valid ?treats= counts", () => {
  // Never active in production builds.
  assert.equal(isMockEnabled("?miso=mock", false), false);
  assert.equal(isMockEnabled("?miso=mock&treats=3", false), false);
  assert.equal(mockTreatsFromSearch("?miso=mock&treats=3", false), null);

  // Dev mode flag matching.
  assert.equal(isMockEnabled("?miso=mock", true), true);
  assert.equal(isMockEnabled("?x=740&miso=mock&treats=2", true), true);
  assert.equal(isMockEnabled("?miso=real", true), false);
  assert.equal(isMockEnabled("", true), false);

  // Treat seeding in dev mock mode.
  assert.equal(mockTreatsFromSearch("?treats=3", true), null);
  assert.equal(mockTreatsFromSearch("?miso=mock", true), null);
  assert.equal(mockTreatsFromSearch("?miso=mock&treats=", true), null);
  assert.equal(mockTreatsFromSearch("?miso=mock&treats=abc", true), null);
  assert.equal(mockTreatsFromSearch("?miso=mock&treats=Infinity", true), null);
  assert.equal(mockTreatsFromSearch("?miso=mock&treats=3", true), 3);
  assert.equal(mockTreatsFromSearch("?miso=mock&treats=2.6", true), 3);
  assert.equal(mockTreatsFromSearch("?miso=mock&treats=2.4", true), 2);
  assert.equal(mockTreatsFromSearch("?miso=mock&treats=99", true), TREAT_COUNT);
  const zero = mockTreatsFromSearch("?miso=mock&treats=0", true);
  assert.equal(Object.is(zero, 0), true);
  const neg = mockTreatsFromSearch("?miso=mock&treats=-5", true);
  assert.equal(Object.is(neg, 0), true);
});

test("askMiso validates input locally before calling fetch", async () => {
  let called = false;
  const fetchFn: typeof fetch = async () => {
    called = true;
    throw new Error("should not run");
  };

  assert.deepEqual(await askMiso("   ", { fetchFn }), {
    ok: false,
    reason: "bad_input",
    message: miso.canned.napping,
  });
  assert.deepEqual(await askMiso("x".repeat(MAX_QUESTION_LENGTH + 1), { fetchFn }), {
    ok: false,
    reason: "bad_input",
    message: miso.canned.napping,
  });
  assert.equal(called, false);
});

test("askMiso mock mode returns mockAnswer after delay and rejects with AbortError when aborted", async () => {
  let fetched = false;
  const fetchFn: typeof fetch = async () => {
    fetched = true;
    throw new Error("should not call fetch in mock mode");
  };

  const ok = await askMiso("What does Oguzhan build?", { mock: true, mockDelayMs: 5, fetchFn });
  assert.deepEqual(ok, { ok: true, answer: miso.mockAnswer });
  assert.equal(fetched, false);

  const preAborted = new AbortController();
  preAborted.abort();
  await assert.rejects(() => askMiso("Hello?", { mock: true, mockDelayMs: 5, signal: preAborted.signal }), {
    name: "AbortError",
  });

  const controller = new AbortController();
  const pending = askMiso("Hello?", { mock: true, mockDelayMs: 100, signal: controller.signal });
  setTimeout(() => controller.abort(), 5);
  await assert.rejects(() => pending, { name: "AbortError" });
});

test("askMiso sends POST /api/miso JSON and maps responses, malformed JSON, network failures, timeouts, and aborts", async () => {
  // Success with trimmed question and action allowlist filtering.
  let seenUrl: string | URL | Request = "";
  let seenInit: RequestInit | undefined;
  const okResult = await askMiso("  Tell me about Ember.  ", {
    allowlist: ALLOWLIST,
    fetchFn: async (input, init) => {
      seenUrl = input;
      seenInit = init;
      return new Response(JSON.stringify({ answer: "Ember is his project.", action: { type: "go_to_stop", target: "reyz" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });
  assert.equal(seenUrl, "/api/miso");
  assert.equal(seenInit?.method, "POST");
  assert.deepEqual(seenInit?.headers, { "Content-Type": "application/json" });
  assert.equal(seenInit?.body, JSON.stringify({ question: "Tell me about Ember." }));
  assert.deepEqual(okResult, {
    ok: true,
    answer: "Ember is his project.",
    action: { type: "go_to_stop", target: "reyz" },
  });

  // 429 cap response.
  assert.deepEqual(
    await askMiso("Hi?", {
      fetchFn: async () => new Response(JSON.stringify({ reason: "cap" }), { status: 429 }),
    }),
    { ok: false, reason: "cap", message: miso.canned.cap },
  );

  // Malformed JSON response body falls back to upstream error.
  assert.deepEqual(
    await askMiso("Hi?", {
      fetchFn: async () => new Response("not-json", { status: 200 }),
    }),
    { ok: false, reason: "upstream", message: miso.canned.napping },
  );

  // Network rejection maps to network failure.
  assert.deepEqual(
    await askMiso("Hi?", {
      fetchFn: async () => {
        throw new TypeError("Failed to fetch");
      },
    }),
    { ok: false, reason: "network", message: miso.canned.napping },
  );

  // Timeout with a fetch implementation that honors signal.
  const timedOutRespectful = await askMiso("Hi?", {
    timeoutMs: 10,
    fetchFn: (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      }),
  });
  assert.deepEqual(timedOutRespectful, { ok: false, reason: "timeout", message: miso.canned.napping });

  // Timeout even if a fetch implementation ignores signal.
  const timedOutStubborn = await askMiso("Hi?", {
    timeoutMs: 10,
    fetchFn: () => new Promise<Response>(() => {}),
  });
  assert.deepEqual(timedOutStubborn, { ok: false, reason: "timeout", message: miso.canned.napping });

  // External abort rejects with AbortError instead of returning timeout/network.
  const controller = new AbortController();
  const inFlight = askMiso("Hi?", {
    timeoutMs: 1000,
    signal: controller.signal,
    fetchFn: (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      }),
  });
  setTimeout(() => controller.abort(), 5);
  await assert.rejects(() => inFlight, { name: "AbortError" });
});
