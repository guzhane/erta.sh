import assert from "node:assert/strict";
import test from "node:test";
import { PIG_H, PIG_W, pigPose } from "./mascot.ts";
import { objectSize } from "./objects.ts";

test("the pig is small: well under the board's width, and it holds still with reduced motion", () => {
  assert.ok(PIG_W <= objectSize("pinlet").w / 2.5 && PIG_W >= 10);
  assert.ok(PIG_H <= 12);
  assert.deepEqual(pigPose(0.3, true), pigPose(7.9, true));
});

test("the pig flaps and bobs within three rows", () => {
  const poses = Array.from({ length: 200 }, (_, i) => pigPose(i / 30, false));
  assert.ok(poses.some((p) => p.wingUp) && poses.some((p) => !p.wingUp));
  for (const p of poses) assert.ok(Number.isInteger(p.rise) && p.rise >= 0 && p.rise <= 3);
});
