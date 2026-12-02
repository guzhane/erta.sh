import assert from "node:assert/strict";
import test from "node:test";
import { START_REMAINDER } from "../engine/fixed-step.ts";
import { advancePlayer, createPlayer, type PlayerState } from "../engine/physics.ts";
import { emptyTreats, findPickedTreats, pickUp, TREAT_COUNT, type TreatState, treatTouched } from "../treats.ts";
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

test("world treats hold the rooftop and sky-cloud biscuits with unique ids, leaving three daily quest slots", () => {
  const all = [...LEVELS.outside.treats, ...LEVELS.office.treats, ...LEVELS.sky.treats];
  assert.deepEqual(LEVELS.office.treats, []);
  assert.deepEqual(
    all.map((t) => t.id),
    ["yonelis-ridge", "sky-cloud"],
  );
  assert.equal(new Set(all.map((t) => t.id)).size, all.length);
  assert.equal(TREAT_COUNT - all.length, 3);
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

  // yonelis-ridge draws 2 px higher on the gable peak; sky-cloud sits centered on the final sky cloud.
  const yonelis = LEVELS.outside.treats.find((t) => t.id === "yonelis-ridge");
  const yonelisPlat = LEVELS.outside.platforms.find((p) => p.id === "yonelis-ridge");
  assert.ok(yonelis && yonelisPlat);
  assert.equal(yonelis.platformId, "yonelis-ridge");
  assert.equal(yonelis.drawY, yonelisPlat.y - 2);

  const sky = LEVELS.sky.treats.find((t) => t.id === "sky-cloud");
  const skyPlat = LEVELS.sky.platforms.find((p) => p.id === "sky-goal");
  assert.ok(sky && skyPlat);
  assert.equal(sky.platformId, "sky-goal");
  assert.equal(sky.drawY, undefined);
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

test("walking the ground across the street or office collects no rooftop treats", () => {
  const outside = LEVELS.outside;
  assert.deepEqual(eligibleTreats(outside.treats, "ground"), []);
  for (const treat of outside.treats) {
    assert.equal(treatTouched({ x: treat.x, y: outside.groundY }, treat), false);
  }

  let sim = startSim(outside, outside.playMin);
  sim = walkTo(outside, sim, outside.playMax, 1500);
  assert.deepEqual(sim.state.found, []);

  const office = LEVELS.office;
  let officeSim = startSim(office, office.playMin);
  officeSim = walkTo(office, officeSim, office.playMax, 300);
  assert.deepEqual(officeSim.state.found, []);
});

test("both rooftop platforming treats can be collected via real advancePlayer movement and jumps", () => {
  const outside = LEVELS.outside;
  let sim = startSim(outside, outside.startX);

  // 1. yonelis-ridge: walk to x=468, jump onto awning, jump onto gable, walk up roof steps to ridge.
  sim = walkTo(outside, sim, 468);
  sim = jumpUntilLanded(outside, sim, 0, 0);
  assert.equal(sim.player.supportId, "yonelis-awning");
  sim = jumpUntilLanded(outside, sim, 0, 0);
  assert.ok(sim.player.supportId?.startsWith("yonelis-") && sim.player.supportId !== "yonelis-awning");
  sim = walkTo(outside, sim, 450, 200);
  assert.equal(sim.player.supportId, "yonelis-ridge");
  assert.ok(sim.state.found.includes("yonelis-ridge"));

  // 2. Climb pile-b -> reyz-roof -> jump onto sky-pine crown to reach the secret sky stage entrance.
  sim = walkTo(outside, sim, 510);
  sim = walkTo(outside, sim, 675);
  sim = jumpUntilLanded(outside, sim, 0, 0);
  assert.equal(sim.player.supportId, "pile-b-1");
  sim = jumpUntilLanded(outside, sim, 1, 5);
  assert.equal(sim.player.supportId, "pile-b-2");
  const top = outside.platforms.find((p) => p.id === "pile-b-2");
  assert.ok(top);
  sim = walkTo(outside, sim, top.x2 - 4, 120);
  sim = jumpUntilLanded(outside, sim, 1, 60);
  assert.equal(sim.player.supportId, "reyz-roof");
  const reyzRoof = outside.platforms.find((p) => p.id === "reyz-roof");
  assert.ok(reyzRoof);
  sim = walkTo(outside, sim, reyzRoof.x2 - 4, 120);
  sim = jumpUntilLanded(outside, sim, 1, 20);
  assert.equal(sim.player.supportId, "sky-pine");
  assert.deepEqual(sim.state.found, ["yonelis-ridge"]);
});
