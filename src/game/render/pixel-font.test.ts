import assert from "node:assert/strict";
import test from "node:test";
import { pixelLabel, textRows } from "./pixel-font.ts";

test("pixelLabel keeps Turkish letters and folds other accents", () => {
  assert.equal(pixelLabel("Atölye15"), "ATÖLYE15");
  assert.equal(pixelLabel("Yöneliş"), "YÖNELIŞ");
  assert.equal(pixelLabel("café"), "CAFE");
  assert.equal(pixelLabel("a-b"), "A B");
});

test("K does not read as H, R or X", () => {
  const letter = (ch: string) => textRows(ch).join("");
  const differing = (a: string, b: string) => [...letter(a)].filter((px, i) => px !== letter(b)[i]).length;
  for (const other of ["H", "R", "X"]) assert.ok(differing("K", other) >= 3, `K against ${other}`);
});
