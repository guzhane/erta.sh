import assert from "node:assert/strict";
import test from "node:test";
import type { QuestNpcId } from "../../data/quests.ts";
import { GROUND_Y, PINES, PLAY_MAX, PLAY_MIN, RADIO_X, STOP_RANGE, STOPS, WANDERER_X } from "../levels/outside.ts";
import { CREAM, INK } from "../render/palette.ts";
import { front } from "./character.ts";
import { PIG_H, PIG_W } from "./mascot.ts";
import {
  drawFisherman,
  drawRecruiter,
  drawStagehand,
  FISHERMAN_ANCHOR,
  FISHERMAN_H,
  FISHERMAN_W,
  FISHERMAN_X,
  fishermanFrame,
  npcBox,
  npcHead,
  npcPromptSpot,
  npcSprites,
  PIG_NPC_X,
  palette,
  RECRUITER_ANCHOR,
  RECRUITER_H,
  RECRUITER_W,
  RECRUITER_X,
  recruiterFrame,
  STAGEHAND_ANCHOR,
  STAGEHAND_H,
  STAGEHAND_W,
  STAGEHAND_X,
  stagehandFrame,
} from "./npcs.ts";
import { RADIO_W } from "./radio.ts";
import { WANDERER_ANCHOR, WANDERER_H, WANDERER_HEAD_DX, WANDERER_W } from "./wanderer.ts";

const ALL_NPCS: readonly QuestNpcId[] = ["fisherman", "recruiter", "stagehand", "pig", "warrior"];

test("npcSprites stay strictly two-color (ink and cream) with rectangular, non-empty grids", () => {
  assert.equal(npcSprites.grids.length, 6);
  for (const color of Object.values(npcSprites.palette)) {
    assert.ok(color === INK || color === CREAM, `unexpected NPC color ${color}`);
  }
  for (const grid of npcSprites.grids) {
    assert.ok(grid.length > 0);
    const width = grid[0].length;
    assert.ok(width > 0);
    for (const row of grid) {
      assert.equal(row.length, width);
      for (const ch of row) assert.ok(ch === "." || Object.hasOwn(palette, ch), `unknown key "${ch}"`);
    }
    assert.ok(grid.join("").replace(/\./g, "").length > 0);
  }
});

test("fisherman, recruiter, and stagehand proportions and distinct idle animation frames", () => {
  const [fishA, fishB, recA, recB, stageA, stageB] = npcSprites.grids;
  assert.equal(fishA.length, FISHERMAN_H);
  assert.equal(fishA[0].length, FISHERMAN_W);
  assert.equal(fishB.length, FISHERMAN_H);
  assert.equal(fishB[0].length, FISHERMAN_W);
  assert.ok(FISHERMAN_H < front.length, "seated fisherman is shorter than standing hero");

  assert.equal(recA.length, RECRUITER_H);
  assert.equal(recA[0].length, RECRUITER_W);
  assert.equal(recB.length, RECRUITER_H);
  assert.equal(recB[0].length, RECRUITER_W);
  assert.ok(RECRUITER_H >= 30 && RECRUITER_H <= 31, `expected recruiter 30-31 px tall, got ${RECRUITER_H}`);

  assert.equal(stageA.length, STAGEHAND_H);
  assert.equal(stageA[0].length, STAGEHAND_W);
  assert.equal(stageB.length, STAGEHAND_H);
  assert.equal(stageB[0].length, STAGEHAND_W);
  assert.ok(STAGEHAND_H >= 30 && STAGEHAND_H <= 31, `expected stagehand 30-31 px tall, got ${STAGEHAND_H}`);

  // Distinct frames while anchoring feet on the ground line.
  assert.notDeepEqual(fishA, fishB);
  assert.deepEqual(fishA.slice(12), fishB.slice(12), "fisherman body, crate, bucket, and boots stay put while rod bobs");
  assert.notEqual(fishA[FISHERMAN_H - 1].replace(/\./g, ""), "");
  assert.notEqual(fishA[0][FISHERMAN_ANCHOR], ".", "fisherman cap sits over anchor column");

  assert.notDeepEqual(recA, recB);
  assert.deepEqual(recA.slice(18), recB.slice(18), "recruiter waist, legs, and boots stay anchored during glance");
  assert.notEqual(recA[RECRUITER_H - 1].replace(/\./g, ""), "");
  assert.notEqual(recA[0][RECRUITER_ANCHOR], ".", "recruiter head sits over anchor column");

  assert.notDeepEqual(stageA, stageB);
  assert.deepEqual(stageA.slice(18), stageB.slice(18), "stagehand waist, legs, and boots stay anchored during check");
  assert.notEqual(stageA[STAGEHAND_H - 1].replace(/\./g, ""), "");
  assert.notEqual(stageA[0][STAGEHAND_ANCHOR], ".", "stagehand headset sits over anchor column");
});

