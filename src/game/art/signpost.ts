// A wooden signpost with one board pointing each way.

import { CREAM, INK } from "../render/palette.ts";
import { drawText, textWidth } from "../render/pixel-font.ts";

const BOARD_H = 9;
const TIP = 4;

function board(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, dir: 1 | -1) {
  const w = textWidth(text) + 6;
  // Body: ink frame, cream face.
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, BOARD_H);
  ctx.fillStyle = CREAM;
  ctx.fillRect(x + 1, y + 1, w - 2, BOARD_H - 2);
  // Arrow tip on the pointing side, same frame and face.
  for (let dy = 0; dy < BOARD_H; dy++) {
    const len = TIP - Math.abs(dy - TIP);
    const edge = dir === 1 ? x + w : x - len;
    ctx.fillStyle = INK;
    ctx.fillRect(edge, y + dy, len, 1);
    if (len > 1) {
      ctx.fillStyle = CREAM;
      ctx.fillRect(dir === 1 ? edge - 1 : edge + 1, y + dy, len, 1);
    }
  }
  drawText(ctx, text, x + 3, y + 2, INK);
  return w;
}

// x is the center of the post, groundY where it stands.
export function drawSignpost(ctx: CanvasRenderingContext2D, x: number, groundY: number, right: string, left: string) {
  const top = groundY - 40;
  ctx.fillStyle = INK;
  ctx.fillRect(x - 1, top, 3, groundY - top);
  // Knot marks on the post.
  ctx.fillStyle = CREAM;
  ctx.fillRect(x, top + 26, 1, 2);
  ctx.fillRect(x, top + 33, 1, 1);

  board(ctx, x - 4, top + 2, right, 1);
  const leftW = textWidth(left) + 6;
  board(ctx, x + 4 - leftW, top + 13, left, -1);
}
