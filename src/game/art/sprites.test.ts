import assert from "node:assert/strict";
import test from "node:test";
import { CREAM, INK } from "../render/palette.ts";
import { front, palette as heroPalette, jumpFall, jumpRise, side, walk } from "./character.ts";
import { logos } from "./logos.ts";
import { mascotSprites } from "./mascot.ts";
import { promptSprite } from "./prompt.ts";
import { radioNoteSprites } from "./radio.ts";
import { secretSprites } from "./secrets.ts";
import { palette as wandererPalette, wandererRows } from "./wanderer.ts";

// Every string-grid sprite the game rasterises, with the palette it is painted with.
const sprites: { name: string; grids: string[][]; palette: Record<string, string> }[] = [
  { name: "hero", grids: [front, side, ...walk, jumpRise, jumpFall], palette: heroPalette },
  { name: "wanderer", grids: [wandererRows("open"), wandererRows("nod")], palette: wandererPalette },
  { name: "secrets", ...secretSprites },
  { name: "prompt", ...promptSprite },
  { name: "mascot", ...mascotSprites },
  { name: "radio", ...radioNoteSprites },
  ...Object.entries(logos).map(([id, logo]) => ({ name: `logo ${id}`, grids: [logo.rows], palette: logo.palette })),
];

test("every sprite grid is a rectangle of known palette keys, and every palette is ink and cream", () => {
  for (const { name, grids, palette } of sprites) {
    for (const color of Object.values(palette)) assert.ok(color === INK || color === CREAM, `${name}: ${color}`);
    grids.forEach((rows, i) => {
      assert.ok(rows.length > 0, `${name} ${i} has rows`);
      rows.forEach((row, y) => {
        assert.equal(row.length, rows[0].length, `${name} ${i}, row ${y}: width`);
        for (const key of row) {
          assert.ok(key === "." || Object.hasOwn(palette, key), `${name} ${i}, row ${y}: unknown key "${key}"`);
        }
      });
    });
  }
});
