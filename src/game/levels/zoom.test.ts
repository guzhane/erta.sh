import assert from "node:assert/strict";
import { test } from "node:test";
import { clampFrame } from "../engine/fixed-step.ts";
import { startZoom, stepZoom, ZOOM_MS, zoomFactor, zoomFactors, zoomOrigin } from "./zoom.ts";

test("zoomFactors rise by whole numbers from 1 to the top", () => {
  for (const max of [2, 9, 21, 40]) {
    const f = zoomFactors(max);
    assert.equal(f[0], 1);
    assert.equal(f.at(-1), max);
    for (let i = 1; i < f.length; i++) assert.ok(f[i] > f[i - 1] && Number.isInteger(f[i]));
  }
});

test("zooming in climbs the steps and zooming out walks them back", () => {
  const f = zoomFactors(20);
  const seen = (dir: "in" | "out") => {
    const out: number[] = [];
    for (let t = 0; t < ZOOM_MS; t += 10) out.push(zoomFactor({ dir, elapsed: t }, f));
    return out;
  };
  const up = seen("in");
  assert.equal(up[0], 1);
  assert.equal(up.at(-1), 20);
  assert.deepEqual(
    [...up].sort((a, b) => a - b),
    up,
  );
  assert.deepEqual(seen("out"), [...up].reverse());
});

test("stepZoom ends after ZOOM_MS", () => {
  const z = stepZoom(startZoom("in"), 100);
  assert.deepEqual(z, { dir: "in", elapsed: 100 });
  assert.equal(stepZoom(z as NonNullable<typeof z>, ZOOM_MS), null);
});

test("zoomOrigin keeps the point still at 1x and centres it at the top scale", () => {
  assert.deepEqual(zoomOrigin(100, 60, 400, 300, 1, 20), { x: 0, y: 0 });
  const o = zoomOrigin(100, 60, 400, 300, 20, 20);
  assert.equal(o.x + 100 * 20, 200);
  assert.equal(o.y + 60 * 20, 150);
});

test("zoomOrigin stays finite and whole on tiny screens and with a single step", () => {
  for (const [W, H] of [
    [0, 0],
    [1, 1],
    [3, 2],
  ]) {
    for (const k of [1, 2, 5]) {
      for (const max of [0, 1, 5]) {
        const o = zoomOrigin(0, 0, W, H, k, max);
        assert.ok(Number.isInteger(o.x) && Number.isInteger(o.y), `${W}x${H} k${k} max${max}`);
      }
    }
  }
});

test("slow frames, clamped as the game loop does, still show the zoom's steps", () => {
  const factors = zoomFactors(21);
  const seen = new Set<number>();
  for (let zoom: ReturnType<typeof stepZoom> = startZoom("in"); zoom; zoom = stepZoom(zoom, clampFrame(1) * 1000)) {
    seen.add(zoomFactor(zoom, factors));
  }
  assert.ok(seen.size >= factors.length - 1, `saw ${[...seen].join(", ")} of ${factors.join(", ")}`);
});
