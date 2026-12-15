export const TELEMETRY_ENDPOINT_PATH = "/api/events";
export const TELEMETRY_MAX_BODY_BYTES = 4096;
export const TELEMETRY_MAX_EVENTS_PER_BATCH = 32;
export const TELEMETRY_MAX_TARGET_LENGTH = 64;
export const TELEMETRY_MAX_META_KEYS = 8;
export const TELEMETRY_MAX_META_BYTES = 256;
export const TELEMETRY_MAX_OFFSET_MS = 86_400_000;

export const TELEMETRY_EVENT_TYPES = [
  "session_start",
  "first_move",
  "zone_reached",
  "scene_enter",
  "stop_open",
  "treat_found",
  "quest_event",
  "miso_event",
  "radio_toggle",
  "desktop_open",
  "desktop_window",
  "desktop_blog_post",
  "desktop_link",
  "session_end",
] as const;

export type TelemetryEventType = (typeof TELEMETRY_EVENT_TYPES)[number];
export type TelemetryMetaValue = string | number | boolean;
export type TelemetryMeta = Record<string, TelemetryMetaValue>;
export type TelemetryEvent = { type: TelemetryEventType; target?: string; meta?: TelemetryMeta; offsetMs?: number };
export type TelemetryBatch = { visitId: string; events: TelemetryEvent[] };
export type TelemetryBatchParseResult = { ok: true; batch: TelemetryBatch } | { ok: false; error: string };

export const STREET_ZONES = ["start", "work", "projects", "talks", "forest", "warrior"] as const;
export type StreetZone = (typeof STREET_ZONES)[number];

const ZONE_INDEX: Readonly<Record<StreetZone, number>> = {
  start: 0,
  work: 1,
  projects: 2,
  talks: 3,
  forest: 4,
  warrior: 5,
};

/** Returns a zone's stable position in STREET_ZONES. */
export function streetZoneIndex(zone: StreetZone): number {
  return ZONE_INDEX[zone];
}

// Boundaries follow outside.ts: work starts at the first job (450), projects at the midpoint
// between Reyz (750) and Pinlet (900), talks at the midpoint between Pergamon (1020) and stage (1160),
// forest begins at FOREST_START (1215), and warrior occupies the approach to WANDERER_X (1576).
const START_WORK_BOUNDARY = (345 + 450) / 2; // signpost START_X / first job
const WORK_PROJECTS_BOUNDARY = (750 + 900) / 2; // last job / first project
const PROJECTS_TALKS_BOUNDARY = (1020 + 1160) / 2; // last project / talks stage
const TALKS_FOREST_BOUNDARY = 1215; // FOREST_START
const FOREST_WARRIOR_BOUNDARY = (TALKS_FOREST_BOUNDARY + 1576) / 2; // forest edge / WANDERER_X

export function streetZoneForX(x: number): StreetZone {
  if (x < START_WORK_BOUNDARY) return "start";
  if (x < WORK_PROJECTS_BOUNDARY) return "work";
  if (x < PROJECTS_TALKS_BOUNDARY) return "projects";
  if (x < TALKS_FOREST_BOUNDARY) return "talks";
  if (x < FOREST_WARRIOR_BOUNDARY) return "forest";
  return "warrior";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function fail(error: string): TelemetryBatchParseResult {
  return { ok: false, error };
}

function utf8ByteLength(value: string): number {
  // TextEncoder is available in browsers and Cloudflare Workers, keeping this module runtime-neutral.
  return new TextEncoder().encode(value).length;
}

export function parseTelemetryBatch(rawBody: string): TelemetryBatchParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(rawBody);
  } catch {
    return fail("Invalid JSON");
  }
  if (!isPlainObject(raw)) return fail("Batch must be a plain object");

  if (typeof raw.visitId !== "string") return fail("visitId must be a string");
  const visitId = raw.visitId.trim();
  if (!/^[a-f0-9-]{8,36}$/i.test(visitId)) return fail("Invalid visitId");
  if (!Array.isArray(raw.events) || raw.events.length === 0) return fail("events must be a non-empty array");
  if (raw.events.length > TELEMETRY_MAX_EVENTS_PER_BATCH) return fail("Too many events");

  const events: TelemetryEvent[] = [];
  for (const item of raw.events) {
    if (!isPlainObject(item)) return fail("Each event must be a plain object");
    if (typeof item.type !== "string" || !(TELEMETRY_EVENT_TYPES as readonly string[]).includes(item.type)) {
      return fail("Unknown event type");
    }

    const event: TelemetryEvent = { type: item.type as TelemetryEventType };
    if (item.target !== undefined) {
      if (
        typeof item.target !== "string" ||
        item.target.length === 0 ||
        item.target.length > TELEMETRY_MAX_TARGET_LENGTH ||
        item.target.trim() !== item.target ||
        !/^[a-z0-9._:/-]+$/i.test(item.target)
      ) {
        return fail("Invalid target");
      }
      event.target = item.target;
    }

    if (item.meta !== undefined) {
      if (!isPlainObject(item.meta)) return fail("meta must be a plain object");
      const keys = Object.keys(item.meta);
      if (keys.length > TELEMETRY_MAX_META_KEYS) return fail("Too many meta keys");
      const meta: TelemetryMeta = {};
      for (const key of keys) {
        if (!/^[a-z0-9_]{1,32}$/i.test(key)) return fail("Invalid meta key");
        const value = item.meta[key];
        if (typeof value === "string") {
          if (value.length > 64) return fail("Meta string is too long");
        } else if (typeof value === "number") {
          if (!Number.isFinite(value)) return fail("Meta number must be finite");
        } else if (typeof value !== "boolean") {
          return fail("Invalid meta value");
        }
        meta[key] = value;
      }
      if (utf8ByteLength(JSON.stringify(meta)) > TELEMETRY_MAX_META_BYTES) return fail("meta is too large");
      event.meta = meta;
    }

    if (item.offsetMs !== undefined) {
      if (
        typeof item.offsetMs !== "number" ||
        !Number.isInteger(item.offsetMs) ||
        item.offsetMs < 0 ||
        item.offsetMs > TELEMETRY_MAX_OFFSET_MS
      ) {
        return fail("Invalid offsetMs");
      }
      event.offsetMs = item.offsetMs;
    }
    events.push(event);
  }

  return { ok: true, batch: { visitId: visitId.toLowerCase(), events } };
}
