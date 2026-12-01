import assert from "node:assert/strict";
import test from "node:test";

import { clearControlIntent, createPlayer, type PhysicsInput, type Platform, type PlayerState, stepPlayer } from "./physics.ts";

const idle: PhysicsInput = { horizontal: 0, jumpPressed: false, jumpHeld: false, dropPressed: false };
const right: PhysicsInput = { ...idle, horizontal: 1 };
// A 664 px wide world, feet inside it.
const BOUNDS = { minX: 3, maxX: 661 };
const platforms: Platform[] = [
  { id: "ledge", x1: 150, x2: 196, y: 190 },
  { id: "lower", x1: 150, x2: 196, y: 205 },
];

test("ground movement accelerates to ninety pixels per second", () => {
  let player = createPlayer(100, 214);
  player = stepPlayer(player, right, 0.05, [], BOUNDS);
  assert.equal(player.vx, 26);

  for (let i = 0; i < 20; i++) player = stepPlayer(player, right, 0.05, [], BOUNDS);
  assert.equal(player.vx, 90);
});

test("ground movement brakes promptly when horizontal input cancels", () => {
  const moving = { ...createPlayer(100, 214), vx: 90 };
  const stopped = stepPlayer(moving, idle, 0.05, [], BOUNDS);
  assert.equal(stopped.vx, 55);
});

test("airborne movement preserves momentum when no direction is held", () => {
  const airborne = {
    ...createPlayer(100, 214),
    y: 180,
    vx: 72,
    vy: 0,
    grounded: false,
    supportId: null,
    coyoteRemaining: 0,
  };
  assert.equal(stepPlayer(airborne, idle, 0.05, [], BOUNDS).vx, 72);
});

test("player feet stay inside horizontal world bounds", () => {
  const rightEdge = stepPlayer({ ...createPlayer(660, 214), vx: 90 }, right, 0.05, [], BOUNDS);
  const leftEdge = stepPlayer({ ...createPlayer(4, 214), vx: -90 }, { ...idle, horizontal: -1 }, 0.05, [], BOUNDS);
  assert.equal(rightEdge.x, 661);
  assert.equal(leftEdge.x, 3);
});

test("x is clamped to exactly the given bounds on both sides", () => {
  const bounds = { minX: 40, maxX: 900 };
  const fast = { ...createPlayer(899, 214), vx: 90 };
  assert.equal(stepPlayer(fast, right, 0.05, [], bounds).x, 900);
  assert.equal(stepPlayer({ ...fast, x: 41, vx: -90 }, { ...idle, horizontal: -1 }, 0.05, [], bounds).x, 40);
});

test("holding into a world bound leaves no speed, so the hero stands and turns around at once", () => {
  const left: PhysicsInput = { ...idle, horizontal: -1 };
  for (const dt of [1 / 30, 1 / 60, 1 / 120, 1 / 240]) {
    let player = createPlayer(650, 214);
    for (let t = 0; t < 1; t += dt) player = stepPlayer(player, right, dt, [], BOUNDS);
    assert.equal(player.x, 661);
    assert.equal(player.vx, 0, `vx at the right bound, dt ${dt}`);
    const turned = stepPlayer(player, left, dt, [], BOUNDS);
    assert.ok(turned.vx < 0 && turned.x < 661, `turns at once, dt ${dt}`);

    player = createPlayer(14, 214);
    for (let t = 0; t < 1; t += dt) player = stepPlayer(player, left, dt, [], BOUNDS);
    assert.equal(player.x, 3);
    assert.equal(player.vx, 0, `vx at the left bound, dt ${dt}`);
    assert.ok(stepPlayer(player, right, dt, [], BOUNDS).x > 3);
  }
});

test("speed along a bound is only lost when moving into it, also in the air", () => {
  const leaving = stepPlayer({ ...createPlayer(661, 214), vx: -40 }, idle, 1 / 60, [], BOUNDS);
  assert.ok(leaving.vx < 0 && leaving.x < 661);
  const airborne = { ...createPlayer(661, 214), y: 180, vx: 72, grounded: false, supportId: null, coyoteRemaining: 0 };
  assert.equal(stepPlayer(airborne, right, 1 / 60, [], BOUNDS).vx, 0);
});

test("grounded and coyote jumps start with the configured velocity", () => {
  const grounded = stepPlayer(createPlayer(100, 214), { ...idle, jumpPressed: true, jumpHeld: true }, 0.016, [], BOUNDS);
  assert.equal(grounded.vy, -165);
  assert.equal(grounded.grounded, false);

  const coyote = stepPlayer(
    { ...createPlayer(100, 214), y: 200, grounded: false, supportId: null, coyoteRemaining: 0.05 },
    { ...idle, jumpPressed: true, jumpHeld: true },
    0.016,
    [],
    BOUNDS,
  );
  assert.equal(coyote.vy, -165);
});

