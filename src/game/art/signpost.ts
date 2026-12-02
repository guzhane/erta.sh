// A wooden signpost with one board pointing each way.

import { cream, INK, ink } from "../render/palette.ts";
import { drawText, textWidth } from "../render/pixel-font.ts";
import { box } from "../render/shapes.ts";

const BOARD_H = 9;
const TIP = 4;
const POST_H = 40;
const PAD = 6;
// Board offsets from the post: the right board starts 4 left of it, the left one ends 4 right of it.
const RIGHT_DX = -4;
const LEFT_DX = 4;
const RIGHT_DY = 2;
const LEFT_DY = 13;

export type Bounds = { left: number; top: number; right: number; bottom: number };

// The rectangle both boards (arrow tips included) cover; x is the post's center, groundY where it stands.
export function signpostBounds(x: number, groundY: number, right: string, left: string): Bounds {
  const top = groundY - POST_H;
  return {
    left: x + LEFT_DX - (textWidth(left) + PAD) - TIP,
    top: top + RIGHT_DY,
    right: x + RIGHT_DX + textWidth(right) + PAD + TIP,
    bottom: top + LEFT_DY + BOARD_H,
  };
}

function board(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, dir: 1 | -1) {
  const w = textWidth(text) + PAD;
  // Body: ink frame, cream face.
  box(ctx, x, y, w, BOARD_H);
  // Arrow tip on the pointing side, same frame and face.
  for (let dy = 0; dy < BOARD_H; dy++) {
    const len = TIP - Math.abs(dy - TIP);
    const edge = dir === 1 ? x + w : x - len;
    ctx.fillStyle = ink();
    ctx.fillRect(edge, y + dy, len, 1);
    if (len > 1) {
      ctx.fillStyle = cream();
      ctx.fillRect(dir === 1 ? edge - 1 : edge + 1, y + dy, len, 1);
    }
  }
  drawText(ctx, text, x + 3, y + 2, INK);
}

// x is the center of the post, groundY where it stands.
export function drawSignpost(ctx: CanvasRenderingContext2D, x: number, groundY: number, right: string, left: string) {
  const top = groundY - POST_H;
  ctx.fillStyle = ink();
  ctx.fillRect(x - 1, top, 3, groundY - top);
  // Knot marks on the post.
  ctx.fillStyle = cream();
  ctx.fillRect(x, top + 26, 1, 2);
  ctx.fillRect(x, top + 33, 1, 1);

  board(ctx, x + RIGHT_DX, top + RIGHT_DY, right, 1);
  const leftW = textWidth(left) + PAD;
  board(ctx, x + LEFT_DX - leftW, top + LEFT_DY, left, -1);
}
