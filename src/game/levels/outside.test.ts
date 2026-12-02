import assert from "node:assert/strict";
import test from "node:test";
import { wanderer } from "../../data/forest.ts";
import { jobs } from "../../data/jobs.ts";
import { projects } from "../../data/projects.ts";
import { talks } from "../../data/talks.ts";
import { pileWidth } from "../art/crates.ts";
import { FISHERMAN_X, npcBox } from "../art/npcs.ts";
import { RADIO_W } from "../art/radio.ts";
import { signpostBounds } from "../art/signpost.ts";
import { WANDERER_ANCHOR, WANDERER_W } from "../art/wanderer.ts";
import { nearestInteractable } from "../engine/interaction.ts";
import {
  END_START,
  FOREST_START,
  GROUND_Y,
  HIDDEN_BOX_ID,
  OFFICE_ROOF_ID,
  PILES,
  PINES,
  PLATFORMS,
  PLAY_MAX,
  PLAY_MIN,
  pineSpan,
  RADIO_X,
  SIGN_LEFT,
  SIGN_RIGHT,
  SIGNPOST_X,
  START_X,
  STOP_RANGE,
  STOPS,
  shouldRevealHiddenBox,
  shouldTriggerRoofWarp,
  standingStart,
  startHeightFromSearch,
  startXFromSearch,
  WALL_END,
  WANDERER_X,
  WORLD_W,
} from "./outside.ts";

// Stops on the ground (every street stop is one: none sits on a platform).
const GROUND_STOPS = STOPS.filter((stop) => stop.y === undefined);

test("stops are sorted left to right and have unique ids", () => {
  for (let i = 1; i < STOPS.length; i++) assert.ok(STOPS[i - 1].centerX < STOPS[i].centerX);
  assert.equal(new Set(STOPS.map((stop) => stop.id)).size, STOPS.length);
});

test("stop footprints sit inside the world and do not overlap", () => {
  for (const stop of GROUND_STOPS) {
    assert.ok(stop.centerX - stop.halfWidth >= WALL_END, stop.id);
    // The old warrior stands by the end log, so his footprint reaches past END_START (and is reached from PLAY_MAX).
    if (stop.anchor === "npc") {
      assert.ok(stop.centerX + stop.halfWidth <= WORLD_W - 40, stop.id);
      continue;
    }
    assert.ok(stop.centerX + stop.halfWidth <= END_START, stop.id);
    assert.ok(stop.centerX >= PLAY_MIN && stop.centerX <= PLAY_MAX, `${stop.id} is walkable`);
  }
  for (let i = 1; i < GROUND_STOPS.length; i++) {
    const [a, b] = [GROUND_STOPS[i - 1], GROUND_STOPS[i]];
    assert.ok(a.centerX + a.halfWidth <= b.centerX - b.halfWidth, `${a.id} overlaps ${b.id}`);
  }
});

test("every stop's content exists in src/data", () => {
  const ids = {
    job: jobs.map((j) => j.id),
    project: projects.map((p) => p.id),
    talk: talks.map((t) => t.id),
    wanderer: [wanderer.id],
  } as Record<string, string[]>;
  for (const { content, label } of STOPS) {
    if (content.type === "intro" || content.type === "office" || content.type === "radio") {
      assert.equal(content.id, content.type);
    } else assert.ok(ids[content.type].includes(content.id), `${content.type} ${content.id}`);
    assert.ok(label.length > 0);
  }
  for (const job of jobs) assert.ok(STOPS.some((s) => s.content.type === "job" && s.content.id === job.id));
  for (const project of projects) assert.ok(STOPS.some((s) => s.content.type === "project" && s.content.id === project.id));
});

test("work comes in CV order, then projects, talks and the wanderer in the forest", () => {
  const order = GROUND_STOPS.map((s) => s.content.type);
  assert.deepEqual(order, ["office", "radio", "intro", "job", "job", "job", "project", "project", "talk", "wanderer"]);
  assert.deepEqual(
    GROUND_STOPS.filter((s) => s.content.type === "job").map((s) => s.id),
    jobs.map((j) => j.id),
  );
});

test("street radio sits left of start, outside initial STOP_RANGE, and clear of the fisherman", () => {
  const radio = STOPS.find((s) => s.id === "radio");
  assert.ok(radio);
  assert.equal(radio.kind, "radio");
  assert.equal(RADIO_X, 258);
  assert.ok(Math.abs(START_X - radio.centerX) >= STOP_RANGE, "no E prompt clutters spawn");

  const fishBox = npcBox("fisherman");
  assert.equal(RADIO_X - FISHERMAN_X, 76);
  assert.ok(RADIO_X - FISHERMAN_X >= STOP_RANGE, "radio and fisherman are beyond STOP_RANGE of each other");
  assert.ok(fishBox.right < radio.centerX - radio.halfWidth, "fisherman art clears radio stop footprint");
  assert.ok(fishBox.right < RADIO_X - RADIO_W / 2, "fisherman art clears radio sprite");
});