test("releasing jump early cuts upward velocity only once", () => {
  const rising = { ...createPlayer(100, 214), y: 190, vy: -100, grounded: false, supportId: null, coyoteRemaining: 0 };
  const cut = stepPlayer(rising, idle, 0, [], BOUNDS);
  assert.ok(Math.abs(cut.vy + 55) < 1e-9);
  assert.equal(cut.jumpCutApplied, true);
  assert.ok(Math.abs(stepPlayer(cut, idle, 0, [], BOUNDS).vy + 55) < 1e-9);
});

test("jump input buffered before landing fires on the landing frame", () => {
  const falling = {
    ...createPlayer(100, 214),
    y: 212,
    vy: 100,
    grounded: false,
    supportId: null,
    coyoteRemaining: 0,
  };
  const bounced = stepPlayer(falling, { ...idle, jumpPressed: true, jumpHeld: true }, 0.02, [], BOUNDS);
  assert.equal(bounced.y, 214);
  assert.equal(bounced.vy, -165);
  assert.equal(bounced.grounded, false);
});

test("one way platforms pass ascent and catch a descending crossing", () => {
  const ascending = {
    ...createPlayer(170, 214),
    y: 195,
    vy: -100,
    grounded: false,
    supportId: null,
    coyoteRemaining: 0,
    jumpCutApplied: true,
  };
  const passed = stepPlayer(ascending, { ...idle, jumpHeld: true }, 0.05, platforms, BOUNDS);
  assert.ok(passed.y < 195);
  assert.equal(passed.grounded, false);

  const falling = { ...ascending, y: 188, vy: 50 };
  const landed = stepPlayer(falling, idle, 0.05, platforms, BOUNDS);
  assert.equal(landed.y, 190);
  assert.equal(landed.vy, 0);
  assert.equal(landed.grounded, true);
  assert.equal(landed.supportId, "ledge");
});

test("platform edges require actual foot box overlap", () => {
  const falling = {
    ...createPlayer(147, 214),
    y: 188,
    vy: 50,
    grounded: false,
    supportId: null,
    coyoteRemaining: 0,
  };
  assert.equal(stepPlayer(falling, idle, 0.05, platforms, BOUNDS).grounded, false);
});

test("drop input clears jump buffer and falls through to a lower platform", () => {
  let player: PlayerState = {
    ...createPlayer(170, 190),
    supportId: "ledge",
    jumpBufferRemaining: 0.1,
  };
  player = stepPlayer(player, { ...idle, dropPressed: true }, 0.016, platforms, BOUNDS);
  assert.equal(player.grounded, false);
  assert.equal(player.jumpBufferRemaining, 0);
  assert.equal(player.dropRemaining, 0.16);
  assert.ok(player.y > 190);

  for (let i = 0; i < 8 && !player.grounded; i++) player = stepPlayer(player, idle, 0.05, platforms, BOUNDS);
  assert.equal(player.grounded, true);
  assert.equal(player.supportId, "lower");
  assert.equal(player.y, 205);
});

test("drop input cannot pass through the main ground", () => {
  const player = stepPlayer(createPlayer(100, 214), { ...idle, dropPressed: true }, 0.016, platforms, BOUNDS);
  assert.equal(player.y, 214);
  assert.equal(player.grounded, true);
  assert.equal(player.supportId, "ground");
});

test("suspended frames clamp before crossing a one way platform", () => {
  const falling = {
    ...createPlayer(170, 214),
    y: 188,
    vy: 50,
    grounded: false,
    supportId: null,
    coyoteRemaining: 0,
  };
  const landed = stepPlayer(falling, idle, 2, platforms, BOUNDS);
  assert.equal(landed.y, 190);
  assert.equal(landed.supportId, "ledge");
});

test("a level's own ground line stops the fall", () => {
  const falling = { ...createPlayer(100, 200), y: 178, vy: 100, grounded: false, supportId: null, coyoteRemaining: 0 };
  const landed = stepPlayer(falling, idle, 2, [], BOUNDS, 180);
  assert.equal(landed.y, 180);
  assert.equal(landed.grounded, true);
  assert.equal(landed.supportId, "ground");
  // Without it the default floor (214) still applies.
  let fell: PlayerState = falling;
  for (let i = 0; i < 20; i++) fell = stepPlayer(fell, idle, 0.05, [], BOUNDS);
  assert.equal(fell.y, 214);
});

test("clearControlIntent removes held keys and buffered jump without moving the player", () => {
  const keys = new Set(["d", "w"]);
  const player = { ...createPlayer(100, 214), vx: 42, jumpBufferRemaining: 0.1 };
  const cleared = clearControlIntent(keys, player);
  assert.deepEqual([...keys], []);
  assert.equal(cleared.x, 100);
  assert.equal(cleared.y, 214);
  assert.equal(cleared.vx, 42);
  assert.equal(cleared.jumpBufferRemaining, 0);
});
