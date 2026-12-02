import assert from "node:assert/strict";
import test from "node:test";
import { START_REMAINDER } from "../engine/fixed-step.ts";
import { advancePlayer, createPlayer, type Platform, type PlayerState } from "../engine/physics.ts";
import { isSkyEntryJump, PLATFORMS, SKY_ENTRY_Y, SKY_PINE_PLATFORM } from "./outside.ts";
import {
  activeSkyClouds,
  activeSkyHazards,
  createSkyRuntime,
  HAZARD_COOLDOWN_S,
  SKY_CLOUDS,
  SKY_FALL_Y,
  SKY_GROUND_Y,
  SKY_HAZARDS,
  SKY_PLATFORMS,
  SKY_PLAY_MAX,
  SKY_PLAY_MIN,
  SKY_START_PLATFORM_ID,
  SKY_START_X,
  SKY_START_Y,
  SKY_TREATS,
  solidSkyPlatforms,
  stepSkyRuntime,
  WISPY_HOLD_S,
  WISPY_RESPAWN_S,
} from "./sky.ts";

test("tall pine crown platform is reachable from Reyz roof and triggers sky entry on a full held jump", () => {
  const reyzRoof = PLATFORMS.find((p) => p.id === "reyz-roof");
  assert.ok(reyzRoof, "reyz-roof platform exists");
  assert.ok(SKY_PINE_PLATFORM.x1 > reyzRoof.x2, "sky-pine clears Reyz roof horizontally");
  assert.ok(SKY_PINE_PLATFORM.x1 - reyzRoof.x2 <= 30, "gap from Reyz roof to sky-pine is comfortably jumpable");

  // Full held jump from the top of sky-pine reaches SKY_ENTRY_Y.
  let player: PlayerState = {
    ...createPlayer((SKY_PINE_PLATFORM.x1 + SKY_PINE_PLATFORM.x2) / 2, SKY_PINE_PLATFORM.y),
    supportId: SKY_PINE_PLATFORM.id,
  };
  let rem = START_REMAINDER;
  let triggered = false;
  for (let f = 0; f < 45; f++) {
    const tick = advancePlayer(
      player,
      rem,
      { horizontal: 0, jumpPressed: f === 0, jumpHeld: true, dropPressed: false },
      1 / 60,
      PLATFORMS,
      { minX: 0, maxX: 1600 },
      214,
    );
    player = tick.player;
    rem = tick.remainder;
    if (isSkyEntryJump(player)) {
      triggered = true;
      break;
    }
  }
  assert.equal(triggered, true, `full held jump from sky-pine must reach y <= ${SKY_ENTRY_Y}`);

  // A quick tap jump does NOT accidentally trigger the sky stage.
  let tapPlayer: PlayerState = {
    ...createPlayer((SKY_PINE_PLATFORM.x1 + SKY_PINE_PLATFORM.x2) / 2, SKY_PINE_PLATFORM.y),
    supportId: SKY_PINE_PLATFORM.id,
  };
  let tapRem = START_REMAINDER;
  let tapTriggered = false;
  for (let f = 0; f < 30; f++) {
    const tick = advancePlayer(
      tapPlayer,
      tapRem,
      { horizontal: 0, jumpPressed: f === 0, jumpHeld: false, dropPressed: false },
      1 / 60,
      PLATFORMS,
      { minX: 0, maxX: 1600 },
      214,
    );
    tapPlayer = tick.player;
    tapRem = tick.remainder;
    if (isSkyEntryJump(tapPlayer)) tapTriggered = true;
  }
  assert.equal(tapTriggered, false, "short tap jump should stay on the street");
});

