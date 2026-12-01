import assert from "node:assert/strict";
import test from "node:test";
import { START_REMAINDER } from "../engine/fixed-step.ts";
import { advancePlayer, createPlayer, type PlayerState } from "../engine/physics.ts";
import { emptyTreats, findPickedTreats, pickUp, TREAT_COUNT, type TreatState, treatTouched } from "../treats.ts";
import { COMPUTER_STAND_X } from "./office.ts";
import { eligibleTreats, LEVELS, type Level } from "./scenes.ts";

type Sim = { player: PlayerState; remainder: number; state: TreatState };

function startSim(level: Level, x: number): Sim {
  return {
    player: { ...createPlayer(x, level.groundY), supportId: "ground" },
    remainder: START_REMAINDER,
    state: emptyTreats("2026-12-01"),
  };
}

function stepOne(
  level: Level,
  sim: Sim,
  input: { horizontal: -1 | 0 | 1; jumpPressed: boolean; jumpHeld: boolean },
): { sim: Sim; steps: number } {
  const tick = advancePlayer(
    sim.player,
    sim.remainder,
    { ...input, dropPressed: false },
    1 / 60,
    level.platforms,
    { minX: level.playMin, maxX: level.playMax },
    level.groundY,
  );
  let { state } = sim;
  for (const spot of findPickedTreats(tick.player, eligibleTreats(level.treats, tick.player.supportId), state)) {
    state = pickUp(state, spot.id).state;
  }
  return { sim: { player: tick.player, remainder: tick.remainder, state }, steps: tick.steps };
}

function walkTo(level: Level, sim: Sim, targetX: number, maxFrames = 1200): Sim {
  let current = sim;
  for (let i = 0; i < maxFrames && Math.abs(current.player.x - targetX) > 5; i++) {
    const horizontal: -1 | 1 = current.player.x < targetX ? 1 : -1;
    current = stepOne(level, current, { horizontal, jumpPressed: false, jumpHeld: false }).sim;
  }
  for (let i = 0; i < 60 && (!current.player.grounded || Math.abs(current.player.vx) > 0); i++) {
    current = stepOne(level, current, { horizontal: 0, jumpPressed: false, jumpHeld: false }).sim;
  }
  return current;
}

function jumpUntilLanded(level: Level, sim: Sim, direction: -1 | 0 | 1, steerFrames: number, holdJumpFrames = 40): Sim {
  let current = sim;
  let jumpPressed = true;
  for (let f = 0; f < 120; f++) {
    const tick = stepOne(level, current, {
      horizontal: f < steerFrames ? direction : 0,
      jumpPressed,
      jumpHeld: f < holdJumpFrames,
    });
    current = tick.sim;
    if (tick.steps > 0) jumpPressed = false;
    if (f > 10 && current.player.grounded && current.player.vx === 0) break;
  }
  return current;
}

test("all six treats across scenes have unique ids and match TREAT_COUNT", () => {
  const all = [...LEVELS.outside.treats, ...LEVELS.office.treats];
  assert.equal(all.length, TREAT_COUNT);
  assert.equal(new Set(all.map((t) => t.id)).size, TREAT_COUNT);
});

test("every treat sits inside walkable horizontal bounds and validly on its platform or ground", () => {
  for (const level of Object.values(LEVELS)) {
    for (const treat of level.treats) {
      assert.ok(
        level.playMin <= treat.x && treat.x <= level.playMax,
        `${treat.id}: x=${treat.x} outside walkable [${level.playMin}, ${level.playMax}]`,
      );
      if (treat.platformId !== undefined) {
        const platform = level.platforms.find((p) => p.id === treat.platformId);
        assert.ok(platform, `${level.id}: missing platform "${treat.platformId}" for treat "${treat.id}"`);
        assert.ok(
          platform.x1 <= treat.x && treat.x <= platform.x2,
          `${treat.id}: x=${treat.x} outside ${platform.id} [${platform.x1}, ${platform.x2}]`,
        );
        assert.equal(treat.y, platform.y, `${treat.id}: y=${treat.y} !== ${platform.id}.y=${platform.y}`);
      } else {
        assert.equal(treat.y, level.groundY, `${treat.id}: ground treat y=${treat.y} !== ${level.groundY}`);
      }
    }
  }

  // yonelis-ridge draws 2 px higher on the gable peak; stage-podium sits on the clear right half of the slab.
  const yonelis = LEVELS.outside.treats.find((t) => t.id === "yonelis-ridge");
  const yonelisPlat = LEVELS.outside.platforms.find((p) => p.id === "yonelis-ridge");
  assert.ok(yonelis && yonelisPlat);
  assert.equal(yonelis.drawY, yonelisPlat.y - 2);

  const podium = LEVELS.outside.treats.find((t) => t.id === "stage-podium");
  const podiumPlat = LEVELS.outside.platforms.find((p) => p.id === "stage-podium");
  assert.ok(podium && podiumPlat);
  assert.equal(podium.x, podiumPlat.x2 - 4);
});

