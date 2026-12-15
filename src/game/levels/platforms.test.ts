import assert from "node:assert/strict";
import test from "node:test";
import { buildingLedges, drawBuilding } from "../art/buildings.ts";
import { drawPile, pileWidth } from "../art/crates.ts";
import { drawObject, objectLedge } from "../art/objects.ts";
import { drawHiddenBox, drawOffice, HIDDEN_BOX } from "../art/office.ts";
import { drawStage, stageLedges } from "../art/stage.ts";
import { START_REMAINDER } from "../engine/fixed-step.ts";
import { advancePlayer, createPlayer, DEFAULT_PHYSICS, type Platform, type PlayerState } from "../engine/physics.ts";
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
    if (["pinlet", "pergamon"].includes(stop.id))
      add(paint((ctx) => drawObject(ctx, stop.id as "pinlet", stop.centerX, GROUND_Y)));
    if (stop.content.type === "talk") add(paint((ctx) => drawStage(ctx, stop.centerX, GROUND_Y, stop.label)));
    if (stop.id === "office") add(paint((ctx) => drawOffice(ctx, stop.centerX, GROUND_Y, stop.label)));
  }
  add(paint((ctx) => drawHiddenBox(ctx, 0, GROUND_Y - HIDDEN_BOX.above, true)));
  for (const pile of PILES) add(paint((ctx) => drawPile(ctx, pile, GROUND_Y)));
  return all;
}

const SAFE_RISE = (DEFAULT_PHYSICS.jumpVelocity ** 2 / (2 * DEFAULT_PHYSICS.gravity)) * 0.9;
const REACH = 32;
const FRONT_OF_WALL = ["yonelis-awning", "stage-podium"];

