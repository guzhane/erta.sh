import assert from "node:assert/strict";
import test from "node:test";
import { PLATFORMS } from "../levels/outside.ts";
import { CAT_OFFSET, catAwake, catFrame, catSpot } from "./secrets.ts";

test("the cat lies on the Reyz roof and wakes only for someone standing on it nearby", () => {
  const spot = catSpot(PLATFORMS);
  assert.ok(spot);
  const roof = PLATFORMS.find((p) => p.id === "reyz-roof");
  assert.equal(spot.x, (roof?.x1 ?? 0) + CAT_OFFSET);
  assert.equal(catAwake({ x: spot.x + 20, supportId: "reyz-roof" }, spot), true);
  assert.equal(catAwake({ x: spot.x + 60, supportId: "reyz-roof" }, spot), false);
  assert.equal(catAwake({ x: spot.x, supportId: "ground" }, spot), false);
  assert.equal(catAwake({ x: spot.x, supportId: null }, spot), false);
});

test("the cat sleeps and breathes, or flicks its tail when awake", () => {
  const asleep = new Set([0, 1.3, 2.5, 3.7].map((t) => catFrame(t, false)));
  assert.deepEqual([...asleep].sort(), ["asleep", "asleep-z"]);
  const awake = new Set([0, 0.4, 0.8, 1.2].map((t) => catFrame(t, true)));
  assert.deepEqual([...awake].sort(), ["awake-a", "awake-b"]);
});