test("the walkable range keeps clear of the end art, which sits inside the world", () => {
  assert.ok(PLAY_MIN > WALL_END);
  assert.ok(PLAY_MAX < END_START);
  assert.ok(END_START < WORLD_W - 40, "the log and thicket sit inside the world, with the thicket reaching its edge");
});

test("startXFromSearch reads ?x= and clamps it", () => {
  assert.equal(startXFromSearch(""), START_X);
  assert.equal(startXFromSearch("?x=abc"), START_X);
  assert.equal(startXFromSearch("?x="), START_X);
  assert.equal(startXFromSearch("?x=900"), 900);
  assert.equal(startXFromSearch("?x=-50"), PLAY_MIN);
  assert.equal(startXFromSearch("?x=99999"), PLAY_MAX);
});

test("no street stop opens from the Atölye15 roof teeth: they are only platforms", () => {
  const teeth = PLATFORMS.filter((p) => p.id.startsWith("atolye15-tooth-"));
  assert.equal(teeth.length, 3);
  for (const tooth of teeth) {
    for (let x = tooth.x1; x < tooth.x2; x++) {
      const spot = standingStart(x, GROUND_Y - tooth.y);
      assert.equal(spot.supportId, tooth.id);
      assert.equal(
        nearestInteractable(STOPS, x, STOP_RANGE, spot.y, GROUND_Y, spot.supportId),
        undefined,
        `${tooth.id} at x=${x}`,
      );
    }
  }
});

test("startHeightFromSearch reads ?y= as a positive number", () => {
  assert.equal(startHeightFromSearch(""), null);
  assert.equal(startHeightFromSearch("?y=abc"), null);
  assert.equal(startHeightFromSearch("?y="), null);
  assert.equal(startHeightFromSearch("?y=0"), null);
  assert.equal(startHeightFromSearch("?y=0.3"), null);
  assert.equal(startHeightFromSearch("?y=0.5"), 1);
  assert.equal(startHeightFromSearch("?y=-5"), null);
  assert.equal(startHeightFromSearch("?y=73"), 73);
  assert.equal(startHeightFromSearch("?x=700&y=72.6"), 73);
});

test("standingStart puts the player on a platform or the ground, never inside the art", () => {
  assert.deepEqual(standingStart(300, null), { x: 300, y: GROUND_Y, supportId: "ground" });
  // No platform at the signpost: a height there falls back to the ground.
  assert.deepEqual(standingStart(300, 70), { x: 300, y: GROUND_Y, supportId: "ground" });
  const roof = PLATFORMS.find((p) => p.id === "reyz-roof");
  assert.ok(roof);
  assert.deepEqual(standingStart(750, 73), { x: 750, y: roof.y, supportId: "reyz-roof" });
  // The nearest platform in height wins where several overlap in x.
  assert.equal(standingStart(468, 31).supportId, "yonelis-awning");
  assert.equal(standingStart(1160, 9).supportId, "stage-deck");
  assert.equal(standingStart(1180, 100).supportId, "stage-podium");
  for (const x of [PLAY_MIN, 500, 620, 760, 1000, 1160, PLAY_MAX]) {
    for (const h of [1, 20, 40, 60, 80, 500]) {
      const spot = standingStart(x, h);
      assert.ok(spot.y <= GROUND_Y);
      if (spot.supportId !== "ground") assert.equal(PLATFORMS.find((p) => p.id === spot.supportId)?.y, spot.y);
    }
  }
});

test("pines stand clear of every stop footprint, the signpost and the ends", () => {
  const board = signpostBounds(SIGNPOST_X, GROUND_Y, SIGN_RIGHT, SIGN_LEFT);
  const margin = 8;
  for (const pine of PINES) {
    const span = pineSpan(pine);
    for (const stop of GROUND_STOPS) {
      const clear = span.right + margin <= stop.centerX - stop.halfWidth || span.left - margin >= stop.centerX + stop.halfWidth;
      assert.ok(clear, `pine at ${pine.x} overlaps ${stop.id}`);
    }
    assert.ok(span.right + margin <= board.left || span.left - margin >= board.right, `pine at ${pine.x} overlaps the signpost`);
    for (const pile of PILES) {
      assert.ok(
        span.right + margin <= pile.left || span.left - margin >= pile.left + pileWidth(pile),
        `pine at ${pine.x} overlaps ${pile.id}`,
      );
    }
    assert.ok(span.left >= WALL_END && span.right + margin <= END_START);
  }
});

