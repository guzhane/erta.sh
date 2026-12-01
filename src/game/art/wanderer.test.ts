import assert from "node:assert/strict";
import test from "node:test";
import { WANDERER_H, WANDERER_W, type WandererFrame, wandererFrame, wandererRows } from "./wanderer.ts";

const frames: WandererFrame[] = ["open", "blink", "nod"];

test("every frame is a full rectangle of known sprite keys", () => {
  for (const frame of frames) {
    const rows = wandererRows(frame);
    assert.equal(rows.length, WANDERER_H);
    for (const row of rows) {
      assert.equal(row.length, WANDERER_W, frame);
      assert.match(row, /^[.Kchfe]+$/, frame);
    }
  }
});

test("the blink and the nod change the picture, and the body, feet and stick stay put", () => {
  const open = wandererRows("open");
  for (const frame of ["blink", "nod"] as const) {
    const rows = wandererRows(frame);
    assert.notDeepEqual(rows, open, frame);
    assert.deepEqual(rows.slice(12), open.slice(12), `${frame} leaves the body alone`);
    rows.forEach((row, y) => {
      assert.equal(row.slice(0, 4), open[y].slice(0, 4), `${frame} leaves the stick alone`);
    });
  }
});

test("the idle loop blinks and nods, and stays still with reduced motion", () => {
  const seen = new Set<WandererFrame>();
  for (let t = 0; t < 20; t += 0.05) seen.add(wandererFrame(t, false));
  assert.deepEqual([...seen].sort(), ["blink", "nod", "open"]);
  for (let t = 0; t < 20; t += 0.05) assert.equal(wandererFrame(t, true), "open");
  assert.equal(wandererFrame(0, false), "open");
});
