import assert from "node:assert/strict";
import test from "node:test";

import { bubbleAnchor, bubblePlacement, MIN_SIDE_W, SIDE_GAP, SIGN_MARGIN, TAIL_GAP } from "./bubble.ts";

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

// A phone held sideways: the head is too near the top for the bubble and its tail to fit above.
const short = { w: 844, h: 390 };
const card = { w: 320, h: 130 };

function covers(p: { left: number; top: number }, size: { w: number; h: number }, x: number, y: number) {
  return x >= p.left && x <= p.left + size.w && y >= p.top && y <= p.top + size.h;
}

test("stays above, unchanged, when the bubble and its gap just fit", () => {
  const head = { x: 400, y: 16 + 130 + TAIL_GAP };
  const p = bubblePlacement(short, head, null, card, 16, [{ left: 390, top: 170, right: 410, bottom: 220 }]);
  assert.deepEqual(p, { left: 240, top: 16, tail: 160 });
});

test("goes to the right of the head when it cannot fit above", () => {
  const head = { x: 400, y: 100 };
  const p = bubblePlacement(short, head, null, card, 16);
  assert.equal(p.side, "right");
  assert.equal(p.left, 400 + SIDE_GAP);
  assert.equal(p.top, 100 - 65);
  // The sideways tail points at the head's height.
  assert.equal(p.top + p.tail, head.y);
  assert.ok(!covers(p, card, head.x, head.y));
});

test("goes to the left when the right has no room", () => {
  const head = { x: 700, y: 100 };
  const p = bubblePlacement(short, head, null, card, 16);
  assert.equal(p.side, "left");
  assert.equal(p.left + card.w, 700 - SIDE_GAP);
  assert.equal(p.top + p.tail, head.y);
});

test("beside the head, it keeps clear of the hero standing level with it", () => {
  const head = { x: 400, y: 100 };
  const hero = { left: 420, top: 120, right: 470, bottom: 200 };
  const p = bubblePlacement(short, head, null, card, 16, [hero]);
  assert.equal(p.side, "right");
  assert.equal(p.left, hero.right + SIDE_GAP);
  // With no room right of the hero, it goes left of the head instead.
  const crowded = { left: 420, top: 120, right: 600, bottom: 200 };
  const q = bubblePlacement(short, head, null, card, 16, [crowded]);
  assert.equal(q.side, "left");
  assert.equal(q.left + card.w, head.x - SIDE_GAP);
});

test("a box above or below the bubble does not push it aside", () => {
  const head = { x: 400, y: 100 };
  const below = { left: 420, top: 300, right: 600, bottom: 360 };
  const p = bubblePlacement(short, head, null, card, 16, [below]);
  assert.equal(p.left, 400 + SIDE_GAP);
});

test("beside the head, it is clamped to the screen and the tail stays on its edge", () => {
  const high = bubblePlacement(short, { x: 400, y: 20 }, null, card, 16);
  assert.equal(high.top, 16);
  assert.equal(high.tail, 20);
  const tall = { w: 320, h: 330 };
  const low = bubblePlacement(short, { x: 400, y: 370 - TAIL_GAP - 10 }, null, tall, 16);
  assert.equal(low.side, "right");
  assert.equal(low.top, 390 - 330 - 16);
  assert.ok(low.tail <= 330 - 20);
});

test("beside the head, it prefers the side that clears the sign", () => {
  const sign = { left: 460, top: 80, right: 560, bottom: 160 };
  const p = bubblePlacement(short, { x: 420, y: 100 }, sign, card, 16);
  assert.equal(p.side, "left");
});

test("narrows to fit beside the head when no side has its full width", () => {
  const phone = { w: 667, h: 375 };
  const head = { x: 320, y: 60 };
  const cat = { left: 316, top: 80, right: 356, bottom: 100 };
  const p = bubblePlacement(phone, head, null, card, 16, [cat]);
  assert.equal(p.side, "right");
  assert.equal(p.left, cat.right + SIDE_GAP);
  assert.equal(p.width, 667 - 16 - p.left);
  assert.ok((p.width ?? 0) >= MIN_SIDE_W);
  // A side with the full width wins over a narrower one.
  const q = bubblePlacement({ w: 760, h: 375 }, { x: 440, y: 60 }, null, card, 16);
  assert.equal(q.side, "left");
  assert.equal(q.width, undefined);
});

test("beside the head, the tail points at sideHead when one is given", () => {
  const lifted = { x: 400, y: 40 };
  const real = { x: 404, y: 120 };
  const p = bubblePlacement(short, lifted, null, card, 16, [], real);
  assert.equal(p.side, "right");
  assert.equal(p.left, 404 + SIDE_GAP);
  assert.equal(p.top + p.tail, 120);
  // Above, sideHead plays no part.
  assert.deepEqual(bubblePlacement(screen, { x: 600, y: 500 }, null, bubble, 16, [], real), {
    left: 440,
    top: 500 - TAIL_GAP - 160,
    tail: 160,
  });
});

test("stays above, clamped, when neither side has room", () => {
  const narrow = { w: 400, h: 390 };
  const p = bubblePlacement(narrow, { x: 200, y: 100 }, null, { w: 368, h: 130 }, 16);
  assert.equal(p.side, undefined);
  assert.equal(p.top, 16);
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