test("the old warrior stands at the end of the walk, in range of the hero at the end of the walk, clear of the stage", () => {
  const stop = STOPS.find((s) => s.id === wanderer.id);
  assert.ok(stop);
  assert.equal(stop.kind, "bubble");
  assert.equal(stop.y, undefined, "reachable on the ground");
  assert.equal(stop.centerX, WANDERER_X);
  assert.equal(stop.anchor, "npc", "his bubble points at him");
  assert.ok(stop.centerX > END_START && stop.centerX < END_START + 60, "past the end of the walk, by the log");
  assert.ok(Math.abs(PLAY_MAX - stop.centerX) < STOP_RANGE, "the hero at PLAY_MAX is in range");
  const left = WANDERER_X - WANDERER_ANCHOR;
  assert.ok(stop.centerX - stop.halfWidth <= left, "his footprint covers the sword");
  assert.ok(stop.centerX + stop.halfWidth >= left + WANDERER_W, "and the shield");
  const stage = GROUND_STOPS.find((s) => s.content.type === "talk");
  assert.ok(stage && stage.centerX + stage.halfWidth <= FOREST_START);
  assert.ok(
    !PLATFORMS.some((p) => p.x1 < stop.centerX + stop.halfWidth && p.x2 > stop.centerX - stop.halfWidth && p.x1 > FOREST_START),
  );
});

test("the old warrior's bubble copy exists and is not shown anywhere but the bubble", () => {
  assert.equal(wanderer.heading, "Old warrior");
  assert.ok(wanderer.lines.length >= 1 && wanderer.lines.every((line) => line.length > 0));
});

test("forest pines are denser than the street's and leave the wanderer and the log clear", () => {
  const forest = PINES.filter((pine) => pine.x > FOREST_START);
  assert.ok(forest.length >= 6);
  const gaps = forest.slice(1).map((pine, i) => pine.x - forest[i].x);
  assert.ok(Math.min(...gaps) <= 40, "tight trunks");
  for (const pine of forest) {
    const span = pineSpan(pine);
    const stop = STOPS.find((s) => s.id === wanderer.id);
    assert.ok(stop);
    assert.ok(
      span.right + 8 <= stop.centerX - stop.halfWidth || span.left - 8 >= stop.centerX + stop.halfWidth,
      `pine ${pine.x} on the old warrior`,
    );
    assert.ok(span.right + 8 <= END_START, `pine ${pine.x} reaches the log`);
  }
});

test("hidden box reveals when jumped over or landed on, and roof warp requires jumping left at the roof edge", () => {
  const box = PLATFORMS.find((p) => p.id === HIDDEN_BOX_ID);
  const roof = PLATFORMS.find((p) => p.id === OFFICE_ROOF_ID);
  assert.ok(box && roof);
  const boxCenter = Math.round((box.x1 + box.x2) / 2);
  // Walking underneath does not reveal the box.
  assert.equal(shouldRevealHiddenBox({ x: boxCenter, y: GROUND_Y }, box), false);
  // Rising above or landing on the box reveals it.
  assert.equal(shouldRevealHiddenBox({ x: boxCenter, y: box.y }, box), true);
  assert.equal(shouldRevealHiddenBox({ x: boxCenter, y: box.y - 6 }, box), true);
  // Jumping elsewhere does not reveal it.
  assert.equal(shouldRevealHiddenBox({ x: box.x2 + 20, y: box.y - 6 }, box), false);

  // Walking to the left edge on the roof does NOT trigger the warp.
  assert.equal(shouldTriggerRoofWarp({ x: PLAY_MIN, y: roof.y, vx: -40, grounded: true }, -1, roof.y), false);
  // Jumping from the ground at the left edge never gets high enough to trigger the warp.
  assert.equal(shouldTriggerRoofWarp({ x: PLAY_MIN, y: GROUND_Y - 41, vx: -40, grounded: false }, -1, roof.y), false);
  // Jumping right from the roof edge does NOT trigger the warp.
  assert.equal(shouldTriggerRoofWarp({ x: PLAY_MIN, y: roof.y - 6, vx: 40, grounded: false }, 1, roof.y), false);
  // Jumping left at the left edge of the office roof DOES trigger the warp.
  assert.equal(shouldTriggerRoofWarp({ x: PLAY_MIN, y: roof.y - 6, vx: -40, grounded: false }, -1, roof.y), true);
});
