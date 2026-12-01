import assert from "node:assert/strict";
import test from "node:test";
import { buildingLedges, drawBuilding } from "../art/buildings.ts";
import { drawPile, pileWidth } from "../art/crates.ts";
import { drawObject, objectLedge } from "../art/objects.ts";
import { drawStage, stageLedges } from "../art/stage.ts";
import { createPlayer, DEFAULT_PHYSICS, type Platform, type PlayerState, stepPlayer } from "../engine/physics.ts";
import { END_START, GROUND_Y, PILES, PLATFORMS, PLAY_MAX, PLAY_MIN, STOP_RANGE, STOPS, WALL_END } from "./outside.ts";

// A canvas stand-in that records which pixels were painted (any color), so the platforms can be checked against
// what is really drawn.
function paint(draw: (ctx: CanvasRenderingContext2D) => void): Set<string> {
  const pixels = new Set<string>();
  const ctx = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pixels.add(`${x + i},${y + j}`);
    },
    drawImage() {},
  };
  const original = globalThis.document;
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) } });
  try {
    draw(ctx as unknown as CanvasRenderingContext2D);
  } finally {
    Object.assign(globalThis, { document: original });
  }
  return pixels;
}

function drawnArt(): Set<string> {
  const all = new Set<string>();
  const add = (set: Set<string>) => {
    for (const p of set) all.add(p);
  };
  for (const stop of STOPS) {
    if (stop.y !== undefined) continue;
    if (["yonelis", "atolye15", "reyz"].includes(stop.id))
      add(paint((ctx) => drawBuilding(ctx, stop.id as "yonelis", stop.centerX, GROUND_Y)));
    if (["pinlet", "ember"].includes(stop.id)) add(paint((ctx) => drawObject(ctx, stop.id as "pinlet", stop.centerX, GROUND_Y)));
    if (stop.content.type === "talk") add(paint((ctx) => drawStage(ctx, stop.centerX, GROUND_Y, stop.label)));
  }
  for (const pile of PILES) add(paint((ctx) => drawPile(ctx, pile, GROUND_Y)));
  return all;
}

const SAFE_RISE = (DEFAULT_PHYSICS.jumpVelocity ** 2 / (2 * DEFAULT_PHYSICS.gravity)) * 0.9;
const REACH = 32;
const FRONT_OF_WALL = ["yonelis-awning", "stage-podium"];

test("the jump rises about 38px, and platforms are placed within 90% of that", () => {
  assert.ok(Math.abs(DEFAULT_PHYSICS.jumpVelocity ** 2 / (2 * DEFAULT_PHYSICS.gravity) - 37.8) < 0.1);
  assert.ok(PLATFORMS.length >= 10);
});

test("platform ids are unique and every platform is above the ground and inside the world", () => {
  assert.equal(new Set(PLATFORMS.map((p) => p.id)).size, PLATFORMS.length);
  for (const p of PLATFORMS) {
    assert.ok(p.y < GROUND_Y, p.id);
    assert.ok(p.x1 < p.x2 && p.x2 - p.x1 >= 8, `${p.id} is wide enough to stand on`);
    assert.ok(p.x1 >= WALL_END && p.x2 <= END_START, p.id);
  }
});

test("every platform sits on top of drawn art: its row is painted and it is the top edge", () => {
  const art = drawnArt();
  for (const p of PLATFORMS) {
    let topEdges = 0;
    for (let x = p.x1; x < p.x2; x++) {
      assert.ok(art.has(`${x},${p.y}`), `${p.id}: nothing drawn at column ${x}, row ${p.y}`);
      if (!art.has(`${x},${p.y - 1}`)) topEdges++;
    }
    // The awning and the podium stand in front of a wall, so it continues above them.
    if (!FRONT_OF_WALL.includes(p.id)) assert.ok(topEdges >= 2, `${p.id}: art continues above it`);
  }
});