test("sky gauntlet includes solid, dissolving wispy, moving clouds, and patrolling storm-puff hazards", () => {
  assert.ok(SKY_FALL_Y < SKY_GROUND_Y);
  assert.equal(SKY_TREATS.length, 1);
  assert.ok(SKY_CLOUDS.filter((c) => c.kind === "wispy").length >= 5);
  assert.ok(SKY_CLOUDS.filter((c) => c.kind === "moving").length >= 3);
  assert.ok(SKY_HAZARDS.length >= 3);

  const startCloud = SKY_PLATFORMS.find((p) => p.id === SKY_START_PLATFORM_ID);
  assert.ok(startCloud && SKY_START_X > startCloud.x1 && SKY_START_X < startCloud.x2 && SKY_START_Y === startCloud.y);
});

test("wispy clouds shake on landing, dissolve after WISPY_HOLD_S, and reform after WISPY_RESPAWN_S", () => {
  let rt = createSkyRuntime();
  const wisp = SKY_CLOUDS.find((c) => c.kind === "wispy");
  assert.ok(wisp);

  // Landing starts the shaking countdown.
  let res = stepSkyRuntime(rt, { x: wisp.x1 + 5, y: wisp.y, grounded: true, supportId: wisp.id }, 0.02, false);
  rt = res.runtime;
  assert.equal(rt.wispy[wisp.id]?.status, "shaking");
  assert.equal(res.dissolvedUnderfoot, false);

  // Advance past WISPY_HOLD_S while still standing on it -> dissolves underfoot and disappears from solidSkyPlatforms.
  let dissolved = false;
  for (let i = 0; i < Math.ceil((WISPY_HOLD_S + 0.1) / 0.04); i++) {
    res = stepSkyRuntime(rt, { x: wisp.x1 + 5, y: wisp.y, grounded: true, supportId: wisp.id }, 0.04, false);
    rt = res.runtime;
    if (res.dissolvedUnderfoot) {
      dissolved = true;
      break;
    }
  }
  assert.equal(dissolved, true);
  assert.equal(rt.wispy[wisp.id]?.status, "gone");
  assert.equal(
    solidSkyPlatforms(rt, false).some((p) => p.id === wisp.id),
    false,
  );

  // Reforms after WISPY_RESPAWN_S.
  for (let i = 0; i < Math.ceil((WISPY_RESPAWN_S + 0.1) / 0.04); i++) {
    rt = stepSkyRuntime(rt, { x: 0, y: 0, grounded: false, supportId: null }, 0.04, false).runtime;
  }
  assert.equal(rt.wispy[wisp.id]?.status, "solid");
  assert.equal(
    solidSkyPlatforms(rt, false).some((p) => p.id === wisp.id),
    true,
  );
});

test("moving clouds glide smoothly and carry a standing player, while storm-puffs knock back on contact", () => {
  let rt = createSkyRuntime();
  const mover = SKY_CLOUDS.find((c) => c.kind === "moving" && (c.ampX ?? 0) > 0);
  assert.ok(mover);

  let totalDx = 0;
  for (let i = 0; i < 15; i++) {
    const res = stepSkyRuntime(rt, { x: mover.x1 + 10, y: mover.y, grounded: true, supportId: mover.id }, 0.04, false);
    rt = res.runtime;
    totalDx += res.carry.dx;
  }
  assert.ok(Math.abs(totalDx) >= 10, `expected moving cloud to carry player horizontally, got dx=${totalDx}`);

  // Storm-puff hazard knocks player back on contact (and is disabled under reduced motion).
  const hazards = activeSkyHazards(rt.elapsed, false);
  assert.equal(hazards.length, SKY_HAZARDS.length);
  assert.deepEqual(activeSkyHazards(rt.elapsed, true), []);

  const hit = stepSkyRuntime(rt, { x: hazards[0].x, y: hazards[0].y, grounded: false, supportId: null }, 0.016, false);
  assert.ok(hit.hazardKnockback !== null && hit.hazardKnockback.vy < 0);
});

