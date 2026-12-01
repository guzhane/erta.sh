import assert from "node:assert/strict";
import test from "node:test";
import { front } from "./character.ts";
import { WANDERER_ANCHOR, WANDERER_H, WANDERER_W, type WandererFrame, wandererFrame, wandererRows } from "./wanderer.ts";

const frames: WandererFrame[] = ["open", "nod"];

test("every frame is a full rectangle of known sprite keys", () => {
  for (const frame of frames) {
    const rows = wandererRows(frame);
    assert.equal(rows.length, WANDERER_H);
    for (const row of rows) {
      assert.equal(row.length, WANDERER_W, frame);
      assert.match(row, /^[.Kcfe]+$/, frame);
    }
  }
});

test("the nod changes the picture, and the body, feet and sword stay put", () => {
  const open = wandererRows("open");
  for (const frame of ["nod"] as const) {
    const rows = wandererRows(frame);
    assert.notDeepEqual(rows, open, frame);
    assert.deepEqual(rows.slice(14), open.slice(14), `${frame} leaves the body alone`);
    rows.forEach((row, y) => {
      assert.equal(row.slice(0, 4), open[y].slice(0, 4), `${frame} leaves the sword alone`);
    });
  }
});

test("the idle loop nods, and stays still with reduced motion", () => {
  const seen = new Set<WandererFrame>();
  for (let t = 0; t < 20; t += 0.05) seen.add(wandererFrame(t, false));
  assert.deepEqual([...seen].sort(), ["nod", "open"]);
  for (let t = 0; t < 20; t += 0.05) assert.equal(wandererFrame(t, true), "open");
  assert.equal(wandererFrame(0, false), "open");
});

test("he stands about as tall as the hero, his helm a little over, and the bubble's anchor is on his helm", () => {
  assert.ok(WANDERER_H >= front.length && WANDERER_H <= front.length + 3, `${WANDERER_H} rows`);
  const open = wandererRows("open");
  assert.notEqual(open[0][WANDERER_ANCHOR], ".", "the top of the helm is over the anchor column");
  assert.notEqual(open[WANDERER_H - 1].replace(/\./g, ""), "", "his boots reach the ground line");
});