test("platform geometry follows the art functions", () => {
  assert.deepEqual(
    PLATFORMS.filter((p) => p.id.startsWith("reyz-")).map((p) => [p.x1, p.x2, p.y]),
    buildingLedges("reyz", 750, GROUND_Y).map((l) => [l.x1, l.x2, l.y]),
  );
  assert.equal(PLATFORMS.find((p) => p.id === "ember-tv")?.y, objectLedge("ember", 1020, GROUND_Y).y);
  assert.equal(PLATFORMS.find((p) => p.id === "stage-deck")?.y, stageLedges(1160, GROUND_Y)[0].y);
});

const gap = (a: Platform, b: Platform) => Math.max(a.x1 - b.x2, b.x1 - a.x2, 0);

test("every platform is reachable by a chain of jumps from the ground or a lower platform", () => {
  const reached = new Set<string>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of PLATFORMS) {
      if (reached.has(p.id)) continue;
      const fromGround = GROUND_Y - p.y <= SAFE_RISE;
      const fromPlatform = PLATFORMS.some((q) => reached.has(q.id) && q.y - p.y <= SAFE_RISE && gap(p, q) <= REACH);
      if (fromGround || fromPlatform) {
        reached.add(p.id);
        grew = true;
      }
    }
  }
  assert.deepEqual(
    PLATFORMS.filter((p) => !reached.has(p.id)).map((p) => p.id),
    [],
  );
});

// Simulates a jump from a standing start, holding a direction, and returns where the player ends up.
function jumpFrom(x: number, y: number, supportId: string, direction: -1 | 0 | 1, seconds = 2) {
  let player: PlayerState = { ...createPlayer(x, y), supportId };
  const bounds = { minX: PLAY_MIN, maxX: PLAY_MAX };
  for (let i = 0; i < seconds * 60; i++) {
    const input = { horizontal: direction, jumpPressed: i === 0, jumpHeld: i < 40, dropPressed: false };
    player = stepPlayer(player, input, 1 / 60, PLATFORMS, bounds);
    if (i > 10 && player.grounded) break;
  }
  return player;
}

test("jumps from the ground land on the awning and the first crate steps", () => {
  assert.equal(jumpFrom(468, GROUND_Y, "ground", 0).supportId, "yonelis-awning");
  assert.equal(jumpFrom(675, GROUND_Y, "ground", 0).supportId, "pile-b-1");
  assert.equal(jumpFrom(540, GROUND_Y, "ground", 0).supportId, "pile-a-2");
});

test("a running jump from the top crate lands on the Reyz roof", () => {
  const top = PLATFORMS.find((p) => p.id === "pile-b-2");
  assert.ok(top);
  assert.equal(jumpFrom(top.x2 - 4, top.y, top.id, 1).supportId, "reyz-roof");
});

test("a running jump from the pile-a tower lands on the Atölye15 roof", () => {
  const top = PLATFORMS.find((p) => p.id === "pile-a-2");
  assert.ok(top);
  assert.match(jumpFrom(top.x2 - 4, top.y, top.id, 1).supportId ?? "", /^atolye15-tooth-/);
});

test("every stop without a height is reachable without jumping; only the note needs a jump", () => {
  const ground = STOPS.filter((stop) => stop.y === undefined);
  assert.ok(ground.length >= 8);
  for (const stop of ground) {
    // The old warrior sits on the end log, past where the hero can stand: reached by walking to PLAY_MAX.
    const reach = stop.anchor === "npc" ? PLAY_MAX + STOP_RANGE : PLAY_MAX;
    assert.ok(stop.centerX >= PLAY_MIN && stop.centerX <= reach, `${stop.id} is walkable`);
    if (stop.anchor === "npc") assert.ok(stop.centerX - PLAY_MAX < STOP_RANGE, `${stop.id} is in range from the end`);
  }
  assert.deepEqual(
    STOPS.filter((stop) => stop.y !== undefined).map((stop) => stop.id),
    ["roof-note"],
  );
});

test("crate piles stay clear of every ground stop's footprint", () => {
  for (const pile of PILES) {
    const left = pile.left;
    const right = pile.left + pileWidth(pile);
    for (const stop of STOPS.filter((s) => s.y === undefined && s.kind !== "bubble")) {
      assert.ok(
        right <= stop.centerX - stop.halfWidth || left >= stop.centerX + stop.halfWidth,
        `${pile.id} overlaps ${stop.id}`,
      );
    }
  }
});