test("storm-puff knockback only triggers once per collision until hazardCooldown expires", () => {
  let rt = createSkyRuntime();
  assert.equal(rt.hazardCooldown, 0);

  // First frame inside a storm-puff hitbox triggers knockback and sets hazardCooldown.
  const dt = 0.02;
  const h0 = activeSkyHazards(rt.elapsed + dt, false)[0];
  const first = stepSkyRuntime(rt, { x: h0.x, y: h0.y, grounded: false, supportId: null }, dt, false);
  assert.ok(first.hazardKnockback !== null && first.hazardKnockback.vy < 0);
  rt = first.runtime;
  assert.equal(rt.hazardCooldown, HAZARD_COOLDOWN_S);

  // Repeated frames overlapping the storm-puff while cooldown > 0 must not re-trigger knockback.
  const suppressedSteps = Math.floor(HAZARD_COOLDOWN_S / dt) - 1;
  for (let i = 0; i < suppressedSteps; i++) {
    const h = activeSkyHazards(rt.elapsed + dt, false)[0];
    const next = stepSkyRuntime(rt, { x: h.x, y: h.y, grounded: false, supportId: null }, dt, false);
    assert.equal(next.hazardKnockback, null, `frame ${i + 1} during cooldown should not trigger knockback`);
    rt = next.runtime;
    assert.ok(rt.hazardCooldown > 0);
  }

  // Once enough time elapses to expire hazardCooldown, overlapping the hazard triggers knockback again.
  let retriggered = false;
  for (let i = 0; i < 5; i++) {
    const h = activeSkyHazards(rt.elapsed + dt, false)[0];
    const next = stepSkyRuntime(rt, { x: h.x, y: h.y, grounded: false, supportId: null }, dt, false);
    rt = next.runtime;
    if (next.hazardKnockback !== null) {
      retriggered = true;
      assert.equal(rt.hazardCooldown, HAZARD_COOLDOWN_S);
      break;
    }
  }
  assert.equal(retriggered, true, "knockback should trigger again after hazardCooldown expires");
});

test("every consecutive jump in the sky gauntlet is physically clearable when timed", () => {
  for (let i = 0; i < SKY_CLOUDS.length - 1; i++) {
    const fromDef = SKY_CLOUDS[i];
    const toDef = SKY_CLOUDS[i + 1];
    // For moving clouds, test at the favorable phase (closest horizontal / highest vertical position).
    const fromX1 = fromDef.x1 + (fromDef.ampX ?? 0);
    const fromX2 = fromDef.x2 + (fromDef.ampX ?? 0);
    const fromY = fromDef.y - (fromDef.ampY ?? 0);
    const toX1 = toDef.x1 - (toDef.ampX ?? 0);
    const toX2 = toDef.x2 - (toDef.ampX ?? 0);
    const toY = toDef.y;

    const pair: Platform[] = [
      { id: fromDef.id, x1: fromX1, x2: fromX2, y: fromY },
      { id: toDef.id, x1: toX1, x2: toX2, y: toY },
    ];

    let player: PlayerState = { ...createPlayer(fromX1 + 2, fromY), supportId: fromDef.id };
    let rem = START_REMAINDER;
    let jumped = false;
    let landed = false;

    for (let f = 0; f < 160; f++) {
      const shouldJump = !jumped && player.x >= fromX2 - 3;
      const horizontal: -1 | 0 | 1 = !jumped || player.x < (toX1 + toX2) / 2 ? 1 : 0;
      const tick = advancePlayer(
        player,
        rem,
        { horizontal, jumpPressed: shouldJump, jumpHeld: jumped || shouldJump, dropPressed: false },
        1 / 60,
        pair,
        { minX: SKY_PLAY_MIN, maxX: SKY_PLAY_MAX },
        SKY_GROUND_Y,
      );
      if (shouldJump && tick.events.jumped) jumped = true;
      player = tick.player;
      rem = tick.remainder;
      if (player.grounded && player.supportId === toDef.id) {
        landed = true;
        break;
      }
      if (player.y > SKY_FALL_Y) break;
    }
    assert.equal(landed, true, `sky jump ${fromDef.id} -> ${toDef.id} must be physically clearable`);
  }

  // activeSkyClouds matches SKY_CLOUDS count.
  assert.equal(activeSkyClouds(createSkyRuntime(), false).length, SKY_CLOUDS.length);
});
