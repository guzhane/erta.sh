import assert from "node:assert/strict";
import test from "node:test";
import { jobs } from "../../data/jobs.ts";
import { projects } from "../../data/projects.ts";
import { talks } from "../../data/talks.ts";
import { PLAY_MAX, PLAY_MIN, ROCKS_START, SHORE_X, START_X, STOPS, startXFromSearch, WALL_END, WORLD_W } from "./outside.ts";

test("stops are sorted left to right and have unique ids", () => {
  for (let i = 1; i < STOPS.length; i++) assert.ok(STOPS[i - 1].centerX < STOPS[i].centerX);
  assert.equal(new Set(STOPS.map((stop) => stop.id)).size, STOPS.length);
});

test("stop footprints sit inside the world and do not overlap", () => {
  for (const stop of STOPS) {
    assert.ok(stop.centerX - stop.halfWidth >= WALL_END, stop.id);
    assert.ok(stop.centerX + stop.halfWidth <= ROCKS_START, stop.id);
    assert.ok(stop.centerX >= PLAY_MIN && stop.centerX <= PLAY_MAX, `${stop.id} is walkable`);
  }
  for (let i = 1; i < STOPS.length; i++) {
    const [a, b] = [STOPS[i - 1], STOPS[i]];
    assert.ok(a.centerX + a.halfWidth <= b.centerX - b.halfWidth, `${a.id} overlaps ${b.id}`);
  }
});

test("every stop's content exists in src/data", () => {
  const ids = { job: jobs.map((j) => j.id), project: projects.map((p) => p.id), talk: talks.map((t) => t.id) } as Record<
    string,
    string[]
  >;
  for (const { content, label } of STOPS) {
    if (content.type === "intro" || content.type === "office") assert.equal(content.id, content.type);
    else assert.ok(ids[content.type].includes(content.id), `${content.type} ${content.id}`);
    assert.ok(label.length > 0);
  }
  for (const job of jobs) assert.ok(STOPS.some((s) => s.content.type === "job" && s.content.id === job.id));
  for (const project of projects) assert.ok(STOPS.some((s) => s.content.type === "project" && s.content.id === project.id));
});

test("work comes in CV order, then projects, then talks", () => {
  const order = STOPS.map((s) => s.content.type);
  assert.deepEqual(order, ["office", "intro", "job", "job", "job", "project", "project", "talk"]);
  assert.deepEqual(
    STOPS.filter((s) => s.content.type === "job").map((s) => s.id),
    jobs.map((j) => j.id),
  );
});

test("the walkable range keeps clear of the end art, which sits inside the world", () => {
  assert.ok(PLAY_MIN > WALL_END);
  assert.ok(PLAY_MAX < ROCKS_START);
  assert.ok(ROCKS_START < SHORE_X && SHORE_X < WORLD_W - 20, "open water past the bank");
});

test("startXFromSearch reads ?x= and clamps it", () => {
  assert.equal(startXFromSearch(""), START_X);
  assert.equal(startXFromSearch("?x=abc"), START_X);
  assert.equal(startXFromSearch("?x="), START_X);
  assert.equal(startXFromSearch("?x=900"), 900);
  assert.equal(startXFromSearch("?x=-50"), PLAY_MIN);
  assert.equal(startXFromSearch("?x=99999"), PLAY_MAX);
});
