import assert from "node:assert/strict";
import test from "node:test";
import { pixelLabel } from "./pixel-font.ts";

test("pixelLabel keeps Turkish letters and folds other accents", () => {
  assert.equal(pixelLabel("Atölye15"), "ATÖLYE15");
  assert.equal(pixelLabel("Yöneliş"), "YÖNELIŞ");
  assert.equal(pixelLabel("café"), "CAFE");
  assert.equal(pixelLabel("a-b"), "A B");
});
