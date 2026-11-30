// The talks stage near the right end: a raised wooden platform with a backdrop, a podium and microphone,
// two banner posts with a label banner and a string of lights. The label comes from the stop.

import { CREAM, INK } from "../render/palette.ts";
import { drawText, pixelLabel, textWidth } from "../render/pixel-font.ts";
import { type Ledge, pen } from "./buildings.ts";

export const STAGE_W = 90;
export const STAGE_H = 58;

const DECK = 9;
// Podium: its box starts at x 57; the top slab (the standable part) is 17 wide and 21 above the deck.
const PODIUM_X = 57;
const PODIUM_TOP = 21;

/** The deck and the podium top of the stage drawn by drawStage(ctx, x, groundY, label), in world pixels. */
export function stageLedges(x: number, groundY: number): Ledge[] {
  const left = Math.round(x - STAGE_W / 2);
  const top = Math.round(groundY - STAGE_H);
  const deckY = STAGE_H - DECK;
  return [
    { name: "deck", x1: left, x2: left + STAGE_W, y: top + deckY },
    { name: "podium", x1: left + PODIUM_X - 1, x2: left + PODIUM_X + 16, y: top + deckY - PODIUM_TOP },
  ];
}

/** Draws the stage centered on x, standing on groundY. */
export function drawStage(ctx: CanvasRenderingContext2D, x: number, groundY: number, label: string) {
  const left = Math.round(x - STAGE_W / 2);
  const top = Math.round(groundY - STAGE_H);
  const p = pen(ctx, left, top);
  const deckY = STAGE_H - DECK;

  // Back wall between the posts, from the lights down to the deck: opaque, light dither, darker to the right.
  p.box(8, 3, STAGE_W - 16, deckY - 3, (x) => (x > STAGE_W - 22 ? 6 : 1));
  // Curtain folds either side.
  for (const cx of [10, STAGE_W - 14]) {
    for (let k = 0; k < 3; k++) p.fill(cx + k * 2, 26, 1, deckY - 27, INK);
  }
  // Posts.
  p.fill(4, 1, 4, deckY, INK);
  p.fill(STAGE_W - 8, 1, 4, deckY, INK);

  // String of lights: a sagging dotted line from post to post with a bulb every nine pixels.
  const x0 = 9;
  const x1 = STAGE_W - 9;
  for (let px = x0; px <= x1; px++) {
    const t = (px - x0) / (x1 - x0);
    const y = 5 + Math.round(3 * Math.sin(Math.PI * t));
    p.dot(px, y);
    if ((px - x0) % 9 === 4) p.fill(px, y + 1, 2, 2, INK);
  }

  // Banner with the stop's label, hanging under the lights with a notched bottom edge.
  const text = pixelLabel(label);
  const bw = textWidth(text) + 10;
  const bx = Math.round((STAGE_W - bw) / 2);
  p.fill(bx, 14, bw, 11, INK);
  p.fill(bx + 1, 15, bw - 2, 9, CREAM);
  drawText(ctx, text, left + bx + 5, top + 17, INK);

  // Deck: planks with joints, a front edge in shadow, and steps at the left end.
  p.box(0, deckY, STAGE_W, DECK, (x) => (x > STAGE_W - 12 ? 8 : 3));
  p.fill(0, deckY, STAGE_W, 2, INK);
  for (let px = 9; px < STAGE_W - 2; px += 11) p.fill(px, deckY + 2, 1, DECK - 3, INK);
  p.fill(4, STAGE_H - 2, 4, 2, INK);
  p.fill(STAGE_W - 8, STAGE_H - 2, 4, 2, INK);

  // Podium (off-centre, so the hero stands beside it) with a microphone on a stand.
  const px0 = PODIUM_X;
  p.box(px0, deckY - 19, 15, 19, (x) => (x > px0 + 10 ? 8 : 2));
  p.fill(px0 - 1, deckY - PODIUM_TOP, 17, 3, INK);
  p.fill(px0 + 4, deckY - 13, 7, 1, INK);
  p.fill(px0 + 7, deckY - 31, 1, 10, INK);
  p.fill(px0 + 6, deckY - 33, 3, 3, INK);
  p.dot(px0 + 7, deckY - 32, CREAM);
  p.fill(px0 + 2, deckY - 22, 3, 1, INK);

  // A step at the left end.
  p.box(-4, deckY + 4, 6, DECK - 4, 5);
}
