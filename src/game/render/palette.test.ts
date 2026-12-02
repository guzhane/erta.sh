import assert from "node:assert/strict";
import test from "node:test";
import {
  CREAM,
  cream,
  INK,
  ink,
  isPaletteInverted,
  MISO_GREY,
  MISO_ORANGE,
  resolveColor,
  setPaletteInverted,
} from "./palette.ts";

test("resolveColor, ink() and cream() swap INK and CREAM when inverted and keep spot accents untouched", () => {
  try {
    setPaletteInverted(false);
    assert.equal(isPaletteInverted(), false);
    assert.equal(ink(), INK);
    assert.equal(cream(), CREAM);
    assert.equal(resolveColor(INK), INK);
    assert.equal(resolveColor(CREAM), CREAM);
    assert.equal(resolveColor(MISO_GREY), MISO_GREY);
    assert.equal(resolveColor(MISO_ORANGE), MISO_ORANGE);

    setPaletteInverted(true);
    assert.equal(isPaletteInverted(), true);
    assert.equal(ink(), CREAM);
    assert.equal(cream(), INK);
    assert.equal(resolveColor(INK), CREAM);
    assert.equal(resolveColor(CREAM), INK);
    assert.equal(resolveColor(MISO_GREY), MISO_GREY);
    assert.equal(resolveColor(MISO_ORANGE), MISO_ORANGE);
  } finally {
    setPaletteInverted(false);
  }
});
