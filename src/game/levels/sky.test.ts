import assert from "node:assert/strict";
import test from "node:test";
import { START_REMAINDER } from "../engine/fixed-step.ts";
import { nearestInteractable } from "../engine/interaction.ts";
import { routeKey } from "../engine/keys.ts";
import { advancePlayer, createPlayer, type Platform, type PlayerState } from "../engine/physics.ts";
import { isSkyEntryJump, PLATFORMS, SKY_ENTRY_Y, SKY_PINE_PLATFORM, STOP_RANGE } from "./outside.ts";
import { arrivalX, LEVELS, startFromSearch } from "./scenes.ts";
import {
  activeSkyClouds,
  activeSkyHazards,
  BLINK_GONE_S,
  BLINK_SOLID_S,
  BLINK_WARN_S,
  BOUNCE_VELOCITY,
  blinkStatusAt,
  createSkyRuntime,
  HAZARD_COOLDOWN_S,
  isSkyAscendJump,
  SKY_CLOUDS,
  SKY_FALL_Y,
  SKY_GROUND_Y,
  SKY_HAZARDS,
  SKY_PLATFORMS,
  SKY_PLAY_MAX,
  SKY_PLAY_MIN,
  SKY_SCENE_IDS,
  SKY_STAGES,
  SKY_START_PLATFORM_ID,
  SKY_START_X,
  SKY_START_Y,
  SKY_TREATS,
  skyGoalCloud,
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

test("sky2 and sky3 introduce bounce, diagonal moving, and blinking clouds with escalating hazards", () => {
  const s2 = SKY_STAGES.sky2;
  assert.ok(s2.clouds.filter((c) => c.kind === "bounce").length >= 3);
  assert.ok(s2.clouds.some((c) => c.kind === "moving" && (c.ampX ?? 0) > 0 && (c.ampY ?? 0) > 0));
  assert.ok(s2.hazards.length >= 4);

  const s3 = SKY_STAGES.sky3;
  assert.ok(s3.clouds.filter((c) => c.kind === "blink").length >= 5);
  assert.ok(s3.clouds.filter((c) => c.kind === "bounce").length >= 2);
  assert.ok(s3.hazards.length >= 5);

  for (const id of SKY_SCENE_IDS) {
    assert.equal(startFromSearch(`?at=${id}`).scene, id);
    assert.equal(arrivalX(id, "outside"), LEVELS.outside.arrivals.sky);

    // Exit post on the start cloud is clear of spawn, reachable by walking left, and leads back outside.
    const level = LEVELS[id];
    assert.equal(level.doors["sky-exit"], "outside");
    assert.equal(
      nearestInteractable(
        level.stops,
        level.startX,
        STOP_RANGE,
        level.startY ?? level.groundY,
        level.groundY,
        level.startSupportId,
      ),
      undefined,
      `${id} spawn must not be cluttered by the exit prompt`,
    );
    assert.equal(
      nearestInteractable(level.stops, 30, STOP_RANGE, level.startY ?? level.groundY, level.groundY, level.startSupportId)?.id,
      "sky-exit",
      `${id} walking left to the exit post must show sky-exit`,
    );

    // Pressing Escape in any sky level returns to the street.
    const esc = routeKey(
      {
        type: "down",
        key: "Escape",
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        defaultPrevented: false,
        interactiveTarget: false,
        held: false,
      },
      { desktopOpen: false, zooming: false, panelOpen: false, scene: id, transition: false },
    );
    assert.equal(esc.kind, "leave-office", `Escape in ${id} should exit to the street`);
  }

  // Level 3 summit flag also offers an exit back to the street.
  assert.equal(LEVELS.sky3.doors["sky-summit-exit"], "outside");
});

test("falling onto a rising vertical moving cloud catches the player instead of tunneling through", () => {
  // sky-move-2 oscillates vertically (ampY = 28). Advance to a phase where it is rising steeply (dy < 0).
  const mover = SKY_STAGES.sky.clouds.find((c) => c.id === "sky-move-2");
  assert.ok(mover);
  let rt = createSkyRuntime("sky");
  // Step until the cloud is actively moving upward (prevY > y).
  let risingCloud: Platform | undefined;
  for (let i = 0; i < 120; i++) {
    rt = stepSkyRuntime(rt, { x: 0, y: 0, grounded: false, supportId: null }, 1 / 60, false).runtime;
    const plat = solidSkyPlatforms(rt, false).find((p) => p.id === mover.id);
    if (plat && plat.prevY !== undefined && plat.prevY > plat.y) {
      risingCloud = plat;
      break;
    }
  }
  assert.ok(risingCloud && risingCloud.prevY !== undefined, "found a frame where sky-move-2 rises upward");

  // Place a falling player right between the cloud's old y (prevY) and new y (y) — without swept prevY they would tunnel!
  const midX = (risingCloud.x1 + risingCloud.x2) / 2;
  const player: PlayerState = {
    ...createPlayer(midX, risingCloud.y + 0.5),
    vy: 140,
    grounded: false,
    supportId: null,
  };
  const tick = advancePlayer(
    player,
    START_REMAINDER,
    { horizontal: 0, jumpPressed: false, jumpHeld: false, dropPressed: false },
    1 / 60,
    [risingCloud],
    { minX: SKY_PLAY_MIN, maxX: SKY_PLAY_MAX },
    SKY_GROUND_Y,
  );
  assert.equal(tick.player.grounded, true, "player must land on the rising moving cloud");
  assert.equal(tick.player.supportId, mover.id);
  assert.equal(tick.player.y, risingCloud.y);
});

test("bounce clouds launch the player upward and blink clouds cycle solid -> shaking -> gone", () => {
  // Bounce cloud on sky2.
  const rt2 = createSkyRuntime("sky2");
  const bounce = SKY_STAGES.sky2.clouds.find((c) => c.kind === "bounce");
  assert.ok(bounce);
  const hit = stepSkyRuntime(rt2, { x: bounce.x1 + 10, y: bounce.y, grounded: true, supportId: bounce.id }, 0.016, false);
  assert.equal(hit.bounceVelocity, BOUNCE_VELOCITY);
  assert.equal(activeSkyClouds(hit.runtime, false).find((c) => c.id === bounce.id)?.bouncing, true);

  // Blink cloud on sky3.
  const blink = SKY_STAGES.sky3.clouds.find((c) => c.kind === "blink" && (c.phase ?? 0) === 0);
  assert.ok(blink);
  assert.equal(blinkStatusAt(blink, 0.2, false), "solid");
  assert.equal(blinkStatusAt(blink, BLINK_SOLID_S + 0.1, false), "shaking");
  assert.equal(blinkStatusAt(blink, BLINK_SOLID_S + BLINK_WARN_S + 0.1, false), "gone");
  assert.equal(blinkStatusAt(blink, BLINK_SOLID_S + BLINK_WARN_S + BLINK_GONE_S + 0.1, false), "solid");
  // Reduced motion keeps blink clouds permanently solid.
  assert.equal(blinkStatusAt(blink, BLINK_SOLID_S + BLINK_WARN_S + 0.1, true), "solid");

  // Standing on a blink cloud when it phases out triggers dissolvedUnderfoot.
  const rt3 = { ...createSkyRuntime("sky3"), elapsed: BLINK_SOLID_S + BLINK_WARN_S - 0.01 };
  const drop = stepSkyRuntime(rt3, { x: blink.x1 + 5, y: blink.y, grounded: true, supportId: blink.id }, 0.02, false);
  assert.equal(drop.dissolvedUnderfoot, true);
  assert.equal(
    solidSkyPlatforms(drop.runtime, false).some((p) => p.id === blink.id),
    false,
  );
});

test("full held jump off goal clouds ascends sky -> sky2 -> sky3, while short tap stays put and sky3 is summit", () => {
  for (const [stageId, expectedNext] of [
    ["sky", "sky2"],
    ["sky2", "sky3"],
    ["sky3", null],
  ] as const) {
    const stage = SKY_STAGES[stageId];
    const goal = skyGoalCloud(stageId);

    // Full held jump.
    let player: PlayerState = { ...createPlayer((goal.x1 + goal.x2) / 2, goal.y), supportId: goal.id };
    let rem = START_REMAINDER;
    let ascended: string | null = null;
    for (let f = 0; f < 45; f++) {
      const tick = advancePlayer(
        player,
        rem,
        { horizontal: 0, jumpPressed: f === 0, jumpHeld: true, dropPressed: false },
        1 / 60,
        [{ id: goal.id, x1: goal.x1, x2: goal.x2, y: goal.y }],
        { minX: stage.playMin, maxX: stage.playMax },
        SKY_GROUND_Y,
      );
      player = tick.player;
      rem = tick.remainder;
      const next = isSkyAscendJump(stageId, player);
      if (next) {
        ascended = next;
        break;
      }
    }
    assert.equal(ascended, expectedNext, `${stageId} full jump ascend target`);

    // Short tap jump never ascends.
    let tap: PlayerState = { ...createPlayer((goal.x1 + goal.x2) / 2, goal.y), supportId: goal.id };
    let tapRem = START_REMAINDER;
    for (let f = 0; f < 30; f++) {
      const tick = advancePlayer(
        tap,
        tapRem,
        { horizontal: 0, jumpPressed: f === 0, jumpHeld: false, dropPressed: false },
        1 / 60,
        [{ id: goal.id, x1: goal.x1, x2: goal.x2, y: goal.y }],
        { minX: stage.playMin, maxX: stage.playMax },
        SKY_GROUND_Y,
      );
      tap = tick.player;
      tapRem = tick.remainder;
      assert.equal(isSkyAscendJump(stageId, tap), null, `${stageId} short tap must not ascend`);
    }
  }
});

test("every consecutive jump in sky2 and sky3 is physically clearable (including bounce launches)", () => {
  for (const stageId of ["sky2", "sky3"] as const) {
    const stage = SKY_STAGES[stageId];
    for (let i = 0; i < stage.clouds.length - 1; i++) {
      const fromDef = stage.clouds[i];
      const toDef = stage.clouds[i + 1];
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

      let player: PlayerState =
        fromDef.kind === "bounce"
          ? {
              ...createPlayer(fromX2 - 3, fromY),
              vy: BOUNCE_VELOCITY,
              vx: 75,
              grounded: false,
              supportId: null,
            }
          : { ...createPlayer(fromX1 + 2, fromY), supportId: fromDef.id };
      let rem = START_REMAINDER;
      let jumped = fromDef.kind === "bounce";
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
          { minX: stage.playMin, maxX: stage.playMax },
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
      assert.equal(landed, true, `${stageId} jump ${fromDef.id} -> ${toDef.id} must be physically clearable`);
    }
  }
});
