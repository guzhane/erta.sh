import assert from "node:assert/strict";
import test from "node:test";
import { PLATFORMS } from "../levels/outside.ts";
import { CAT_OFFSET, catAwake, catFrame, catSpot, stippled } from "./secrets.ts";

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

test("stippled greys the inside of a sprite and keeps its outline and eyes", () => {
  const solid = ["KKKKKKK", "KKKKKKK", "KKKKKKK", "KKKeKKK", "KKKKKKK", "KKKKKKK", "KKKKKKK"];
  const grey = stippled(solid);
  assert.deepEqual(
    grey.map((row) => row.length),
    solid.map((row) => row.length),
  );
  // The outline stays ink.
  assert.equal(grey[0], "KKKKKKK");
  assert.ok(grey.every((row) => row[0] === "K" && row[6] === "K"));
  // The eye keeps its ink ring; further in, every other pixel is cream.
  assert.equal(grey[3], "KKKeKKK");
  assert.equal(grey[2].slice(2, 5), "KKK");
  assert.equal(grey[1][1], "e");
  assert.equal(grey[5][1], "e");
});