test("idle animation loops alternate smoothly and hold frameA under reducedMotion", () => {
  const fishSeen = new Set<string>();
  const recSeen = new Set<string>();
  const stageSeen = new Set<string>();
  for (let t = 0; t < 10; t += 0.1) {
    fishSeen.add(fishermanFrame(t, false));
    recSeen.add(recruiterFrame(t, false));
    stageSeen.add(stagehandFrame(t, false));
    assert.equal(fishermanFrame(t, true), "frameA");
    assert.equal(recruiterFrame(t, true), "frameA");
    assert.equal(stagehandFrame(t, true), "frameA");
  }
  assert.deepEqual([...fishSeen].sort(), ["frameA", "frameB"]);
  assert.deepEqual([...recSeen].sort(), ["frameA", "frameB"]);
  assert.deepEqual([...stageSeen].sort(), ["frameA", "frameB"]);
  assert.equal(fishermanFrame(0, false), "frameA");
  assert.equal(fishermanFrame(1.5, false), "frameB");
  assert.equal(recruiterFrame(0, false), "frameA");
  assert.equal(recruiterFrame(1.8, false), "frameB");
  assert.equal(stagehandFrame(0, false), "frameA");
  assert.equal(stagehandFrame(1.6, false), "frameB");
});

test("NPC placements stay clear of office, pine trunks, buildings, stage left step, and inside walkable street bounds", () => {
  assert.equal(FISHERMAN_X, 182);
  assert.equal(RECRUITER_X, 852);
  assert.equal(STAGEHAND_X, 1096);
  assert.equal(PIG_NPC_X, 920);

  const office = STOPS.find((s) => s.id === "office");
  const radio = STOPS.find((s) => s.id === "radio");
  const intro = STOPS.find((s) => s.id === "intro");
  const reyz = STOPS.find((s) => s.id === "reyz");
  const pinlet = STOPS.find((s) => s.id === "pinlet");
  const pergamon = STOPS.find((s) => s.id === "pergamon");
  const stage = STOPS.find((s) => s.content.type === "talk");
  assert.ok(office && radio && intro && reyz && pinlet && pergamon && stage);

  const fishBox = npcBox("fisherman");
  assert.ok(fishBox.left >= PLAY_MIN && fishBox.right <= PLAY_MAX);
  assert.ok(fishBox.left > office.centerX + office.halfWidth, "fisherman clears office front (110)");
  assert.ok(fishBox.right < radio.centerX - radio.halfWidth, "fisherman clears radio stop footprint (248)");
  assert.ok(fishBox.right < RADIO_X - RADIO_W / 2, "fisherman clears radio sprite");
  assert.ok(RADIO_X - FISHERMAN_X >= STOP_RANGE, "fisherman and radio are clear of each other's STOP_RANGE");
  assert.ok(fishBox.right < intro.centerX - intro.halfWidth, "fisherman clears intro stop");
  // Pine #1 (150) and Pine #2 (215) trunks are 2 px wide at ground.
  assert.ok(fishBox.left > PINES[0].x + 2, "fisherman clears Pine #1 trunk");
  assert.ok(fishBox.right < PINES[1].x, "fisherman clears Pine #2 trunk");

  const recBox = npcBox("recruiter");
  assert.ok(recBox.left >= PLAY_MIN && recBox.right <= PLAY_MAX);
  assert.ok(recBox.left > PINES[2].x + 2, "recruiter clears Pine #3 trunk (830)");
  assert.ok(recBox.right < pinlet.centerX - pinlet.halfWidth, "recruiter clears Pinlet footprint (872)");
  assert.ok(RECRUITER_X - reyz.centerX >= STOP_RANGE, "recruiter clears Reyz STOP_RANGE");
  assert.ok(pinlet.centerX - RECRUITER_X >= STOP_RANGE, "recruiter clears Pinlet STOP_RANGE");

  const stagehandBox = npcBox("stagehand");
  assert.ok(stagehandBox.left >= PLAY_MIN && stagehandBox.right <= PLAY_MAX);
  assert.ok(stagehandBox.left > pergamon.centerX + pergamon.halfWidth, "stagehand clears Pergamon archive");
  // Pine #4 trunk at 1080..1081; Talks Stage left step starts at 1111 (stage center 1160 - 45 - 4).
  const pine4 = PINES[3];
  assert.equal(pine4.x, 1080);
  const stageStepLeft = stage.centerX - stage.halfWidth - 4;
  assert.equal(stageStepLeft, 1111);
  assert.ok(stagehandBox.left > pine4.x + 2, "stagehand clears Pine #4 trunk (1080)");
  assert.ok(stagehandBox.right < stageStepLeft, "stagehand clears Talks Stage left step (1111)");
});

