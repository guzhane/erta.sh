import assert from "node:assert/strict";
import test from "node:test";
import { PLATFORMS } from "../levels/outside.ts";
import { INK, MISO_GREY, MISO_ORANGE, MISO_SHADE, TREAT_GOLD } from "../render/palette.ts";
import { CAT_OFFSET, catAwake, catBox, catFrame, catSpeaking, catSpot, secretSprites } from "./secrets.ts";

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

const isEyeKey = (ch: string) => ch === "o" || ch === "b";
const isInteriorKey = (ch: string) => ch === "g" || ch === "s" || ch === "o" || ch === "b";

function countEyeBlocks(rows: readonly string[]): number {
  let count = 0;
  for (let y = 0; y < rows.length - 1; y++) {
    for (let x = 0; x < rows[0].length - 1; x++) {
      if (isEyeKey(rows[y][x]) && isEyeKey(rows[y][x + 1]) && isEyeKey(rows[y + 1][x]) && isEyeKey(rows[y + 1][x + 1])) {
        count++;
      }
    }
  }
  return count;
}

test("Miso's sprite frames share consistent dimensions, closed ink outline, grey shaded coat, orange eyes when awake, and distinct tail flick", () => {
  assert.deepEqual(secretSprites.palette, { K: INK, g: MISO_GREY, s: MISO_SHADE, o: MISO_ORANGE, b: TREAT_GOLD });
  const [asleep, awakeA, awakeB] = secretSprites.grids;
  const width = asleep[0].length;
  const height = asleep.length;
  assert.ok(width >= 18 && width <= 20, `expected width 18-20, got ${width}`);
  assert.ok(height >= 10 && height <= 12, `expected height 10-12, got ${height}`);
  for (const frame of [asleep, awakeA, awakeB]) {
    assert.equal(frame.length, height);
    for (const row of frame) assert.equal(row.length, width);
    // Outline integrity: no interior colored pixel borders transparency or the grid edge.
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!isInteriorKey(frame[y][x])) continue;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const nx = x + dx;
          const ny = y + dy;
          assert.ok(nx >= 0 && nx < width && ny >= 0 && ny < height && frame[ny][nx] !== ".", `open outline at (${x}, ${y})`);
        }
      }
    }
    // Grey coat with shaded back/rump across the body in every frame.
    const bodyText = frame.slice(4, height - 1).join("");
    const greyCount = [...bodyText].filter((ch) => ch === "g").length;
    const shadeCount = [...bodyText].filter((ch) => ch === "s").length;
    const inkCount = [...bodyText].filter((ch) => ch === "K").length;
    assert.ok(greyCount >= 20, `expected grey coat pixels in body, got ${greyCount}`);
    assert.ok(shadeCount >= 20, `expected shaded grey pixels in body, got ${shadeCount}`);
    assert.ok(inkCount >= 20, `expected ink outline pixels in body, got ${inkCount}`);
  }
  // Awake frames show two 2x2 orange/gold eye blocks; asleep frame has zero orange/gold pixels and closed ink eyelids.
  const asleepEyePixels = [...asleep.join("")].filter(isEyeKey).length;
  assert.equal(asleepEyePixels, 0);
  assert.equal(countEyeBlocks(asleep), 0);
  assert.ok(countEyeBlocks(awakeA) >= 2);
  assert.ok(countEyeBlocks(awakeB) >= 2);
  // Tail flick keeps the head, back, and rump anchored while raising the tail from low to curved up.
  assert.deepEqual(
    awakeA.map((r) => r.slice(0, 15)),
    awakeB.map((r) => r.slice(0, 15)),
  );
  assert.deepEqual(
    awakeA.slice(6).map((r) => r.slice(0, 17)),
    awakeB.slice(6).map((r) => r.slice(0, 17)),
  );
  assert.notEqual(awakeA.slice(1, 7).join("\n"), awakeB.slice(1, 7).join("\n"));

  const box = catBox();
  assert.ok(box);
  assert.equal(box.right - box.left, width);
  assert.equal(box.bottom - box.top, height);

  const spot = catSpot(PLATFORMS);
  assert.ok(spot);
  assert.equal(catSpeaking({ x: spot.x - 45, supportId: "reyz-roof" }), undefined);
  const head = catSpeaking({ x: spot.x - 10, supportId: "reyz-roof" });
  assert.ok(head && head.y < box.top);
});
