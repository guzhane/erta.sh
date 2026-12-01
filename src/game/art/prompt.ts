// The "press E" prompt drawn above a stop: an ink key cap with a cream E and a small pointer.

import { CREAM, INK } from "../render/palette.ts";
import { spriteToCanvas } from "../render/sprite.ts";

const KEY_E = [
  ".#########.",
  "###########",
  "###########",
  "###ccccc###",
  "###c#######",
  "###c#######",
  "###cccc####",
  "###c#######",
  "###c#######",
  "###ccccc###",
  "###########",
  ".#########.",
  "...#####...",
  "....###....",
  ".....#.....",
];

const palette = { "#": INK, c: CREAM };
/** The sprite grid with its palette (checked by sprites.test.ts). */
export const promptSprite = { grids: [KEY_E], palette };

export const PROMPT_W = KEY_E[0].length;
export const PROMPT_H = KEY_E.length;

let cached: HTMLCanvasElement | undefined;

/** Draws the cap centered on x, with the pointer's tip on row tipY. */
export function drawPrompt(ctx: CanvasRenderingContext2D, x: number, tipY: number) {
  cached ??= spriteToCanvas(KEY_E, palette);
  const left = Math.round(x - PROMPT_W / 2);
  const top = Math.round(tipY - PROMPT_H + 1);
  // A cream halo keeps the cap readable over dark scenery such as trees.
  ctx.fillStyle = CREAM;
  ctx.fillRect(left - 1, top - 1, PROMPT_W + 2, PROMPT_H - 3);
  ctx.drawImage(cached, left, top);
}
