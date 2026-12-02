// Collectible cat treats: a small fish-shaped biscuit that bobs by 1 px above platforms and the floor.

import { CREAM, INK, MISO_ORANGE, TREAT_GOLD } from "../render/palette.ts";
import { sprite, thinHalo } from "../render/sprite.ts";
import type { TreatSpot } from "../treats.ts";

const palette = { K: INK, b: TREAT_GOLD, o: MISO_ORANGE };

// 7x4 fish-shaped biscuit facing left: rounded head, ink eye, golden-orange baked fill, and forked tail.
const TREAT_SPRITE = [
  ".KKK..K", // top outline and upper tail fork
  "KbKbKK.", // lit golden head, ink eye, golden back, tail base
  "KbooKK.", // lit front belly, baked orange underside, tail base
  ".KKK..K", // bottom outline and lower tail fork
];

/** The sprite grid with its palette (checked by sprites.test.ts). */
export const treatSprites = { grids: [TREAT_SPRITE], palette };

export const TREAT_W = TREAT_SPRITE[0].length;
export const TREAT_H = TREAT_SPRITE.length;
const TREAT_HALO = thinHalo(CREAM);

/** Vertical 1 px whole-pixel bob at `time` seconds, or 0 when reduced motion is preferred. */
export function treatBob(time: number, reducedMotion: boolean): number {
  return reducedMotion ? 0 : Math.floor(time * 2) % 2;
}

/** Draws every unfound treat in `treats` at whole-pixel coordinates with a 1 px cream halo. */
export function drawTreats(
  ctx: CanvasRenderingContext2D,
  treats: readonly TreatSpot[],
  found: ReadonlySet<string>,
  offsetX: number,
  artY: number,
  time: number,
  reducedMotion: boolean,
) {
  const bob = treatBob(time, reducedMotion);
  for (const treat of treats) {
    if (found.has(treat.id)) continue;
    const img = sprite(TREAT_SPRITE, palette, TREAT_HALO);
    // Account for the 1 px left halo and hover 1-2 px above the surface so the bottom outline clears ground/ledge lines.
    const left = Math.round(offsetX + treat.x - TREAT_W / 2) - 1;
    const top = Math.round(artY + (treat.drawY ?? treat.y) - 1 - bob - img.height);
    ctx.drawImage(img, left, top);
  }
}
