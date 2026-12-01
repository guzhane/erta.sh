// The old warrior: a medieval soldier in a round helm with a T-shaped visor, sitting on the left end of the fallen log
// at the end of the forest, one hand on the sword planted in front of him and his shield leaning on the log behind
// him. Generic medieval parts: an original character. He faces left, toward the street you came from. His speech bubble
// is in src/data/forest.ts; here is only his picture and a tiny idle animation (a slow nod of the helm).
//
// He has to read at 1x, so he is built like the hero: a cream head on a solid ink body, a few large shapes and no
// dither. The gaps matter as much as the shapes: the air under his arm, between the sword and his shin, and between
// his back and the shield.

import { WANDERER_X } from "../levels/outside.ts";
import { createCanvas } from "../render/canvas.ts";
import { CREAM, INK } from "../render/palette.ts";
import { paletteColor } from "../render/sprite.ts";

export const palette: Record<string, string> = {
  K: INK, // outlines, the visor, the sword, the shield's rim and field
  c: INK, // body: arm, torso, leg and boot
  f: CREAM, // helm, the bandage on his knee, the shield's inner line and boss
  e: INK, // the helm's shadow side (light comes from the left)
};

export const WANDERER_W = 36;
// A 36x36 grid: the log's top edge is row 21, so he sits on rows 17 to 20 and his shin hangs down over the log's end.
// Left to right: the sword (columns 0 to 5), his knee and shin (7 to 12), his body (14 to 25) and the shield (27 to 35).
const REST: string[] = [
  ".................KKKKK..............",
  "...............KKfffffKK............",
  "..............KfffffffffK...........",
  "..............KffffffffeK...........",
  "..............KffffffffeK...........",
  "..............KKKKKKKffeK...........",
  "..............KKKKKKKffeK...........",
  "..............KffKKffffeK...........",
  "..KK..........KffKKffffeK...........",
  "..KK..........KffKKffffeK...........",
  ".ccccc.........KfKKfffeK............",
  ".cccccccc.......KKKKKKK.............",
  "..KK..cccccc...ccccccccc............",
  "..KK.....cccccccccccccccc...........",
  "KKKKKK......ccccccccccccc...........",
  "..KK...........cccccccccc...........",
  "..KK...........cccccccccc...........",
  "..KK....cccccccccccccccccc..........",
  "..KK...ccccccccccccccccccc..........",
  "..KK...ccccccccccccccccccc.KKKKKKKKK",
  "..KK...ccccccccccccccccccc.KfffffffK",
  "..KK...cccccc..............KfKKKKKfK",
  "..KK....ccccc..............KfKKKKKfK",
  "..KK....cfffc..............KfKKKKKfK",
  "..KK....ccccc..............KfKfffKfK",
  "..KK....cfffc..............KfKfffKfK",
  "..KK....ccccc..............KfKfffKfK",
  "..KK....ccccc..............KfKKKKKfK",
  "..KK....ccccc..............KfKKKKKfK",
  "..KK....ccccc..............KfKKKKKfK",
  "..KK....ccccc..............KfKKKKKfK",
  "..KK....ccccc...............KfKKKfK.",
  "..KK....ccccc...............KffKffK.",
  "..KK...cccccc................KfffK..",
  "..KK.cccccccc.................KfK...",
  "..KK.cccccccc..................K....",
];
export const WANDERER_H = REST.length;
/** The column of the sprite that sits on the stop's x (the middle of his helm). */
const ANCHOR_COL = 19;
/** Where the top of his helm is, from the stop's x: the speech bubble points there. */
export const WANDERER_HEAD_DX = 0;
const HALO = 2;
/** The log's top edge: below this row the halo is thinner, so the log's outline still shows round his legs. */
const SEAT_ROW = 21;

// Rows 0..HEAD_ROWS - 1 are the helm; columns from HEAD_LEFT on move when he nods (the sword and his arm do not).
const HEAD_ROWS = 12;
const HEAD_LEFT = 14;

export type WandererFrame = "open" | "nod";

/** The idle loop: a slow nod of the helm, twice every 7.4 s (still with reduced motion). */
export function wandererFrame(time: number, reducedMotion: boolean): WandererFrame {
  if (reducedMotion) return "open";
  const t = ((time % 7.4) + 7.4) % 7.4;
  if (t >= 3.1 && t < 3.7) return "nod";
  if (t >= 5.6 && t < 5.9) return "nod";
  return "open";
}

/** The sprite rows for a frame of the idle loop. */
export function wandererRows(frame: WandererFrame): string[] {
  const rows = [...REST];
  if (frame === "nod") {
    // The helm (but not the sword) drops one pixel.
    for (let y = HEAD_ROWS; y >= 0; y--) {
      const above = y === 0 ? ".".repeat(WANDERER_W) : REST[y - 1];
      rows[y] = rows[y]
        .split("")
        .map((ch, x) => (x < HEAD_LEFT ? ch : y === HEAD_ROWS ? (above[x] !== "." ? above[x] : ch) : above[x]))
        .join("");
    }
  }
  return rows;
}

// The sprite with a two pixel cream halo round the sides and the top (not under it), so he stands out from the dark
// forest behind him. The canvas is 2 * HALO wider and HALO taller.
function haloed(rows: string[]): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(WANDERER_W + HALO * 2, rows.length + HALO);
  ctx.fillStyle = CREAM;
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      const reach = y >= SEAT_ROW ? 1 : HALO;
      for (let dy = y >= SEAT_ROW ? 0 : -HALO; dy <= 0; dy++)
        for (let dx = -reach; dx <= reach; dx++)
          if (Math.abs(dx) + Math.abs(dy) <= HALO + 1) ctx.fillRect(x + HALO + dx, y + HALO + dy, 1, 1);
    });
  });
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = paletteColor(palette, ch);
      ctx.fillRect(x + HALO, y + HALO, 1, 1);
    });
  });
  return canvas;
}

const cache = new Map<WandererFrame, HTMLCanvasElement>();
function sprite(frame: WandererFrame): HTMLCanvasElement {
  let canvas = cache.get(frame);
  if (!canvas) {
    canvas = haloed(wandererRows(frame));
    cache.set(frame, canvas);
  }
  return canvas;
}

/**
 * Draws the old warrior sitting on the log, his boots on the ground. `offsetX` is the screen x of world x = 0,
 * `groundY` the screen y of the ground line. Draw him after the standing layer, so he is in front of the log.
 */
export function drawWanderer(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  groundY: number,
  time: number,
  reducedMotion: boolean,
) {
  const img = sprite(wandererFrame(time, reducedMotion));
  ctx.drawImage(img, Math.round(offsetX + WANDERER_X - ANCHOR_COL) - HALO, Math.round(groundY) - img.height);
}
