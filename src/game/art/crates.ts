// Stepping props: a pile is a short row of barrels and crates standing on the ground, each a step taller or shorter
// than the last. Drawn light (a faint dither and one diagonal) so they sit behind the buildings; the top of each
// item is a platform.

import { INK } from "../render/palette.ts";
import { type Ledge, pen } from "./buildings.ts";

export type PileItem = {
  kind: "barrel" | "crate";
  w: number;
  /** Height above the ground. */
  h: number;
};

export type Pile = {
  id: string;
  /** World x of the pile's left edge. */
  left: number;
  /** Items left to right, touching. */
  items: readonly PileItem[];
};

export const pileWidth = (pile: Pile) => pile.items.reduce((sum, item) => sum + item.w, 0);

/** The tops of the pile's items drawn by drawPile(ctx, pile, groundY), in world pixels. A barrel's top is 1px narrower each side. */
export function pileLedges(pile: Pile, groundY: number): Ledge[] {
  let x = pile.left;
  return pile.items.map((item, i) => {
    const inset = item.kind === "barrel" ? 1 : 0;
    const ledge = { name: `${i + 1}`, x1: x + inset, x2: x + item.w - inset, y: groundY - item.h };
    x += item.w;
    return ledge;
  });
}

const shade = (w: number) => (x: number) => (x > w - 5 ? 6 : 2);

export function drawPile(ctx: CanvasRenderingContext2D, pile: Pile, groundY: number) {
  let x = pile.left;
  for (const { kind, w, h } of pile.items) {
    const p = pen(ctx, x, groundY - h);
    if (kind === "crate") {
      p.box(0, 0, w, h, shade(w));
      // A plank joint every 16 rows and one diagonal brace in the lowest block.
      for (let y = 16; y < h; y += 16) p.fill(1, h - y, w - 2, 1, INK);
      for (let k = 0; k < Math.min(w, 16) - 6; k++) p.dot(3 + k, h - 4 - k);
    } else {
      // A barrel: cut corners, two hoops and a faint stave pattern.
      p.fill(1, 0, w - 2, 1, INK);
      p.fill(0, 1, w, h - 2, INK);
      p.fill(1, h - 1, w - 2, 1, INK);
      p.tone(1, 1, w - 2, h - 2, shade(w));
      p.fill(0, 3, w, 1, INK);
      p.fill(0, h - 4, w, 1, INK);
    }
    x += w;
  }
}
