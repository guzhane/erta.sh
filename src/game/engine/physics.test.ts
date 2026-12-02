import assert from "node:assert/strict";
import test from "node:test";

import { FIXED_STEP, START_REMAINDER } from "./fixed-step.ts";
import { cameraForPlayer } from "./movement.ts";
import {
  advancePlayer,
  clearControlIntent,
  createPlayer,
  DEFAULT_PHYSICS,
  interpolatedPosition,
  type PhysicsInput,
  type Platform,
  type PlayerState,
  STEP_HEIGHT,
  stepPlayer,
} from "./physics.ts";

const idle: PhysicsInput = { horizontal: 0, jumpPressed: false, jumpHeld: false, dropPressed: false };
const right: PhysicsInput = { ...idle, horizontal: 1 };
// A 664 px wide world, feet inside it.
const BOUNDS = { minX: 3, maxX: 661 };
const platforms: Platform[] = [
  { id: "ledge", x1: 150, x2: 196, y: 190 },
  { id: "lower", x1: 150, x2: 196, y: 205 },
];

test("ground movement accelerates to max speed and reverses snappily", () => {
  let player = createPlayer(100, 214);
  player = stepPlayer(player, right, 0.05, [], BOUNDS);
  assert.equal(player.vx, DEFAULT_PHYSICS.groundAcceleration * 0.05);

  for (let i = 0; i < 10; i++) player = stepPlayer(player, right, 0.05, [], BOUNDS);
  assert.equal(player.vx, DEFAULT_PHYSICS.maxSpeed);

  // Turning around brakes faster than accelerating from rest.
  const turning = stepPlayer(player, { ...idle, horizontal: -1 }, 0.05, [], BOUNDS);
  assert.equal(turning.vx, DEFAULT_PHYSICS.maxSpeed - DEFAULT_PHYSICS.groundTurnAcceleration * 0.05);
});

test("ground movement brakes promptly when horizontal input cancels", () => {
  const moving = { ...createPlayer(100, 214), vx: DEFAULT_PHYSICS.maxSpeed };
  const stopped = stepPlayer(moving, idle, 0.05, [], BOUNDS);
  assert.equal(stopped.vx, DEFAULT_PHYSICS.maxSpeed - DEFAULT_PHYSICS.groundDeceleration * 0.05);
});

test("airborne movement gently brakes when no direction is held and steers crisply when held", () => {
  const airborne = {
    ...createPlayer(100, 214),
    y: 180,
    vx: 72,
    vy: 80,
    grounded: false,
    supportId: null,
    coyoteRemaining: 0,
  };
  const coasting = stepPlayer(airborne, idle, 0.05, [], BOUNDS);
  assert.equal(coasting.vx, 72 - DEFAULT_PHYSICS.airDeceleration * 0.05);

  const reversing = stepPlayer(airborne, { ...idle, horizontal: -1 }, 0.05, [], BOUNDS);
  assert.equal(reversing.vx, 72 - DEFAULT_PHYSICS.airTurnAcceleration * 0.05);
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
  assert.equal(grounded.vy, DEFAULT_PHYSICS.jumpVelocity);
  assert.equal(grounded.grounded, false);

  const coyote = stepPlayer(
    { ...createPlayer(100, 214), y: 200, grounded: false, supportId: null, coyoteRemaining: 0.05 },
    { ...idle, jumpPressed: true, jumpHeld: true },
    0.016,
    [],
    BOUNDS,
  );
  assert.equal(coyote.vy, DEFAULT_PHYSICS.jumpVelocity);
});

test("releasing jump early increases upward gravity for smooth variable jump height", () => {
  const rising = { ...createPlayer(100, 214), y: 190, vy: -150, grounded: false, supportId: null, coyoteRemaining: 0 };
  const held = stepPlayer(rising, { ...idle, jumpHeld: true }, FIXED_STEP, [], BOUNDS);
  const released = stepPlayer(rising, idle, FIXED_STEP, [], BOUNDS);
  assert.ok(released.vy > held.vy, "releasing jump pulls vy down faster than holding");
  assert.ok(
    Math.abs(released.vy - (-150 + DEFAULT_PHYSICS.gravity * DEFAULT_PHYSICS.jumpReleaseGravityMultiplier * FIXED_STEP)) < 1e-9,
  );
});