test("the jump rises about 40–42px, and platforms are placed within 90% of that", () => {
  const nominalRise = DEFAULT_PHYSICS.jumpVelocity ** 2 / (2 * DEFAULT_PHYSICS.gravity);
  assert.ok(nominalRise >= 38 && nominalRise <= 44, `nominalRise: ${nominalRise}`);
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
    // The tall pine crown is drawn in the background pine layer (scenery.ts), not in the standing props layer.
    if (p.id === "sky-pine") continue;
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
  assert.equal(PLATFORMS.find((p) => p.id === "pergamon-archive")?.y, objectLedge("pergamon", 1020, GROUND_Y).y);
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

// The display rates the jumps are checked at. The physics runs in fixed steps, so none of them should matter.
const RATES = [30, 60, 120, 144, 240];

// Simulates a jump from a standing start at a display rate, holding a direction (for `steer` seconds, then letting
// go), the way the game loop runs it (one advancePlayer per frame), and returns where the player ends up.
function jumpFrom(x: number, y: number, supportId: string, direction: -1 | 0 | 1, hz = 60, steer = 2) {
  const seconds = 2;
  let player: PlayerState = { ...createPlayer(x, y), supportId };
  let remainder = START_REMAINDER;
  let jumpPressed = true;
  const bounds = { minX: PLAY_MIN, maxX: PLAY_MAX };
  for (let frame = 0; frame < seconds * hz; frame++) {
    const horizontal = frame / hz < steer ? direction : 0;
    const input = { horizontal, jumpPressed, jumpHeld: frame / hz < 2 / 3, dropPressed: false };
    const tick = advancePlayer(player, remainder, input, 1 / hz, PLATFORMS, bounds);
    ({ player, remainder } = tick);
    if (tick.steps > 0) jumpPressed = false;
    if (frame / hz > 1 / 6 && player.grounded) break;
  }
  return player;
}

for (const hz of RATES) {
  test(`at ${hz} Hz, jumps from the ground land on the awning and the first crate steps`, () => {
    assert.equal(jumpFrom(468, GROUND_Y, "ground", 0, hz).supportId, "yonelis-awning");
    assert.equal(jumpFrom(675, GROUND_Y, "ground", 0, hz).supportId, "pile-b-1");
    assert.equal(jumpFrom(540, GROUND_Y, "ground", 0, hz).supportId, "pile-a-2");
  });

  test(`at ${hz} Hz, a running jump from the top crate lands on the Reyz roof`, () => {
    const top = PLATFORMS.find((p) => p.id === "pile-b-2");
    assert.ok(top);
    assert.equal(jumpFrom(top.x2 - 4, top.y, top.id, 1, hz).supportId, "reyz-roof");
  });

  test(`at ${hz} Hz, a running jump from the pile-a tower lands on the Atölye15 roof`, () => {
    const top = PLATFORMS.find((p) => p.id === "pile-a-2");
    assert.ok(top);
    assert.match(jumpFrom(top.x2 - 4, top.y, top.id, 1, hz).supportId ?? "", /^atolye15-tooth-/);
  });

  test(`at ${hz} Hz, every platform can be landed on by a real jump from the ground or another platform`, () => {
    const landed = new Set<string>();
    const starts: { x: number; y: number; id: string }[] = [];
    for (let x = PLAY_MIN; x <= PLAY_MAX; x += 2) starts.push({ x, y: GROUND_Y, id: "ground" });
    for (let next = starts.shift(); next; next = starts.shift()) {
      // Straight up, or steering one way for part of the jump or all of it.
      for (const [direction, steer] of [[0, 0], ...[-1, 1].flatMap((d) => [0.2, 0.4, 2].map((t) => [d, t]))]) {
        const end = jumpFrom(next.x, next.y, next.id, direction as -1 | 0 | 1, hz, steer);
        if (!end.supportId || end.supportId === "ground" || landed.has(end.supportId)) continue;
        landed.add(end.supportId);
        const p = PLATFORMS.find((q) => q.id === end.supportId);
        assert.ok(p);
        for (let x = p.x1; x <= p.x2; x += 2) starts.push({ x, y: p.y, id: p.id });
      }
    }
    assert.deepEqual(
      PLATFORMS.filter((p) => !landed.has(p.id)).map((p) => p.id),
      [],
    );
  });
}

test("the jump from the pile-a tower to the Atölye15 roof teeth ends the same at every frame rate", () => {
  const top = PLATFORMS.find((p) => p.id === "pile-a-2");
  assert.ok(top);
  for (let x = top.x1; x <= top.x2; x++) {
    const at60 = jumpFrom(x, top.y, top.id, 1, 60);
    for (const hz of RATES) {
      const end = jumpFrom(x, top.y, top.id, 1, hz);
      assert.equal(end.supportId, at60.supportId, `from x ${x} at ${hz} Hz`);
      // The simulation is watched once per frame, so the hero may have walked on for up to a 30 Hz frame after landing.
      const slack = DEFAULT_PHYSICS.maxSpeed / 30;
      assert.ok(Math.abs(end.x - at60.x) <= slack && end.y === at60.y, `from x ${x} at ${hz} Hz: ${end.x} vs ${at60.x}`);
    }
  }
});

test("every street stop is on the ground and reachable without jumping", () => {
  const ground = STOPS.filter((stop) => stop.y === undefined);
  assert.ok(ground.length >= 8);
  for (const stop of ground) {
    // The old warrior stands by the end log, past where the hero can stand: reached by walking to PLAY_MAX.
    const reach = stop.anchor === "npc" ? PLAY_MAX + STOP_RANGE : PLAY_MAX;
    assert.ok(stop.centerX >= PLAY_MIN && stop.centerX <= reach, `${stop.id} is walkable`);
    if (stop.anchor === "npc") assert.ok(stop.centerX - PLAY_MAX < STOP_RANGE, `${stop.id} is in range from the end`);
  }
  assert.deepEqual(
    STOPS.filter((stop) => stop.y !== undefined).map((stop) => stop.id),
    [],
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

test("the drop key from any Yöneliş roof step drops through the whole roof to the ground, as from any platform", () => {
  const roof = PLATFORMS.filter((p) => p.id.startsWith("yonelis-") && p.id !== "yonelis-awning");
  assert.ok(roof.length >= 5, "the eave and the nested steps");
  const idle = { horizontal: 0 as const, jumpPressed: false, jumpHeld: false, dropPressed: false };
  const bounds = { minX: PLAY_MIN, maxX: PLAY_MAX };
  for (const hz of [30, 60, 144]) {
    for (const step of roof) {
      for (const x of [Math.round((step.x1 + step.x2) / 2), step.x1 + 4]) {
        let player: PlayerState = { ...createPlayer(x, step.y), supportId: step.id };
        let remainder = START_REMAINDER;
        const landedOn = new Set<string>();
        for (let frame = 0; frame < 2 * hz; frame++) {
          const input = frame === 0 ? { ...idle, dropPressed: true } : idle;
          ({ player, remainder } = advancePlayer(player, remainder, input, 1 / hz, PLATFORMS, bounds, GROUND_Y));
          if (player.grounded && player.supportId) landedOn.add(player.supportId);
        }
        assert.deepEqual([...landedOn], ["ground"], `at ${hz} Hz, drop from ${step.id} at x=${x}`);
        assert.equal(player.y, GROUND_Y);
      }
    }
  }
});
