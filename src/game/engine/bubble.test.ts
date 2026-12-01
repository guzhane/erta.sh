import assert from "node:assert/strict";
import test from "node:test";

import { bubbleAnchor, bubblePlacement, SIGN_MARGIN, TAIL_GAP } from "./bubble.ts";

const screen = { w: 1440, h: 900 };
const bubble = { w: 320, h: 160 };

test("centers over the head with the tail on it when nothing is in the way", () => {
  const p = bubblePlacement(screen, { x: 600, y: 500 }, null, bubble, 16);
  assert.deepEqual(p, { left: 440, top: 500 - TAIL_GAP - 160, tail: 160 });
});

test("clamps to the screen edges and keeps the tail inside the bubble", () => {
  const p = bubblePlacement(screen, { x: 5, y: 500 }, null, bubble, 16);
  assert.equal(p.left, 16);
  assert.equal(p.tail, 20);
  const q = bubblePlacement(screen, { x: 1438, y: 500 }, null, bubble, 16);
  assert.equal(q.left, 1440 - 320 - 16);
  assert.equal(q.tail, 300);
});

test("slides left of a sign on the right when the tail can still reach the head", () => {
  const sign = { left: 640, top: 480, right: 760, bottom: 700 };
  const p = bubblePlacement(screen, { x: 600, y: 520 }, sign, bubble, 16);
  assert.ok(p.left + bubble.w <= sign.left - SIGN_MARGIN);
  assert.ok(p.tail >= 20 && p.tail <= 300);
  assert.equal(p.left + p.tail, 600);
});

test("rises above the sign when sliding is impossible (narrow screens)", () => {
  const narrow = { w: 390, h: 844 };
  const sign = { left: 200, top: 480, right: 330, bottom: 700 };
  const p = bubblePlacement(narrow, { x: 150, y: 520 }, sign, { w: 358, h: 200 }, 16);
  assert.ok(p.top + 200 <= sign.top - SIGN_MARGIN);
});

test("leaves a bubble that already clears the sign where it is", () => {
  const sign = { left: 900, top: 480, right: 1000, bottom: 700 };
  const p = bubblePlacement(screen, { x: 600, y: 520 }, sign, bubble, 16);
  assert.equal(p.left, 440);
});

test("a bubble stop anchors on the hero unless it names its speaker", () => {
  const hero = { x: 100, y: 300 };
  const npc = { x: 400, y: 280 };
  assert.deepEqual(bubbleAnchor(undefined, hero, npc), hero);
  assert.deepEqual(bubbleAnchor("hero", hero, npc), hero);
  assert.deepEqual(bubbleAnchor("npc", hero, npc), npc);
  // The tail then points at the speaker.
  const p = bubblePlacement(screen, bubbleAnchor("npc", hero, npc), null, bubble, 16);
  assert.equal(p.left + p.tail, npc.x);
});
