// Objects for the project stops: Pinlet is a noticeboard on legs, Ember a small TV on a wooden crate.
// Same drawing rules as the buildings: ink outlines, light dither, shadow on the right, opaque silhouettes.

import { CREAM, INK } from "../render/palette.ts";
import { type Ledge, type Pen, pen } from "./buildings.ts";

export type ObjectId = "pinlet" | "ember";

// A pinned note: ink outline, cream paper, a pin near the top and a few lines of "writing".
function note(p: Pen, x: number, y: number, w: number, h: number, lines: number) {
  p.box(x, y, w, h);
  p.fill(x + Math.floor(w / 2) - 1, y + 2, 2, 2, INK);
  for (let i = 0; i < lines; i++) p.fill(x + 2, y + 5 + i * 2, w - 5 - (i % 2), 1, INK);
}

// ---------- Pinlet: a noticeboard on two legs with a handful of pinned notes ----------
const PW = 48;
const PH = 50;
function pinlet(ctx: CanvasRenderingContext2D, left: number, top: number) {
  const p = pen(ctx, left, top);
  // Legs, a crossbar and feet, behind the board.
  p.fill(9, 30, 3, 20, INK);
  p.fill(36, 30, 3, 20, INK);
  p.fill(12, 42, 24, 1, INK);
  p.fill(6, 48, 9, 2, INK);
  p.fill(33, 48, 9, 2, INK);
  // Board: a thick ink frame around cork, darker toward the right edge.
  p.box(1, 0, PW - 2, 32, (x) => (x > PW - 8 ? 8 : 4));
  p.fill(3, 2, PW - 6, 28, INK);
  p.tone(4, 3, PW - 8, 26, (x) => (x > PW - 12 ? 7 : 3));
  // Notes: four straight and one crooked.
  note(p, 6, 5, 12, 11, 3);
  note(p, 22, 4, 10, 14, 4);
  note(p, 8, 19, 10, 8, 1);
  note(p, 22, 21, 16, 7, 2);
  // The crooked note: each row slides one pixel right every few rows, and its outline follows.
  for (let j = 0; j < 12; j++) {
    const x = 35 + Math.floor(j / 4);
    p.fill(x, 5 + j, 8, 1, j === 0 || j === 11 ? INK : CREAM);
    p.dot(x, 5 + j);
    p.dot(x + 7, 5 + j);
  }
  p.fill(38, 7, 2, 2, INK);
  p.fill(37, 10, 4, 1, INK);
  p.fill(37, 12, 3, 1, INK);
}

// ---------- Ember: a small TV on a wooden crate, showing a tiny media UI ----------
const EW = 48;
const EH = 52;
function ember(ctx: CanvasRenderingContext2D, left: number, top: number) {
  const p = pen(ctx, left, top);
  // Antenna.
  for (let k = 0; k < 10; k++) {
    p.dot(23 - k, 9 - k);
    p.dot(25 + Math.round(k * 0.6), 9 - k);
  }
  p.fill(22, 8, 6, 2, INK);
  // TV body.
  p.box(4, 10, 40, 24, (x) => (x > 36 ? 8 : 2));
  // Screen: dark, with a wide banner and two rows of tiles in cream.
  p.fill(7, 13, 26, 18, INK);
  p.fill(9, 15, 22, 5, CREAM);
  p.fill(9, 15, 8, 5, INK);
  p.fill(10, 16, 6, 3, CREAM);
  p.tone(18, 16, 11, 3, 6);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) p.fill(9 + c * 6, 22 + r * 4, 5, 3, CREAM);
  // Controls: two knobs and a speaker grille.
  p.box(35, 14, 5, 5);
  p.box(35, 21, 5, 5);
  p.dot(37, 16);
  p.dot(37, 23);
  for (let y = 28; y < 32; y += 2) p.fill(35, y, 5, 1, INK);
  // Crate: planks and a cross brace, the right side in shadow.
  p.box(2, 34, 44, 16, (x) => (x > 38 ? 8 : 3));
  p.fill(2, 41, 44, 1, INK);
  for (let k = 0; k < 14; k++) {
    p.dot(4 + Math.round(k * 2.5), 36 + k);
    p.dot(4 + Math.round(k * 2.5), 49 - k);
  }
  p.fill(2, 50, 44, 2, INK);
}

type Art = { w: number; h: number; draw: (ctx: CanvasRenderingContext2D, left: number, top: number) => void };
const OBJECTS: Record<ObjectId, Art> = {
  pinlet: { w: PW, h: PH, draw: pinlet },
  ember: { w: EW, h: EH, draw: ember },
};

// Standable tops: the frame of the noticeboard, and the TV (the crate's top is hidden behind it).
const LEDGES: Record<ObjectId, { name: string; x1: number; x2: number; top: number }> = {
  pinlet: { name: "board", x1: 1, x2: PW - 1, top: 0 },
  ember: { name: "tv", x1: 4, x2: 44, top: 10 },
};

/** The standable surface of the object drawn by drawObject(ctx, id, x, groundY), in world pixels. */
export function objectLedge(id: ObjectId, x: number, groundY: number): Ledge {
  const l = LEDGES[id];
  const left = Math.round(x - OBJECTS[id].w / 2);
  const top = Math.round(groundY - OBJECTS[id].h);
  return { name: l.name, x1: left + l.x1, x2: left + l.x2, y: top + l.top };
}

export const isObjectId = (id: string): id is ObjectId => id in OBJECTS;
export const objectSize = (id: ObjectId) => ({ w: OBJECTS[id].w, h: OBJECTS[id].h });

/** Draws the object centered on x, standing on groundY. */
export function drawObject(ctx: CanvasRenderingContext2D, id: ObjectId, x: number, groundY: number) {
  const o = OBJECTS[id];
  o.draw(ctx, Math.round(x - o.w / 2), Math.round(groundY - o.h));
}