test("gravity is heavier when falling and lighter near the jump apex", () => {
  const dt = FIXED_STEP;
  const rising = { ...createPlayer(100, 214), y: 180, vy: -120, grounded: false, supportId: null, coyoteRemaining: 0 };
  const apex = { ...rising, vy: -10 };
  const falling = { ...rising, vy: 120 };

  const dRise = stepPlayer(rising, { ...idle, jumpHeld: true }, dt, [], BOUNDS).vy - rising.vy;
  const dApex = stepPlayer(apex, { ...idle, jumpHeld: true }, dt, [], BOUNDS).vy - apex.vy;
  const dFall = stepPlayer(falling, idle, dt, [], BOUNDS).vy - falling.vy;
  assert.ok(dApex < dRise, `apex delta (${dApex}) < rise delta (${dRise})`);
  assert.ok(dFall > dRise, `fall delta (${dFall}) > rise delta (${dRise})`);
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
  assert.equal(bounced.vy, DEFAULT_PHYSICS.jumpVelocity);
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
    ...createPlayer(150 - DEFAULT_PHYSICS.footHalfWidth, 214),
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
  assert.equal(player.dropRemaining, DEFAULT_PHYSICS.dropTime);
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

// The loop as main.ts runs it: one advancePlayer per display frame, and a press is kept until a step has used it.
// Stops at the first landing after take-off.
function play(hz: number, seconds: number, input: (frame: number) => PhysicsInput, from = createPlayer(100, 214)) {
  let player = from;
  let remainder = START_REMAINDER;
  let jumpPressed = false;
  let peak = 0;
  let flown = false;
  for (let frame = 0; frame < Math.round(seconds * hz); frame++) {
    const sampled = input(frame);
    jumpPressed ||= sampled.jumpPressed;
    const tick = advancePlayer(player, remainder, { ...sampled, jumpPressed }, 1 / hz, [], { minX: 0, maxX: 5000 });
    ({ player, remainder } = tick);
    if (tick.steps > 0) jumpPressed = false;
    peak = Math.max(peak, 214 - player.y);
    flown ||= !player.grounded;
    if (flown && player.grounded) break;
  }
  return { player, peak };
}

const RATES = [30, 60, 120, 144, 240];

test("a held jump peaks at the same height, within a pixel, at every frame rate", () => {
  const peaks = RATES.map((hz) => play(hz, 1.5, (frame) => ({ ...idle, jumpPressed: frame === 0, jumpHeld: true })).peak);
  for (const [i, peak] of peaks.entries()) assert.ok(peak > 40 && peak < 44, `${RATES[i]} Hz: ${peak}`);
  assert.ok(Math.max(...peaks) - Math.min(...peaks) < 0.1, `${peaks}`);
});

test("a tap jump peaks at the same height, within a pixel, at every frame rate, well below a held jump", () => {
  const held = play(60, 1.5, (frame) => ({ ...idle, jumpPressed: frame === 0, jumpHeld: true })).peak;
  const peaks = RATES.map((hz) => play(hz, 1.5, (frame) => ({ ...idle, jumpPressed: frame === 0 })).peak);
  for (const [i, peak] of peaks.entries()) assert.ok(peak >= 16 && peak < held * 0.5, `${RATES[i]} Hz: ${peak}`);
  assert.ok(Math.max(...peaks) - Math.min(...peaks) < 0.1, `${peaks}`);
});

test("walking and a running jump cover the same ground at every frame rate", () => {
  const walked60 = play(60, 1, () => right).player.x - 100;
  const running60 = { ...createPlayer(100, 214), vx: DEFAULT_PHYSICS.maxSpeed };
  const jumped60 = play(60, 1.5, (frame) => ({ ...right, jumpPressed: frame === 0, jumpHeld: true }), running60).player.x - 100;
  assert.ok(walked60 > 90 && jumped60 > 60);

  for (const hz of RATES) {
    const walked = play(hz, 1, () => right).player.x - 100;
    assert.ok(Math.abs(walked - walked60) < 0.5, `${hz} Hz walked ${walked}`);

    const running = { ...createPlayer(100, 214), vx: DEFAULT_PHYSICS.maxSpeed };
    const landed = play(hz, 1.5, (frame) => ({ ...right, jumpPressed: frame === 0, jumpHeld: true }), running).player;
    assert.equal(landed.grounded, true);
    assert.ok(Math.abs(landed.x - 100 - jumped60) < 0.5, `${hz} Hz jumped ${landed.x - 100}`);
  }
});

test("advancePlayer gives a press to the first step only", () => {
  const airborne = { ...createPlayer(100, 214), y: 100, grounded: false, supportId: null, coyoteRemaining: 0 };
  const pressed = { ...idle, jumpPressed: true, jumpHeld: true };
  const tick = advancePlayer(airborne, START_REMAINDER, pressed, 1 / 30, [], BOUNDS);
  assert.equal(tick.steps, 4);
  assert.ok(Math.abs(tick.player.jumpBufferRemaining - (DEFAULT_PHYSICS.jumpBufferTime - 3 * FIXED_STEP)) < 1e-12);
});

test("advancePlayer reports a frame without a step, so the caller keeps the press for the next one", () => {
  const pressed = { ...idle, jumpPressed: true, jumpHeld: true };
  const none = advancePlayer(createPlayer(100, 214), 0, pressed, 1 / 240, [], BOUNDS);
  assert.equal(none.steps, 0);
  assert.equal(none.player.grounded, true);
  const next = advancePlayer(none.player, none.remainder, pressed, 1 / 240, [], BOUNDS);
  assert.equal(next.steps, 1);
  assert.equal(next.player.vy, DEFAULT_PHYSICS.jumpVelocity);
});

test("advancePlayer moves a paused tab forward by fifty milliseconds at most", () => {
  const moving = { ...createPlayer(100, 214), vx: DEFAULT_PHYSICS.maxSpeed };
  const tick = advancePlayer(moving, START_REMAINDER, right, 30, [], BOUNDS);
  assert.equal(tick.steps, 6);
  assert.ok(Math.abs(tick.player.x - (100 + DEFAULT_PHYSICS.maxSpeed * 0.05)) < 1e-9);
});

test("stairs: platforms up to STEP_HEIGHT rows apart are walked up and down without leaving the ground", () => {
  // Three nested steps like the Yöneliş roof, each wider and 3 rows lower than the last.
  const stairs: Platform[] = [
    { id: "top", x1: 100, x2: 110, y: 100 },
    { id: "mid", x1: 90, x2: 120, y: 100 + STEP_HEIGHT },
    { id: "low", x1: 80, x2: 130, y: 100 + 2 * STEP_HEIGHT },
  ];
  let player: PlayerState = { ...createPlayer(84, 100 + 2 * STEP_HEIGHT), supportId: "low" };
  const seen = new Set<string | null>();
  // Walk right, over the top and down the other side.
  for (let i = 0; i < 400 && player.x < 124; i++) {
    player = stepPlayer(player, right, FIXED_STEP, stairs, BOUNDS);
    assert.ok(player.grounded, "never airborne on the way up or down");
    seen.add(player.supportId);
  }
  assert.ok(player.x >= 124);
  assert.deepEqual([...seen], ["low", "mid", "top"]);
  assert.equal(player.supportId, "low");
  assert.equal(player.y, 100 + 2 * STEP_HEIGHT);
});

test("stairs: a drop from any step falls through the whole stair stack to the next platform below it", () => {
  const stairs: Platform[] = [
    { id: "top", x1: 100, x2: 110, y: 100 },
    { id: "mid", x1: 90, x2: 120, y: 100 + STEP_HEIGHT },
    { id: "low", x1: 80, x2: 130, y: 100 + 2 * STEP_HEIGHT },
    { id: "below", x1: 80, x2: 130, y: 140 },
  ];
  for (const start of ["top", "mid", "low"]) {
    const from = stairs.find((p) => p.id === start) as Platform;
    let player: PlayerState = { ...createPlayer(105, from.y), supportId: start };
    player = stepPlayer(player, { ...idle, dropPressed: true }, FIXED_STEP, stairs, BOUNDS);
    for (let i = 0; i < 240 && !player.grounded; i++) player = stepPlayer(player, idle, FIXED_STEP, stairs, BOUNDS);
    assert.equal(player.supportId, "below", `drop from ${start}`);
    assert.equal(player.dropThroughY, null);
    // Standing still afterwards stays put: no stepping back up.
    for (let i = 0; i < 30; i++) player = stepPlayer(player, idle, FIXED_STEP, stairs, BOUNDS);
    assert.equal(player.supportId, "below");
  }
});

test("stairs: a platform more than STEP_HEIGHT rows up is not stepped onto, and one further down is a fall", () => {
  const steep: Platform[] = [
    { id: "high", x1: 100, x2: 110, y: 100 },
    { id: "low", x1: 80, x2: 130, y: 100 + STEP_HEIGHT + 1 },
  ];
  let player: PlayerState = { ...createPlayer(90, 100 + STEP_HEIGHT + 1), supportId: "low" };
  for (let i = 0; i < 30; i++) player = stepPlayer(player, right, FIXED_STEP, steep, BOUNDS);
  assert.equal(player.supportId, "low");
  player = { ...createPlayer(108, 100), supportId: "high" };
  player = stepPlayer({ ...player, vx: DEFAULT_PHYSICS.maxSpeed }, right, FIXED_STEP, steep, BOUNDS);
  for (let i = 0; i < 10 && player.grounded; i++) player = stepPlayer(player, right, FIXED_STEP, steep, BOUNDS);
  assert.equal(player.grounded, false);
});

test("advancePlayer reports jump, drop, landing, coyote jump and buffered bounce events", () => {
  const groundJump = advancePlayer(
    createPlayer(100, 214),
    START_REMAINDER,
    { ...idle, jumpPressed: true, jumpHeld: true },
    FIXED_STEP,
    [],
    BOUNDS,
  );
  assert.deepEqual(groundJump.events, { jumped: true, dropped: false, landedSpeed: 0 });

  const coyoteJump = advancePlayer(
    { ...createPlayer(100, 214), y: 200, grounded: false, supportId: null, coyoteRemaining: 0.05 },
    START_REMAINDER,
    { ...idle, jumpPressed: true, jumpHeld: true },
    FIXED_STEP,
    [],
    BOUNDS,
  );
  assert.deepEqual(coyoteJump.events, { jumped: true, dropped: false, landedSpeed: 0 });

  const dropOff = advancePlayer(
    { ...createPlayer(170, 190), supportId: "ledge" },
    START_REMAINDER,
    { ...idle, dropPressed: true },
    FIXED_STEP,
    platforms,
    BOUNDS,
  );
  assert.deepEqual(dropOff.events, { jumped: false, dropped: true, landedSpeed: 0 });

  const falling = { ...createPlayer(100, 214), y: 213, vy: 120, grounded: false, supportId: null, coyoteRemaining: 0 };
  const land = advancePlayer(falling, START_REMAINDER, idle, FIXED_STEP, [], BOUNDS);
  assert.equal(land.events.jumped, false);
  assert.equal(land.events.dropped, false);
  assert.ok(land.events.landedSpeed >= 120);

  // Buffered jump on landing emits both landing impact and immediate bounce jump.
  const bounce = advancePlayer(falling, START_REMAINDER, { ...idle, jumpPressed: true, jumpHeld: true }, FIXED_STEP, [], BOUNDS);
  assert.equal(bounce.events.jumped, true);
  assert.equal(bounce.events.dropped, false);
  assert.ok(bounce.events.landedSpeed >= 120);
});

test("advancePlayer returns the pre-last-step state and interpolatedPosition blends smoothly", () => {
  const moving = { ...createPlayer(100, 214), vx: DEFAULT_PHYSICS.maxSpeed };
  const none = advancePlayer(moving, 0, right, 1 / 240, [], BOUNDS);
  assert.equal(none.steps, 0);
  assert.equal(none.previous, null);

  const two = advancePlayer(moving, 0, right, 2 * FIXED_STEP, [], BOUNDS);
  assert.equal(two.steps, 2);
  assert.ok(two.previous !== null);
  const stepDist = DEFAULT_PHYSICS.maxSpeed * FIXED_STEP;
  assert.ok(Math.abs(two.previous.x - (100 + stepDist)) < 1e-9);
  assert.ok(Math.abs(two.player.x - (100 + 2 * stepDist)) < 1e-9);

  const mid = interpolatedPosition(two.previous, two.player, FIXED_STEP / 2);
  assert.ok(Math.abs(mid.x - (100 + 1.5 * stepDist)) < 1e-9);
  assert.equal(mid.y, 214);
});

test("steady walking produces zero horizontal screen stutter at every refresh rate", () => {
  for (const hz of [30, 60, 90, 120, 144, 240]) {
    let player = createPlayer(300, 214);
    let previous = player;
    let remainder = START_REMAINDER;
    let cameraX = cameraForPlayer(player.x, 1, 320, 1680, true, 0, 0);
    const screenXs: number[] = [];
    for (let frame = 0; frame < hz * 2; frame++) {
      const dt = 1 / hz;
      const tick = advancePlayer(player, remainder, right, dt, [], { minX: 36, maxX: 1548 });
      if (tick.previous) previous = tick.previous;
      player = tick.player;
      remainder = tick.remainder;
      const pos = interpolatedPosition(previous, player, remainder);
      cameraX = cameraForPlayer(pos.x, 1, 320, 1680, false, cameraX, dt);
      if (frame >= hz) screenXs.push(Math.round(pos.x - cameraX - 9));
    }
    let reversals = 0;
    let lastDir = 0;
    for (let i = 1; i < screenXs.length; i++) {
      const dir = Math.sign(screenXs[i] - screenXs[i - 1]);
      if (dir !== 0) {
        if (lastDir !== 0 && dir !== lastDir) reversals++;
        lastDir = dir;
      }
    }
    assert.equal(reversals, 0, `${hz} Hz had ${reversals} horizontal screen reversals`);
  }
});
