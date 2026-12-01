// The wanderer: an old traveller in a hooded cloak, sitting on a tree stump in the forest with a walking stick, a
// bandaged knee and his pack beside him. He faces left, toward the street you came from. His speech bubble is in
// src/data/forest.ts; here is only his picture and a tiny idle animation (a blink, and a slow nod).

import { WANDERER_X } from "../levels/outside.ts";
import { createCanvas } from "../render/canvas.ts";
import { CREAM, INK } from "../render/palette.ts";

const palette: Record<string, string> = {
  K: INK, // outline
  c: INK, // cloak, stick, boots
  h: CREAM, // light on the cloak (light comes from the left)
  f: CREAM, // face, beard, bandage, stump, pack
  e: INK, // eyes, beard strands, bandage stripes, grain
};

export const WANDERER_W = 30;
const REST: string[] = [
  "..........ccccccc.............",
  ".......Kccccccccccc...........",
  "......Khhhcccccccc............",
  "......cffffcccccccc...........",
  ".....Kfeeeefccccccc...........",
  "ccc.Kffeffeffcccccc...........",
  ".c.Kffefffffccccccc...........",
  ".c.Keeeeeeffccccccc...........",
  ".c..Kfeffefefcccccc...........",
  ".c..Kfefffeffccccccc..........",
  ".c...Kffefffechcccccc.........",
  ".c....Kfefffchccccccc.........",
  ".c....ccfefchcccccccc.........",
  ".c...cc.chccccccccccc.........",
  ".cKKcc..chcchcccccccc.........",
  ".cfffK..chccccccccccc.........",
  ".cfffK..chccccccccccc.........",
  ".cKKK...chcchcccccccc.........",
  ".c..KKKKKchcccccccccc.........",
  ".c.Kfeffechcccccccccc.........",
  ".c.Keffefchchcccccccc.........",
  ".c.Kffeffchcccccccccc.........",
  ".c.Kfeffechcccccccc...........",
  ".c.Keffefchcccccccc.KK..ccccc.",
  ".c.KffeffccccccccccKeeKchchchc",
  ".c..Kcccc.chchchchchefeccccccc",
  ".c...ccccKffffffffeeeeeffeffff",
  ".c...ccccKffeffeffeefKKffeffff",
  ".c...ccccKffeffeffefeKKeeeeefe",
  ".c.cccccccfffffefffefKKffeffff",
  ".cKhcccccffffefffffffffffeffff",
  ".c.ccccccffffffffefffffffeffff",
];
export const WANDERER_H = REST.length;
/** Where his hood is, from the stump's centre: the speech bubble points there. */
export const WANDERER_HEAD_DX = -3;
const HALO = 2;

// Rows 0..HEAD_ROWS - 1 are the head and beard; columns from HEAD_LEFT on move when he nods (the stick does not).
const HEAD_ROWS = 11;
const HEAD_LEFT = 4;

export type WandererFrame = "open" | "blink" | "nod";

/** The idle loop: a blink about every 4.6 s, and a slow nod of the head once a loop in between. */
export function wandererFrame(time: number, reducedMotion: boolean): WandererFrame {
  if (reducedMotion) return "open";
  const t = ((time % 9.2) + 9.2) % 9.2;
  if (t >= 4.1 && t < 4.25) return "blink";
  if (t >= 6.9 && t < 7.5) return "nod";
  if (t >= 8.8 && t < 8.95) return "blink";
  return "open";
}

function setChar(rows: string[], x: number, y: number, ch: string) {
  rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1);
}

/** The sprite rows for a frame of the idle loop. */
export function wandererRows(frame: WandererFrame): string[] {
  const rows = [...REST];
  if (frame === "blink") {
    // The 2px eye closes to a line.
    setChar(rows, 8, 5, "f");
    setChar(rows, 7, 6, "e");
  }
  if (frame === "nod") {
    // The head and beard (but not the stick) drop one pixel.
    for (let y = HEAD_ROWS; y >= 0; y--) {
      const above = y === 0 ? ".".repeat(WANDERER_W) : REST[y - 1];
      const dropped = rows[y]
        .split("")
        .map((ch, x) => (x < HEAD_LEFT ? ch : y === HEAD_ROWS ? (above[x] !== "." ? above[x] : ch) : above[x]))
        .join("");
      rows[y] = dropped;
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
      for (let dy = -HALO; dy <= 0; dy++)
        for (let dx = -HALO; dx <= HALO; dx++)
          if (Math.abs(dx) + Math.abs(dy) <= HALO + 1) ctx.fillRect(x + HALO + dx, y + HALO + dy, 1, 1);
    });
  });
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      ctx.fillStyle = palette[ch];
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
 * Draws the wanderer standing his stump on the ground. `offsetX` is the screen x of world x = 0, `groundY` the screen y of
 * the ground line. The sprite carries a one pixel cream halo (like the hero's) so he reads over the dark forest.
 */
export function drawWanderer(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  groundY: number,
  time: number,
  reducedMotion: boolean,
) {
  const img = sprite(wandererFrame(time, reducedMotion));
  ctx.drawImage(img, Math.round(offsetX + WANDERER_X - WANDERER_W / 2) - HALO, Math.round(groundY) - img.height);
}
