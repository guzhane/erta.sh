import assert from "node:assert/strict";
import test from "node:test";
import { GLYPH_H, pixelLabel, textRows, textWidth } from "./pixel-font.ts";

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

test("textWidth is the width textRows draws", () => {
  for (const text of ["", "A", "WORK", "talks", "Yöneliş", "ATÖLYE15", "ß", "straße", "a-b", "ı", "İ"]) {
    const rows = textRows(text);
    assert.equal(rows.length, GLYPH_H + 2, text);
    for (const row of rows) assert.equal(row.length, textWidth(text), JSON.stringify(text));
  }
  assert.equal(textWidth(""), 0);
  assert.equal(textWidth("ß"), 7);
});
