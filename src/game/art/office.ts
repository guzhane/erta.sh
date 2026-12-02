// The office from the street: a small whitewashed Aegean house with a flat roof, a shuttered window, a dark
// wooden door, a pot plant and a vine. Light comes from the left, so the right side of the walls is shaded.

import { fillTone } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";
import { drawText, pixelLabel, textWidth } from "../render/pixel-font.ts";
import { box, rect } from "../render/shapes.ts";
import type { Ledge } from "./buildings.ts";

const HALF_W = 38;
const BODY_H = 58;
/** Height from the ground to the flat parapet roof (standable surface). */
export const OFFICE_ROOF_ABOVE = BODY_H + 4;
/** Height from the ground to the top of the roof stair house, for the prompt. */
export const OFFICE_BUILDING_H = BODY_H + 18;
const DOOR_W = 17;
const DOOR_H = 30;

/**
 * The small invisible stepping block beside the office: sits halfway up to the parapet roof so jumping over it
 * reveals it and lets the hero reach the office roof in a second jump.
 */
export const HIDDEN_BOX = {
  x1: 116,
  x2: 130,
  above: 31,
  h: 12,
} as const;

/** Standable parapet roof of the office building (derived from the same geometry as `body`). */
export function officeLedges(centerX: number, groundY: number): Ledge[] {
  const left = centerX - HALF_W;
  const w = HALF_W * 2 + 1;
  return [{ name: "roof", x1: left - 2, x2: left - 2 + w + 4, y: groundY - OFFICE_ROOF_ABOVE }];
}

/** Standable top surface of the invisible stepping block beside the office. */
export function hiddenBoxLedge(groundY: number): Ledge {
  return { name: "box", x1: HIDDEN_BOX.x1, x2: HIDDEN_BOX.x2, y: groundY - HIDDEN_BOX.above };
}

/** Draws the revealed stepping block beside the office (14×12 mystery crate with corner rivets and a pixel `?`). */
export function drawHiddenBox(ctx: Ctx, offsetX: number, topY: number, revealed: boolean) {
  if (!revealed) return;
  const x = offsetX + HIDDEN_BOX.x1;
  const y = topY;
  const w = HIDDEN_BOX.x2 - HIDDEN_BOX.x1;
  const h = HIDDEN_BOX.h;
  box(ctx, x, y, w, h);
  // Subtle underside shadow row inside the frame.
  rect(ctx, INK, x + 2, y + h - 2, w - 4, 1);
  // Corner rivets.
  rect(ctx, INK, x + 2, y + 2, 1, 1);
  rect(ctx, INK, x + w - 3, y + 2, 1, 1);
  // Centered 4×6 pixel question mark.
  rect(ctx, INK, x + 5, y + 2, 4, 1);
  rect(ctx, INK, x + 8, y + 3, 1, 2);
  rect(ctx, INK, x + 6, y + 5, 2, 1);
  rect(ctx, INK, x + 6, y + 6, 1, 1);
  rect(ctx, INK, x + 6, y + 8, 1, 1);
}

type Ctx = CanvasRenderingContext2D;

function body(ctx: Ctx, x: number, g: number) {
  const left = x - HALF_W;
  const top = g - BODY_H;
  const w = HALF_W * 2 + 1;
  box(ctx, left, top, w, BODY_H);
  // Shade: the right-hand end of the wall, and the strip under the roof edge.
  fillTone(ctx, x + HALF_W - 12, top + 1, 11, BODY_H - 1, () => 3);
  fillTone(ctx, left + 1, top + 1, w - 2, 5, (_x, y) => (y < top + 3 ? 4 : 2));
  // Roof edge: a flat parapet that overhangs the wall a little.
  rect(ctx, INK, left - 2, top - 4, w + 4, 4);
  rect(ctx, CREAM, left - 1, top - 3, w + 2, 1);
  // A small stair house on the roof, and a chimney pipe.
  box(ctx, left + 8, top - 15, 22, 12);
  fillTone(ctx, left + 25, top - 14, 4, 10, () => 3);
  rect(ctx, INK, left + 12, top - 12, 5, 9);
  rect(ctx, INK, left + 6, top - 18, 26, 3);
  rect(ctx, INK, x + 18, top - 12, 4, 8);
  rect(ctx, INK, x + 17, top - 14, 6, 2);
}

