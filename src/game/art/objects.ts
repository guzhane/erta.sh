// Objects for the project stops: Pinlet is a noticeboard on legs, Pergamon a classical archive bookcase with a USB drive bay.
// Same drawing rules as the buildings: ink outlines, light dither, shadow on the right, opaque silhouettes.

import { CREAM, INK } from "../render/palette.ts";
import { type Ledge, type Pen, pen } from "./buildings.ts";

export type ObjectId = "pinlet" | "pergamon";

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

// ---------- Pergamon: a classical miniature library archive with books, scrolls and a USB drive bay ----------
const PGW = 48;
const PGH = 46;
function pergamon(ctx: CanvasRenderingContext2D, left: number, top: number) {
  const p = pen(ctx, left, top);
  // Classical cornice cap (flat standable top) and dentiled frieze.
  p.box(2, 0, 44, 3, (x) => (x > 38 ? 7 : 1));
  p.box(4, 2, 40, 5, (x) => (x > 36 ? 7 : 2));
  for (let x = 7; x <= 40; x += 3) p.dot(x, 4);

  // Main bookcase body with fluted side pilasters.
  p.box(5, 6, 38, 31, (x) => (x > 36 ? 8 : 2));
  // Left pilaster (lit).
  p.fill(9, 7, 1, 29, INK);
  p.fill(6, 8, 3, 1, INK);
  p.fill(6, 34, 3, 1, INK);
  p.fill(7, 10, 1, 23, INK);
  // Right pilaster (shaded).
  p.tone(39, 7, 3, 29, 6);
  p.fill(38, 7, 1, 29, INK);
  p.fill(39, 8, 3, 1, INK);
  p.fill(39, 34, 3, 1, INK);
  p.fill(40, 10, 1, 23, INK);

  // Recessed dark interior and two shelf planks.
  p.fill(10, 7, 28, 29, INK);
  p.fill(10, 16, 28, 1, CREAM);
  p.tone(28, 16, 10, 1, 5);
  p.fill(10, 26, 28, 1, CREAM);
  p.tone(28, 26, 10, 1, 5);

  // Top shelf: upright books and one leaning volume.
  p.fill(11, 9, 3, 7, CREAM);
  p.fill(11, 11, 3, 1, INK);
  p.tone(15, 10, 2, 6, 3);
  p.fill(18, 8, 3, 8, CREAM);
  p.fill(18, 10, 3, 1, INK);
  p.fill(18, 13, 3, 1, INK);
  p.fill(22, 9, 2, 7, CREAM);
  p.tone(25, 10, 3, 6, 4);
  for (let j = 0; j < 6; j++) p.fill(31 - Math.floor(j / 2), 10 + j, 2, 1, CREAM);
  p.tone(34, 9, 3, 7, 6);

  // Middle shelf: books on the left, stacked rolled scrolls on the right.
  p.fill(11, 18, 3, 8, CREAM);
  p.fill(11, 20, 3, 1, INK);
  p.tone(15, 20, 3, 6, 3);
  p.fill(19, 19, 2, 7, CREAM);
  const drawScroll = (sx: number, sy: number) => {
    p.fill(sx, sy, 3, 3, CREAM);
    p.dot(sx + 1, sy + 1, INK);
  };
  drawScroll(24, 23);
  drawScroll(28, 23);
  drawScroll(32, 23);
  drawScroll(26, 20);
  drawScroll(30, 20);

  // Bottom shelf: stacked horizontal tomes on the left, reference volumes on the right.
  p.fill(11, 33, 10, 2, CREAM);
  p.fill(12, 30, 9, 2, CREAM);
  p.tone(13, 28, 8, 2, 4);
  p.fill(24, 29, 3, 7, CREAM);
  p.fill(24, 31, 3, 1, INK);
  p.tone(28, 28, 3, 8, 3);
  p.fill(32, 30, 2, 6, CREAM);
  p.tone(35, 29, 2, 7, 6);

  // Stepped base plinth with a recessed offline USB / drive bay.
  p.box(3, 36, 42, 8, (x) => (x > 37 ? 8 : 3));
  p.fill(13, 38, 22, 4, INK);
  p.dot(15, 39, CREAM);
  p.dot(18, 39, CREAM);
  p.fill(22, 39, 5, 1, CREAM);
  p.dot(29, 39, CREAM);
  p.dot(31, 39, CREAM);
  p.dot(33, 39, CREAM);
  p.fill(2, 44, 44, 2, INK);
}

type Art = { w: number; h: number; draw: (ctx: CanvasRenderingContext2D, left: number, top: number) => void };
const OBJECTS: Record<ObjectId, Art> = {
  pinlet: { w: PW, h: PH, draw: pinlet },
  pergamon: { w: PGW, h: PGH, draw: pergamon },
};

// Standable tops: the frame of the noticeboard, and the cornice of the Pergamon archive.
const LEDGES: Record<ObjectId, { name: string; x1: number; x2: number; top: number }> = {
  pinlet: { name: "board", x1: 1, x2: PW - 1, top: 0 },
  pergamon: { name: "archive", x1: 2, x2: PGW - 2, top: 0 },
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
