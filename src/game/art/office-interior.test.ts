import assert from "node:assert/strict";
import test from "node:test";
import { COMPUTER, OFFICE_CAT_X, OFFICE_MUG } from "../levels/office.ts";
import { CREAM, INK } from "../render/palette.ts";
import { createOfficeRoom, drawOfficeMug, mugSteamPhase } from "./office-interior.ts";

function capturePixels(draw: (ctx: CanvasRenderingContext2D) => void) {
  const pixels = new Map<string, string>();
  const ctx = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          pixels.set(`${x + dx},${y + dy}`, this.fillStyle);
        }
      }
    },
  };
  draw(ctx as unknown as CanvasRenderingContext2D);
  return pixels;
}

test("mugSteamPhase alternates every ~0.45 s and stays at 0 under reducedMotion", () => {
  assert.equal(mugSteamPhase(0, false), 0);
  assert.equal(mugSteamPhase(0.44, false), 0);
  assert.equal(mugSteamPhase(0.45, false), 1);
  assert.equal(mugSteamPhase(0.89, false), 1);
  assert.equal(mugSteamPhase(0.9, false), 0);
  for (const t of [0, 0.45, 0.9, 1.35, 3.2]) assert.equal(mugSteamPhase(t, true), 0);
});

test("drawOfficeMug draws nothing when hidden, crisp mug when cool, and animated ink steam when warm", () => {
  const hidden = capturePixels((ctx) => drawOfficeMug(ctx, 0, 0, 0, false, { visible: false, warm: true }));
  assert.equal(hidden.size, 0);

  const cool = capturePixels((ctx) => drawOfficeMug(ctx, 0, 0, 0, false, { visible: true, warm: false }));
  const mx = OFFICE_MUG.x - 2;
  const top = OFFICE_MUG.deskTop;
  // 4x5 mug body + 1x3 handle, all within ink & cream.
  assert.equal(cool.get(`${mx},${top - 5}`), INK);
  assert.equal(cool.get(`${mx + 1},${top - 4}`), CREAM);
  assert.equal(cool.get(`${mx + 4},${top - 4}`), INK);
  assert.equal(cool.get(`${mx + 4},${top - 2}`), INK);
  assert.equal(cool.has(`${mx + 1},${top - 8}`), false, "no steam when mug is cool");
  assert.ok(mx + 4 < OFFICE_CAT_X - 10, "mug stays well clear of Miso");

  const warmA = capturePixels((ctx) => drawOfficeMug(ctx, 0, 0, 0.1, false, { visible: true, warm: true }));
  const warmB = capturePixels((ctx) => drawOfficeMug(ctx, 0, 0, 0.5, false, { visible: true, warm: true }));
  const warmReduced = capturePixels((ctx) => drawOfficeMug(ctx, 0, 0, 0.5, true, { visible: true, warm: true }));
  assert.ok(warmA.size > cool.size, "warm mug adds steam pixels above the mug");
  assert.notDeepEqual([...warmA.entries()], [...warmB.entries()], "steam wave alternates between phases");
  assert.deepEqual([...warmReduced.entries()], [...warmA.entries()], "reducedMotion freezes steam on phase 0");
  for (const color of warmA.values()) assert.ok(color === INK || color === CREAM);
});

test("createOfficeRoom no longer bakes the static mug onto the desk", () => {
  const roomRects: { color: string; x: number; y: number; w: number; h: number }[] = [];
  let count = 0;
  const original = globalThis.document;
  Object.assign(globalThis, {
    document: {
      createElement: () => {
        const index = count++;
        const mockCtx = {
          fillStyle: "",
          fillRect(x: number, y: number, w: number, h: number) {
            if (index === 0) roomRects.push({ color: this.fillStyle, x, y, w, h });
          },
          drawImage() {},
        };
        return { width: 0, height: 0, getContext: () => mockCtx };
      },
    },
  });
  try {
    createOfficeRoom("OUTSIDE", 24);
    const mx = COMPUTER.x + 20;
    const top = OFFICE_MUG.deskTop;
    const mugBody = roomRects.some((r) => r.x === mx && r.y === top - 5 && r.w === 4 && r.h === 5);
    const mugInterior = roomRects.some((r) => r.color === CREAM && r.x === mx + 1 && r.y === top - 4 && r.w === 2 && r.h === 3);
    const mugHandle = roomRects.some((r) => r.x === mx + 4 && r.y === top - 4 && r.w === 1 && r.h === 3);
    assert.equal(mugBody, false);
    assert.equal(mugInterior, false);
    assert.equal(mugHandle, false);
  } finally {
    Object.assign(globalThis, { document: original });
  }
});
