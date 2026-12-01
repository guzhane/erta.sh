// Pinlet's mascot: a small flying pig that hovers above the noticeboard, to the right of the prompt. Drawn every
// frame (it flaps and bobs); with reduced motion it holds still.

import { GROUND_Y } from "../levels/outside.ts";
import { CREAM, INK } from "../render/palette.ts";
import { spriteToCanvas } from "../render/sprite.ts";

const palette = { K: INK, e: CREAM };

// Facing left, 17x10: a solid ink pig (snout and a cream eye on the left, a pointed ear, a tail on the right) with
// one cream wing, up or folded down over its side.
const WING_UP = [
  "........KK.......",
  ".......KeeK......",
  "..K...KeeeK......",
  "..KK..KeeK.......",
  ".KKKKKKKKKKKK....",
  "KKeKKKKKKKKKKK..K",
  "KKKKKKKKKKKKKKKK.",
  ".KKKKKKKKKKKKK...",
  "..KKKKKKKKKKK....",
  "...KK.....KK.....",
];
const WING_DOWN = [
  ".................",
  ".................",
  "..K..............",
  "..KK.............",
  ".KKKKKKKKKKKK....",
  "KKeKKKKeeeKKKK..K",
  "KKKKKKKKeeKKKKKK.",
  ".KKKKKKKKeKKKK...",
  "..KKKKKKKKKKK....",
  "...KK.....KK.....",
];

/** Every sprite grid in this file with its palette (checked by sprites.test.ts). */
export const mascotSprites = { grids: [WING_UP, WING_DOWN], palette };

export const PIG_W = WING_UP[0].length;
export const PIG_H = WING_UP.length;
/** From the board's centre to the pig's left edge, and the rows between the ground and its feet at the low point. */
const PIG_DX = 12;
const PIG_HOVER = 64;

export type PigPose = { wingUp: boolean; rise: number };

/** How the pig looks at `time` seconds: it flaps four times a second and bobs up to 3 rows in a slow wave. */
export function pigPose(time: number, still: boolean): PigPose {
  if (still) return { wingUp: true, rise: 1 };
  return { wingUp: Math.floor(time * 4) % 2 === 0, rise: Math.round(1.5 + 1.5 * Math.sin(time * 2.2)) };
}

let frames: { up: HTMLCanvasElement; down: HTMLCanvasElement } | undefined;

/** Draws the pig above the board centred on world x `boardX`. `offsetX` is the screen x of world x = 0, `artY` of world y = 0. */
export function drawPig(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  artY: number,
  boardX: number,
  time: number,
  still: boolean,
) {
  frames ??= { up: spriteToCanvas(WING_UP, palette), down: spriteToCanvas(WING_DOWN, palette) };
  const pose = pigPose(time, still);
  ctx.drawImage(
    pose.wingUp ? frames.up : frames.down,
    Math.round(offsetX + boardX + PIG_DX),
    artY + GROUND_Y - PIG_HOVER - pose.rise - PIG_H,
  );
}