test("every treat can be picked up when standing at its spot on its supporting surface", () => {
  const fresh = emptyTreats("2026-12-01");
  for (const level of Object.values(LEVELS)) {
    for (const treat of level.treats) {
      const supportId = treat.platformId ?? "ground";
      const candidates = eligibleTreats(level.treats, supportId);
      const picked = findPickedTreats({ x: treat.x, y: treat.y }, candidates, fresh);
      assert.deepEqual(
        picked.map((t) => t.id),
        [treat.id],
        `expected standing at (${treat.x}, ${treat.y}) on ${supportId} to pick up "${treat.id}"`,
      );
    }
  }
});

test("walking past stage-podium on the ground collects forest-log only, never stage-podium", () => {
  const outside = LEVELS.outside;
  const podium = outside.treats.find((t) => t.id === "stage-podium");
  assert.ok(podium);

  // Raw height overlap alone would touch stage-podium from the ground...
  assert.equal(treatTouched({ x: podium.x, y: outside.groundY }, podium), true);

  // ...but real ground-level movement across the entire street only picks up forest-log.
  let sim = startSim(outside, outside.playMin);
  sim = walkTo(outside, sim, outside.playMax, 1500);
  assert.deepEqual(sim.state.found, ["forest-log"]);
  assert.equal(sim.state.found.includes("stage-podium"), false);
});

test("every treat in both levels can be collected via real advancePlayer movement and jumps", () => {
  // Outside: start at startX and collect all 5 outside treats using real walks and jumps.
  const outside = LEVELS.outside;
  let sim = startSim(outside, outside.startX);

  // 1. pile-a: walk to x=538 and jump straight up onto pile-a-2.
  sim = walkTo(outside, sim, 538);
  sim = jumpUntilLanded(outside, sim, 0, 0);
  assert.equal(sim.player.supportId, "pile-a-2");
  assert.ok(sim.state.found.includes("pile-a"));

  // 2. yonelis-ridge: drop/walk to x=468, jump onto awning, jump onto gable, walk up roof steps to ridge.
  sim = walkTo(outside, sim, 495);
  sim = walkTo(outside, sim, 468);
  sim = jumpUntilLanded(outside, sim, 0, 0);
  assert.equal(sim.player.supportId, "yonelis-awning");
  sim = jumpUntilLanded(outside, sim, 0, 0);
  assert.ok(sim.player.supportId?.startsWith("yonelis-") && sim.player.supportId !== "yonelis-awning");
  sim = walkTo(outside, sim, 450, 200);
  assert.equal(sim.player.supportId, "yonelis-ridge");
  assert.ok(sim.state.found.includes("yonelis-ridge"));

  // 3. pinlet-board: walk to pile-c-2 (x=961), jump up, jump left to pinlet-board, walk left to treat.
  sim = walkTo(outside, sim, 510);
  sim = walkTo(outside, sim, 961);
  sim = jumpUntilLanded(outside, sim, 0, 0);
  assert.equal(sim.player.supportId, "pile-c-2");
  sim = jumpUntilLanded(outside, sim, -1, 26);
  assert.equal(sim.player.supportId, "pinlet-board");
  sim = walkTo(outside, sim, 891, 200);
  assert.ok(sim.state.found.includes("pinlet-board"));

  // 4. stage-podium: drop to ground, walk to stage, jump onto stage-deck, jump onto stage-podium.
  sim = walkTo(outside, sim, 865);
  sim = walkTo(outside, sim, 1135);
  sim = jumpUntilLanded(outside, sim, 0, 0, 20);
  assert.equal(sim.player.supportId, "stage-deck");
  sim = walkTo(outside, sim, 1179, 150);
  sim = jumpUntilLanded(outside, sim, 0, 0);
  assert.equal(sim.player.supportId, "stage-podium");
  sim = walkTo(outside, sim, 1184, 120);
  assert.ok(sim.state.found.includes("stage-podium"));

  // 5. forest-log: walk off the stage to PLAY_MAX.
  sim = walkTo(outside, sim, outside.playMax);
  assert.equal(sim.state.found.length, 5);
  assert.deepEqual([...sim.state.found].sort(), ["forest-log", "pile-a", "pinlet-board", "stage-podium", "yonelis-ridge"]);

  // Office: start at OFFICE_START_X; walking to COMPUTER_STAND_X does not collect office-desk, walking further does.
  const office = LEVELS.office;
  let officeSim = startSim(office, office.startX);
  officeSim = walkTo(office, officeSim, COMPUTER_STAND_X, 120);
  assert.deepEqual(officeSim.state.found, []);
  officeSim = walkTo(office, officeSim, office.playMax, 200);
  assert.deepEqual(officeSim.state.found, ["office-desk"]);

  assert.equal(sim.state.found.length + officeSim.state.found.length, TREAT_COUNT);
});
