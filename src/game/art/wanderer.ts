// The old warrior: a medieval soldier in a round helm with a T-shaped visor, standing at the end of the forest beside
// the fallen log, both hands on the grip of the sword planted in front of him and his kite shield standing on its
// point against his back leg. Generic medieval parts: an original character. He faces left, toward the street you
// came from. His speech bubble is in src/data/forest.ts; here is only his picture and a tiny idle animation (a slow nod
// of the helm).
//
// He has to read at 1x, so he is built like the hero and at the hero's height: a cream head on a solid ink body, a few
// large shapes and no dither. The gaps matter as much as the shapes: the air between the sword and his body, between
// his legs, and the line between his arm and his chest.

import { WANDERER_X } from "../levels/outside.ts";
import { CREAM, INK } from "../render/palette.ts";
import { type Halo, sprite } from "../render/sprite.ts";

export const palette: Record<string, string> = {
  K: INK, // outlines, the visor, the sword, the shield's rim and field
  c: INK, // body: arm, torso, leg and boot
  f: CREAM, // helm, the bandage on his knee, the shield's inner line and boss
  e: INK, // the helm's shadow side (light comes from the left)
};

// A 27x34 grid, one row taller than the hero (the helm's crown), standing on the ground line. Left to right: the sword
// planted in front of him (columns 0 to 5) with both hands on its grip, a gap of air, his body (5 to 17), and the kite
// shield standing on its point against his back leg (18 to 26). The cream belt splits him into body and legs, the gap
// between his legs and the cream line between arm and chest keep him from reading as one block, and the cream band on
// his front knee is the pinecone's bandage.
const REST: string[] = [
  "..........KKKKK............",
  "........KKfffffKK..........",
  ".......KfffffffffK.........",
  ".......KffffffffeK.........",
  ".......KKKKKKKffeK.........",
  ".......KKKKKKKffeK.........",
  ".......KffKKffffeK.........",
  ".......KffKKffffeK.........",
  ".......KffKKffffeK.........",
  "........KfKKfffeK..........",
  ".........KKKKKKK...........",
  ".........ccccccc...........",
  "......cccccccccccc.........",
  ".....ccc.ccccccccc.........",
  "..KK.ccc.ccccccccc.........",
  "..KK.ccc.ccccccccc.........",
  ".ccccccc.ccccccccc.........",
  ".ccccccc.cccccccccKKKKKKKKK",
  "KKKKKK...cccccccccKfffffffK",
  "..KK.....cccccccccKfKKKKKfK",
  "..KK.....cccccccccKfKKKKKfK",
  "..KK....cffffffffcKfKKKKKfK",
  "..KK...cccccccccccKfKfffKfK",
  "..KK...cccccccccccKfKfffKfK",
  "..KK...cccccccccccKfKfffKfK",
  "..KK...cccccccccccKfKKKKKfK",
  "..KK...cccc..cccc.KfKKKKKfK",
  "..KK...cccc..cccc.KfKKKKKfK",
  "..KK...cffc..cccc.KfKKKKKfK",
  "..KK...cccc..cccc..KfKKKfK.",
  "..KK...cccc..cccc..KffKffK.",
  "..KK...cccc..cccc...KfffK..",
  "..KK.cccccc.ccccc....KfK...",
  "..KK.cccccc.ccccc.....K....",
];
export const WANDERER_W = REST[0].length;
export const WANDERER_H = REST.length;
/** The column of the sprite that stands on the stop's x (the middle of his helm). */
export const WANDERER_ANCHOR = 12;
/** Where the top of his helm is, from the stop's x: the speech bubble points there. */
export const WANDERER_HEAD_DX = 0;
const HALO = 2;

// Rows 0..HEAD_ROWS - 1 are the helm; columns from HEAD_LEFT on move when he nods (the sword and his arm do not).
const HEAD_ROWS = 11;
const HEAD_LEFT = 7;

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

// A two pixel cream halo round the sides and the top (not under him), so he stands out from the dark forest behind him.
const HALO_CELLS: [number, number][] = [];
for (let dy = -HALO; dy <= 0; dy++)
  for (let dx = -HALO; dx <= HALO; dx++) if (Math.abs(dx) + Math.abs(dy) <= HALO + 1) HALO_CELLS.push([dx, dy]);
const halo: Halo = { color: CREAM, side: HALO, top: HALO, cells: () => HALO_CELLS };

const FRAMES: Record<WandererFrame, string[]> = { open: wandererRows("open"), nod: wandererRows("nod") };

/**
 * Draws the old warrior standing beside the log, his boots on the ground. `offsetX` is the screen x of world x = 0,
 * `groundY` the screen y of the ground line. Draw him after the standing layer.
 */
export function drawWanderer(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  groundY: number,
  time: number,
  reducedMotion: boolean,
) {
  const img = sprite(FRAMES[wandererFrame(time, reducedMotion)], palette, halo);
  ctx.drawImage(img, Math.round(offsetX + WANDERER_X - WANDERER_ANCHOR) - HALO, Math.round(groundY) - img.height);
}
