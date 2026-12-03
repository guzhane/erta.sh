import assert from "node:assert/strict";
import test from "node:test";
import { parseTelemetryBatch } from "../lib/telemetry-schema.ts";
import { createTelemetry, shouldDisableTelemetry } from "./telemetry.ts";

test("disables local, webdriver, and screenshot telemetry only", () => {
  for (const hostname of ["localhost", "127.0.0.1", "[::1]", ""]) assert.equal(shouldDisableTelemetry({ hostname }), true);
  assert.equal(shouldDisableTelemetry({ hostname: "erta.sh" }, { webdriver: true }), true);
  for (const search of ["?x=2", "?y=4", "?miso=mock"])
    assert.equal(shouldDisableTelemetry({ hostname: "erta.sh", search }), true);
  assert.equal(shouldDisableTelemetry({ hostname: "erta.sh", search: "" }, { webdriver: false }), false);
});

test("deduplicates visit milestones and emits schema-valid batches", () => {
  const bodies: string[] = [];
  const time = 1_000;
  const telemetry = createTelemetry({
    initialScene: "outside",
    now: () => time,
    randomId: () => "12345678-1234-1234-1234-123456789abc",
    send: (body) => bodies.push(body),
  });
  telemetry.trackFirstMove("right");
  telemetry.trackFirstMove("jump");
  telemetry.trackStreetX(460);
  telemetry.trackStreetX(470);
  telemetry.trackScene("office");
  telemetry.trackScene("office");
  telemetry.trackStopOpen("reys");
  telemetry.trackStopOpen("reys");
  telemetry.trackTreatFound("fish-1");
  telemetry.trackTreatFound("fish-1");
  telemetry.trackQuest("fisherman");
  telemetry.trackQuest("fisherman");
  telemetry.trackDesktopWindow("blog");
  telemetry.trackDesktopWindow("blog");
  telemetry.trackMiso("wake_empty");
  telemetry.trackMiso("wake_empty");
  telemetry.trackRadio(true);
  telemetry.trackRadio(true);
  telemetry.trackDesktopOpen();
  telemetry.trackDesktopOpen();
  telemetry.trackDesktopBlogPost("hello-world");
  telemetry.trackDesktopLink("rss");
  telemetry.flush();
  const parsed = parseTelemetryBatch(bodies.join(""));
  // flush may create multiple bodies; validate each independently.
  assert.ok(bodies.length > 0);
  for (const body of bodies) assert.equal(parseTelemetryBatch(body).ok, true);
  assert.equal(parsed.ok, false); // concatenated batches are not one JSON object
  const types = bodies.flatMap((body) => {
    const result = parseTelemetryBatch(body);
    return result.ok ? result.batch.events.map((event) => `${event.type}:${event.target ?? ""}`) : [];
  });
  assert.equal(types.filter((item) => item.startsWith("first_move:")).length, 1);
  assert.equal(types.filter((item) => item.startsWith("zone_reached:work")).length, 1);
  assert.equal(types.filter((item) => item.startsWith("scene_enter:office")).length, 1);
  assert.equal(types.filter((item) => item.startsWith("stop_open:reys")).length, 1);
  assert.equal(types.filter((item) => item.startsWith("treat_found:fish-1")).length, 1);
  assert.equal(types.filter((item) => item.startsWith("quest_event:fisherman")).length, 1);
  assert.equal(types.filter((item) => item.startsWith("desktop_window:blog")).length, 1);
});

test("auto flushes at twelve and sends one accurate session end", () => {
  const bodies: string[] = [];
  let time = 2_000;
  const telemetry = createTelemetry({
    initialScene: "outside",
    input: "keyboard",
    viewport: "mobile",
    now: () => time,
    randomId: () => "12345678-1234-1234-1234-123456789abc",
    send: (body) => bodies.push(body),
  });
  telemetry.trackStreetX(1600);
  telemetry.trackScene("office");
  telemetry.trackTreatFound("a");
  telemetry.trackTreatFound("b");
  for (let i = 0; i < 10; i++) telemetry.trackMiso("ask_sent", { n: i });
  assert.equal(bodies.length, 1);
  time = 12_000;
  telemetry.flush(true);
  telemetry.flush(true);
  assert.equal(bodies.length, 2);
  const events = bodies.flatMap((body) => {
    const result = parseTelemetryBatch(body);
    assert.equal(result.ok, true);
    return result.ok ? result.batch.events : [];
  });
  const ends = events.filter((event) => event.type === "session_end");
  assert.equal(ends.length, 1);
  assert.deepEqual(ends[0]?.meta, {
    duration_s: 10,
    max_x: 1600,
    max_zone: "warrior",
    input: "keyboard",
    viewport: "mobile",
    treats_found: 2,
    scenes_visited: "office,outside",
  });
});
