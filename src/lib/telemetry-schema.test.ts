import assert from "node:assert/strict";
import { test } from "node:test";
import { FOREST_START, WANDERER_X, WORLD_W } from "../game/levels/outside.ts";
import {
  parseTelemetryBatch,
  STREET_ZONES,
  streetZoneForX,
  streetZoneIndex,
  TELEMETRY_EVENT_TYPES,
  TELEMETRY_MAX_EVENTS_PER_BATCH,
  TELEMETRY_MAX_META_BYTES,
  TELEMETRY_MAX_META_KEYS,
  TELEMETRY_MAX_OFFSET_MS,
  TELEMETRY_MAX_TARGET_LENGTH,
} from "./telemetry-schema.ts";

function parse(value: unknown) {
  return parseTelemetryBatch(JSON.stringify(value));
}

function rejected(value: unknown): void {
  assert.equal(parse(value).ok, false);
}

test("accepts and normalizes a valid telemetry batch", () => {
  const result = parse({
    visitId: "  ABCDEF12-3456  ",
    events: [
      { type: "session_start" },
      { type: "stop_open", target: "office", meta: { source: "street", count: 2 }, offsetMs: 42 },
    ],
  });
  assert.deepEqual(result, {
    ok: true,
    batch: {
      visitId: "abcdef12-3456",
      events: [
        { type: "session_start" },
        { type: "stop_open", target: "office", meta: { source: "street", count: 2 }, offsetMs: 42 },
      ],
    },
  });
});

test("rejects malformed batches and visit IDs", () => {
  assert.equal(parseTelemetryBatch("{").ok, false);
  rejected(null);
  rejected([]);
  rejected({ events: [{ type: "session_start" }] });
  for (const visitId of ["", "short", "not valid!", "g1234567", "a".repeat(37)]) {
    rejected({ visitId, events: [{ type: "session_start" }] });
  }
});

test("enforces event array bounds and event object/type requirements", () => {
  rejected({ visitId: "12345678", events: [] });
  rejected({ visitId: "12345678", events: Array(TELEMETRY_MAX_EVENTS_PER_BATCH + 1).fill({ type: "session_start" }) });
  rejected({ visitId: "12345678", events: [null] });
  rejected({ visitId: "12345678", events: [{ type: "unknown" }] });
  assert.equal(TELEMETRY_EVENT_TYPES.length, 14);
});

test("validates target values", () => {
  for (const target of ["", " office", "office ", "bad target", "é", "a".repeat(TELEMETRY_MAX_TARGET_LENGTH + 1), 3, null]) {
    rejected({ visitId: "12345678", events: [{ type: "stop_open", target }] });
  }
  assert.equal(parse({ visitId: "12345678", events: [{ type: "stop_open", target: "Office/a-1:2._" }] }).ok, true);
});

test("enforces meta shape, keys, values, and byte limits", () => {
  rejected({ visitId: "12345678", events: [{ type: "session_start", meta: [] }] });
  rejected({
    visitId: "12345678",
    events: [
      {
        type: "session_start",
        meta: Object.fromEntries(Array.from({ length: TELEMETRY_MAX_META_KEYS + 1 }, (_, i) => [`k${i}`, true])),
      },
    ],
  });
  for (const meta of [
    { "bad-key": 1 },
    { "": 1 },
    { ["k".repeat(33)]: 1 },
    { nested: { value: 1 } },
    { nil: null },
    { long: "x".repeat(65) },
  ]) {
    rejected({ visitId: "12345678", events: [{ type: "session_start", meta }] });
  }
  // JSON cannot encode NaN/Infinity; JSON.stringify converts them to null, which is rejected as a value.
  rejected({ visitId: "12345678", events: [{ type: "session_start", meta: { nonfinite: Number.NaN } }] });
  rejected({ visitId: "12345678", events: [{ type: "session_start", meta: { large: "é".repeat(TELEMETRY_MAX_META_BYTES) } }] });
  assert.equal(parse({ visitId: "12345678", events: [{ type: "session_start", meta: { ok: "é".repeat(40) } }] }).ok, true);
});

test("validates offsetMs bounds and integer form", () => {
  for (const offsetMs of [-1, 1.5, TELEMETRY_MAX_OFFSET_MS + 1, "2", null]) {
    rejected({ visitId: "12345678", events: [{ type: "session_start", offsetMs }] });
  }
  assert.equal(parse({ visitId: "12345678", events: [{ type: "session_start", offsetMs: TELEMETRY_MAX_OFFSET_MS }] }).ok, true);
});

test("maps x positions across the real outside level landmarks", () => {
  // Zones change halfway between the signpost/first job, job/project, project/stage, and forest/warrior landmarks.
  const boundaries = [397.5, 825, 1090, FOREST_START, (FOREST_START + WANDERER_X) / 2];
  const expected = [...STREET_ZONES];
  for (let i = 0; i < boundaries.length; i++) {
    const boundary = boundaries[i];
    assert.equal(streetZoneForX(boundary - 0.01), expected[i]);
    assert.equal(streetZoneForX(boundary), expected[i + 1]);
  }
  assert.equal(streetZoneForX(0), "start");
  assert.equal(streetZoneForX(WORLD_W), "warrior");
  for (const [index, zone] of STREET_ZONES.entries()) assert.equal(streetZoneIndex(zone), index);
});