test("npcBox, npcHead, and npcPromptSpot are consistent and non-overlapping for all 5 QuestNpcIds", () => {
  const boxes = ALL_NPCS.map((id) => ({ id, box: npcBox(id), head: npcHead(id), prompt: npcPromptSpot(id) }));

  for (const { id, box, head, prompt } of boxes) {
    assert.ok(box.right > box.left && box.bottom > box.top, `${id} box has positive area`);
    assert.ok(head.x >= box.left && head.x <= box.right, `${id} head.x inside box`);
    assert.equal(head.y, box.top, `${id} head.y at box.top`);
    assert.ok(prompt.x >= box.left && prompt.x <= box.right, `${id} prompt.x inside box`);
    const gap = box.top - prompt.y;
    assert.ok(gap >= 3 && gap <= 5, `${id} prompt sits cleanly above sprite + halo (gap=${gap})`);
    assert.equal(prompt.x, head.x);
  }

  // Verify warrior geometry matches wanderer.ts exactly.
  assert.deepEqual(npcBox("warrior"), {
    left: WANDERER_X - WANDERER_ANCHOR,
    top: GROUND_Y - WANDERER_H,
    right: WANDERER_X - WANDERER_ANCHOR + WANDERER_W,
    bottom: GROUND_Y,
  });
  assert.deepEqual(npcHead("warrior"), { x: WANDERER_X + WANDERER_HEAD_DX, y: GROUND_Y - WANDERER_H });

  // Verify pig geometry matches mascot.ts hovering over Pinlet (900).
  const pigBox = npcBox("pig");
  assert.equal(pigBox.right - pigBox.left, PIG_W);
  assert.ok(pigBox.bottom - pigBox.top >= PIG_H);
  assert.ok(PIG_NPC_X >= pigBox.left && PIG_NPC_X <= pigBox.right);

  // No two NPC boxes overlap each other.
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].box;
      const b = boxes[j].box;
      const overlaps = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      assert.equal(overlaps, false, `${boxes[i].id} overlaps ${boxes[j].id}`);
    }
  }
});

test("drawFisherman, drawRecruiter, and drawStagehand paint whole-pixel sprites with 1 px cream halos resting on groundY", () => {
  const draws: { width: number; height: number; x: number; y: number }[] = [];
  const noopCtx = { fillStyle: "", fillRect() {} };
  const targetCtx = {
    drawImage(img: { width: number; height: number }, x: number, y: number) {
      draws.push({ width: img.width, height: img.height, x, y });
    },
  } as unknown as CanvasRenderingContext2D;

  const original = globalThis.document;
  Object.assign(globalThis, {
    document: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => noopCtx,
      }),
    },
  });
  try {
    drawFisherman(targetCtx, 12, 175, 0.4, false);
    drawRecruiter(targetCtx, 12, 175, 0.4, false);
    drawStagehand(targetCtx, 12, 175, 0.4, false);
    assert.equal(draws.length, 3);
    assert.deepEqual(draws[0], {
      width: FISHERMAN_W + 2,
      height: FISHERMAN_H + 1,
      x: 12 + FISHERMAN_X - FISHERMAN_ANCHOR - 1,
      y: 175 - (FISHERMAN_H + 1),
    });
    assert.deepEqual(draws[1], {
      width: RECRUITER_W + 2,
      height: RECRUITER_H + 1,
      x: 12 + RECRUITER_X - RECRUITER_ANCHOR - 1,
      y: 175 - (RECRUITER_H + 1),
    });
    assert.deepEqual(draws[2], {
      width: STAGEHAND_W + 2,
      height: STAGEHAND_H + 1,
      x: 12 + STAGEHAND_X - STAGEHAND_ANCHOR - 1,
      y: 175 - (STAGEHAND_H + 1),
    });
  } finally {
    Object.assign(globalThis, { document: original });
  }
});
