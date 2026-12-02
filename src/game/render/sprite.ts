// Turns a pixel-grid sprite (one string per row, one palette key per pixel, '.' = transparent)
// into a canvas that can be drawn with drawImage. Every sprite in the game is rasterised and cached here.

import { createCanvas } from "./canvas.ts";
import { isPaletteInverted, resolveColor } from "./palette.ts";

/** The color a sprite key stands for. Throws on a key the palette lacks, so a typo in a grid cannot paint quietly. */
export function paletteColor(palette: Record<string, string>, key: string): string {
  if (!Object.hasOwn(palette, key)) {
    throw new Error(`Sprite key "${key}" is not in the palette (${Object.keys(palette).join("")})`);
  }
  return palette[key];
}

/**
 * A rim painted behind a sprite so it reads over dithered scenery: `color` at each of `cells(y)`, offsets from every
 * opaque pixel of row y. The canvas grows by `side` columns on each side and `top` rows above, and never below, so a
 * halo cannot nick the ground line: draw it `side` left of and `top` above where the plain sprite would go.
 */
export type Halo = {
  color: string;
  side: number;
  top: number;
  cells: (y: number) => readonly (readonly [dx: number, dy: number])[];
};

const THIN_CELLS = [
  [-1, 0],
  [1, 0],
  [0, -1],
] as const;

/** One pixel round the sides and the top (the hero's). */
export const thinHalo = (color: string): Halo => ({ color, side: 1, top: 1, cells: () => THIN_CELLS });

function eachPixel(rows: readonly string[], visit: (key: string, x: number, y: number) => void) {
  rows.forEach((row, y) => {
    [...row].forEach((key, x) => {
      if (key !== ".") visit(key, x, y);
    });
  });
}

/** Paints the sprite into `ctx` with its top-left pixel at the halo's margin (or at 0, 0 without one). */
export function paintSprite(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  palette: Record<string, string>,
  halo?: Halo,
) {
  const left = halo?.side ?? 0;
  const top = halo?.top ?? 0;
  if (halo) {
    ctx.fillStyle = resolveColor(halo.color);
    eachPixel(rows, (_key, x, y) => {
      for (const [dx, dy] of halo.cells(y)) ctx.fillRect(x + left + dx, y + top + dy, 1, 1);
    });
  }
  eachPixel(rows, (key, x, y) => {
    ctx.fillStyle = resolveColor(paletteColor(palette, key));
    ctx.fillRect(x + left, y + top, 1, 1);
  });
}

/** A new canvas holding the sprite: with a halo it is 2 * `side` wider and `top` taller. */
export function spriteToCanvas(rows: readonly string[], palette: Record<string, string>, halo?: Halo): HTMLCanvasElement {
  const width = Math.max(...rows.map((r) => r.length));
  const { canvas, ctx } = createCanvas(width + 2 * (halo?.side ?? 0), rows.length + (halo?.top ?? 0));
  paintSprite(ctx, rows, palette, halo);
  return canvas;
}

const lightCache = new WeakMap<readonly string[], HTMLCanvasElement>();
const darkCache = new WeakMap<readonly string[], HTMLCanvasElement>();

/**
 * spriteToCanvas, rasterised on first use and kept per palette polarity. The key is the rows array itself, so pass
 * the same array (a module constant) every time, always with the palette and halo it was first asked for with.
 */
export function sprite(rows: readonly string[], palette: Record<string, string>, halo?: Halo): HTMLCanvasElement {
  const cache = isPaletteInverted() ? darkCache : lightCache;
  let canvas = cache.get(rows);
  if (!canvas) {
    canvas = spriteToCanvas(rows, palette, halo);
    cache.set(rows, canvas);
  }
  return canvas;
}