function door(ctx: Ctx, x: number, g: number) {
  const top = g - 2 - DOOR_H;
  const left = x - (DOOR_W - 1) / 2;
  // Step, lintel and frame.
  rect(ctx, INK, left - 3, g - 2, DOOR_W + 6, 2);
  rect(ctx, INK, left - 2, top - 3, DOOR_W + 4, 3);
  rect(ctx, INK, left, top, DOOR_W, DOOR_H);
  // A dark wooden leaf: mostly ink with a light grain, planks and a brass knob (cream).
  fillTone(ctx, left + 2, top + 2, DOOR_W - 4, DOOR_H - 2, () => 11);
  for (const px of [left + 6, left + 10]) rect(ctx, INK, px, top + 2, 1, DOOR_H - 2);
  rect(ctx, CREAM, left + DOOR_W - 6, top + 15, 2, 2);
}

function window(ctx: Ctx, x: number, g: number) {
  const left = x - 32;
  const top = g - 48;
  // Shutter on the left, with slats.
  rect(ctx, INK, left - 5, top - 1, 4, 20);
  for (let y = top + 1; y < top + 18; y += 2) rect(ctx, CREAM, left - 4, y, 2, 1);
  // Frame, a dim pane with a cross, and a sill.
  rect(ctx, INK, left - 1, top - 1, 14, 18);
  fillTone(ctx, left + 1, top + 1, 10, 14, (_x, y) => (y < top + 8 ? 9 : 7));
  rect(ctx, INK, left + 5, top + 1, 1, 14);
  rect(ctx, INK, left + 1, top + 7, 10, 1);
  rect(ctx, CREAM, left + 2, top + 2, 2, 1);
  rect(ctx, INK, left - 3, top + 17, 18, 2);
}

function sign(ctx: Ctx, x: number, g: number, label: string) {
  const text = pixelLabel(label);
  const w = textWidth(text) + 6;
  const left = Math.round(x - w / 2);
  const top = g - 46;
  box(ctx, left, top, w, 9);
  drawText(ctx, text, left + 3, top + 2, INK);
  // Two hooks it hangs from.
  rect(ctx, INK, left + 2, top - 2, 1, 2);
  rect(ctx, INK, left + w - 3, top - 2, 1, 2);
}

function plant(ctx: Ctx, x: number, g: number) {
  // Clay pot.
  rect(ctx, INK, x - 5, g - 9, 11, 3);
  rect(ctx, INK, x - 4, g - 6, 9, 6);
  rect(ctx, CREAM, x - 4, g - 8, 3, 1);
  rect(ctx, CREAM, x - 3, g - 5, 2, 4);
  // Leaves: a few ink strokes fanning out.
  const leaves: [number, number, number, number][] = [
    [-1, -18, 2, 9],
    [-5, -15, 2, 6],
    [3, -16, 2, 7],
    [-7, -12, 2, 3],
    [6, -12, 2, 3],
  ];
  for (const [dx, dy, w, h] of leaves) rect(ctx, INK, x + dx, g + dy, w, h);
  rect(ctx, INK, x - 3, g - 13, 7, 2);
}

// A vine climbing the shaded wall from the pot, with leaves on alternate sides.
function vine(ctx: Ctx, x: number, g: number) {
  const baseX = x + 30;
  for (let i = 0; i < 40; i++) {
    const y = g - 10 - i;
    const vx = baseX + Math.round(2 * Math.sin(i / 4));
    rect(ctx, INK, vx, y, 1, 1);
    if (i % 5 === 2) rect(ctx, INK, vx + (i % 10 === 2 ? 1 : -2), y, 2, 2);
  }
}

// x is the door's screen x, g the screen y of the ground line. The label is the stop's, from src/data.
export function drawOffice(ctx: Ctx, x: number, g: number, label: string) {
  body(ctx, x, g);
  window(ctx, x, g);
  sign(ctx, x, g, label);
  vine(ctx, x, g);
  door(ctx, x, g);
  plant(ctx, x + 26, g);
}
