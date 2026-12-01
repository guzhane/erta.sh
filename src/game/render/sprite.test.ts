import assert from "node:assert/strict";
import test from "node:test";
import { paletteColor } from "./sprite.ts";

test("paletteColor returns the key's color and throws on a key the palette lacks", () => {
  const palette = { K: "#1b1b1b", e: "#f2ead8" };
  assert.equal(paletteColor(palette, "e"), "#f2ead8");
  assert.throws(() => paletteColor(palette, "x"), /Sprite key "x"/);
  assert.throws(() => paletteColor(palette, "toString"), /not in the palette/);
});
