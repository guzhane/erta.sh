// The office interior: a small room with a door, a window onto the bay, a desk with a chunky old computer and a
// chair, a shelf of books and a plant. Drawn once into a canvas (rebuilt when the screen's floor depth changes).
// Light comes from the left (the window), so the right sides of things are shaded.

import { OFFICE_GROUND_Y, OFFICE_W, OFFICE_WALL } from "../levels/office.ts";
import { createCanvas } from "../render/canvas.ts";
import { fillTone, fillToneRows, inked } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";
import { drawText, pixelLabel, textWidth } from "../render/pixel-font.ts";

type Ctx = CanvasRenderingContext2D;

const G = OFFICE_GROUND_Y;
const CEILING = G - 190;
const WINDOW = { x: 62, y: G - 128, w: 38, h: 54 };

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// Ink outline, cream inside.
function box(ctx: Ctx, x: number, y: number, w: number, h: number) {
  rect(ctx, INK, x, y, w, h);
  rect(ctx, CREAM, x + 1, y + 1, w - 2, h - 2);
}

function shade(ctx: Ctx, x: number, y: number, w: number, h: number, tone: number) {
  fillTone(ctx, x, y, w, h, () => tone);
}

// The room's shell: dithered wall with a wainscot, ink walls, ceiling and a plank floor that runs on to the screen edge.
function shell(ctx: Ctx, floorDepth: number) {
  const inner = OFFICE_W - 2 * OFFICE_WALL;
  fillToneRows(ctx, OFFICE_WALL, CEILING + OFFICE_WALL, inner, G - CEILING - OFFICE_WALL, (y) => (y > G - 40 ? 4 : 2));
  rect(ctx, INK, OFFICE_WALL, G - 41, inner, 1);
  rect(ctx, INK, OFFICE_WALL, G - 39, inner, 1);
  // Soft shade in the right-hand corner, away from the window.
  fillTone(
    ctx,
    OFFICE_W - OFFICE_WALL - 14,
    CEILING + OFFICE_WALL,
    14,
    G - CEILING - OFFICE_WALL - 41,
    (x) => 1 + (x - (OFFICE_W - OFFICE_WALL - 14)) / 5,
  );
  rect(ctx, INK, 0, CEILING, OFFICE_W, OFFICE_WALL);
  rect(ctx, INK, 0, CEILING, OFFICE_WALL, G - CEILING + floorDepth);
  rect(ctx, INK, OFFICE_W - OFFICE_WALL, CEILING, OFFICE_WALL, G - CEILING + floorDepth);
  // Floor: a dithered band under a 2px ink edge, with plank seams.
  fillToneRows(ctx, OFFICE_WALL, G + 2, inner, floorDepth - 2, (y) => (y < G + 14 ? 6 : 4));
  rect(ctx, INK, OFFICE_WALL, G, inner, 2);
  for (let y = G + 8; y < G + floorDepth; y += 9)
    for (let x = OFFICE_WALL + (Math.floor(y / 9) % 2 ? 8 : 24); x < OFFICE_W - OFFICE_WALL; x += 32) rect(ctx, INK, x, y, 12, 1);
}

function exitDoor(ctx: Ctx, cx: number, label: string) {
  const w = 21;
  const h = 44;
  const x = cx - 10;
  const y = G - h;
  rect(ctx, INK, x - 2, y - 2, w + 4, h + 2);
  rect(ctx, INK, x, y, w, h);
  shade(ctx, x + 1, y + 1, w - 2, h - 1, 5);
  // Two panels and a handle.
  for (const [py, ph] of [
    [y + 4, 16],
    [y + 24, 16],
  ])
    box(ctx, x + 4, py, w - 8, ph);
  shade(ctx, x + 12, y + 5, 4, 14, 3);
  shade(ctx, x + 12, y + 25, 4, 14, 3);
  rect(ctx, INK, x + w - 5, y + 22, 2, 4);
  // A small sign above.
  const text = pixelLabel(label);
  const sw = textWidth(text) + 6;
  box(ctx, Math.round(cx - sw / 2), y - 15, sw, 9);
  drawText(ctx, text, Math.round(cx - sw / 2) + 3, y - 13, INK);
}

// What the window sees: a faint sky, the far ridge (Sakar) as an ink line over light dither, a nearer ridge, the
// horizon with the bay below it (a few wave dashes) and a little sailboat.
function bayView(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const horizon = y + 36;
  const farRidge = (i: number) => y + 9 + Math.round(9 * Math.sin(i / 11 + 2.2) + 3 * Math.sin(i / 4) + (i / w) * 3);
  const nearRidge = (i: number) => y + 24 + Math.round(5 * Math.sin(i / 7 + 0.5) + 2 * Math.sin(i / 3));
  for (let i = 0; i < w; i++) {
    for (let py = y; py < y + h; py++) {
      const far = farRidge(i);
      const near = nearRidge(i);
      let tone = 0;
      if (py < far) tone = 1.5 * (1 - (py - y) / 14);
      else if (py < horizon) tone = py >= near && i < w * 0.8 ? 6 : 3;
      else tone = py < horizon + 5 ? 4 : py < horizon + 10 ? 2 : 1;
      if (inked(x + i, py, tone)) rect(ctx, INK, x + i, py, 1, 1);
    }
    rect(ctx, INK, x + i, farRidge(i), 1, 1);
    if (nearRidge(i) < horizon - 1 && i < w * 0.8) rect(ctx, INK, x + i, nearRidge(i), 1, 1);
  }
  // Steep faces: join the ridge line's steps so it stays one line.
  for (let i = 1; i < w; i++) {
    const [a, b] = [farRidge(i - 1), farRidge(i)];
    rect(ctx, INK, x + i, Math.min(a, b), 1, Math.abs(a - b) + 1);
  }
  rect(ctx, INK, x, horizon, w, 1);
  // Water: cleared dashes in the shimmer, then ink dashes further down.
  for (const [dx, dy, dw] of [
    [4, 3, 6],
    [20, 5, 5],
    [10, 8, 7],
    [27, 10, 6],
    [3, 12, 4],
  ])
    rect(ctx, INK, x + dx, horizon + dy, dw, 1);
  // The sailboat: a hull and a triangular sail.
  const bx = x + 25;
  const by = horizon + 3;
  rect(ctx, INK, bx - 3, by, 8, 1);
  rect(ctx, INK, bx - 2, by + 1, 6, 1);
  rect(ctx, INK, bx, by - 8, 1, 8);
  for (let r = 0; r < 7; r++) rect(ctx, CREAM, bx + 1, by - 1 - r, Math.max(0, 5 - r), 1);
  for (let r = 0; r < 7; r++) rect(ctx, INK, bx + 1 + Math.max(0, 5 - r), by - 1 - r, 1, 1);
}

function bayWindow(ctx: Ctx) {
  const { x, y, w, h } = WINDOW;
  rect(ctx, INK, x - 3, y - 3, w + 6, h + 6);
  rect(ctx, CREAM, x, y, w, h);
  bayView(ctx, x, y, w, h);
  // Frame bars (thin, so the view reads) and a sill.
  rect(ctx, INK, x + (w >> 1), y, 1, h);
  rect(ctx, INK, x, y + (h >> 1), w, 1);
  rect(ctx, INK, x - 5, y + h + 3, w + 10, 3);
  rect(ctx, CREAM, x - 4, y + h + 3, w + 8, 1);
}

function desk(ctx: Ctx) {
  const left = 114;
  const right = 182;
  const top = G - 36;
  // Left leg, drawers on the right, and the shadowed kneehole between them.
  shade(ctx, left + 4, top + 4, right - left - 24, 32, 5);
  rect(ctx, INK, left + 2, top + 4, 3, 32);
  box(ctx, right - 20, top + 4, 19, 32);
  shade(ctx, right - 9, top + 5, 9, 30, 3);
  rect(ctx, INK, right - 20, top + 19, 19, 1);
  for (const hy of [top + 11, top + 27]) rect(ctx, INK, right - 14, hy, 7, 1);
  // The top slab, with a lit front edge.
  rect(ctx, INK, left, top, right - left + 1, 4);
  rect(ctx, CREAM, left + 1, top + 1, right - left - 1, 1);
}

// A chunky beige-box computer: a desktop case with a floppy slot under a deep CRT monitor.
function computer(ctx: Ctx) {
  const top = G - 36;
  // The case.
  box(ctx, 118, top - 7, 42, 7);
  shade(ctx, 152, top - 6, 7, 5, 4);
  rect(ctx, INK, 122, top - 4, 14, 1);
  rect(ctx, INK, 141, top - 5, 6, 2);
  rect(ctx, INK, 151, top - 4, 2, 2);
  // The monitor: body, dark glass and a shaded right side.
  box(ctx, 124, top - 41, 30, 35);
  shade(ctx, 148, top - 40, 5, 33, 4);
  rect(ctx, INK, 128, top - 37, 22, 22);
  shade(ctx, 129, top - 36, 20, 20, 13);
  // A glint on the glass, and a text cursor.
  rect(ctx, CREAM, 130, top - 35, 5, 1);
  rect(ctx, CREAM, 130, top - 34, 1, 3);
  rect(ctx, CREAM, 133, top - 26, 6, 1);
  rect(ctx, CREAM, 133, top - 23, 3, 1);
  rect(ctx, CREAM, 137, top - 23, 2, 2);
  // Chin: a vent slot and a power light.
  for (let i = 0; i < 4; i++) rect(ctx, INK, 128 + i * 2, top - 12, 1, 3);
  rect(ctx, INK, 145, top - 11, 3, 2);
  rect(ctx, CREAM, 146, top - 11, 1, 1);
  // Keyboard in front of the case, and a mug.
  rect(ctx, INK, 126, top - 1, 26, 1);
  box(ctx, 168, top - 9, 6, 9);
  rect(ctx, INK, 174, top - 7, 2, 4);
  rect(ctx, CREAM, 170, top - 7, 2, 1);
}

function chair(ctx: Ctx) {
  // Side view, facing the desk, clear of it: a padded back on the left, a thick cushioned seat, a post and a star base.
  box(ctx, 87, G - 50, 6, 34);
  shade(ctx, 88, G - 49, 4, 32, 10);
  // The seat: an ink slab with a cream cushion on top, joined to the back.
  rect(ctx, INK, 87, G - 18, 26, 5);
  rect(ctx, CREAM, 93, G - 17, 18, 2);
  rect(ctx, INK, 93, G - 15, 18, 1);
  // Post, star base and casters.
  rect(ctx, INK, 98, G - 13, 4, 11);
  rect(ctx, INK, 90, G - 3, 20, 2);
  for (const wx of [90, 98, 107]) rect(ctx, INK, wx, G - 2, 3, 2);
}

function shelf(ctx: Ctx) {
  const left = 150;
  const right = 206;
  const y = G - 108;
  // Books standing in a row, some leaning at the end.
  const books: [number, number, number][] = [
    [4, 13, 0],
    [3, 11, 8],
    [5, 14, 0],
    [3, 12, 5],
    [4, 10, 0],
    [5, 13, 8],
    [3, 11, 0],
  ];
  let x = left + 3;
  for (const [w, h, tone] of books) {
    box(ctx, x, y - h, w, h);
    if (tone) shade(ctx, x + 1, y - h + 1, w - 2, h - 2, tone);
    rect(ctx, INK, x, y - h + 3, w, 1);
    x += w;
  }
  // A leaning book at the end, and a small stack lying flat beside it.
  for (let i = 0; i < 11; i++) rect(ctx, INK, x + (i >> 2), y - 1 - i, 3, 1);
  box(ctx, right - 17, y - 4, 15, 4);
  box(ctx, right - 15, y - 8, 12, 4);
  rect(ctx, INK, right - 12, y - 6, 4, 1);
  // The plank and its brackets.
  rect(ctx, INK, left, y, right - left, 3);
  rect(ctx, CREAM, left + 1, y + 1, right - left - 2, 1);
  for (const bx of [left + 5, right - 8]) for (let i = 0; i < 4; i++) rect(ctx, INK, bx, y + 3 + i, 4 - i, 1);
}

// A small olive tree in a terracotta pot: a bent ink trunk with two branches and clusters of small leaves
// (solid ink with a few cream flecks, lit from the left).
function plant(ctx: Ctx, cx: number) {
  const top = G - 14;
  for (let i = 0; i < 36; i++) rect(ctx, INK, cx + Math.round(2 * Math.sin(i / 7)), top - i, 2, 1);
  for (let i = 0; i < 10; i++) {
    rect(ctx, INK, cx - i, top - 22 - i, 1, 2);
    rect(ctx, INK, cx + 2 + i, top - 26 - i, 1, 2);
  }
  const clusters: [number, number, number, number][] = [
    [-11, -34, 6, 4],
    [12, -38, 6, 4],
    [0, -42, 8, 5],
    [-5, -50, 5, 4],
    [6, -52, 5, 4],
  ];
  for (const [dx, dy, rx, ry] of clusters) {
    for (let yy = -ry; yy <= ry; yy++) {
      const half = Math.round(rx * Math.sqrt(1 - (yy / ry) ** 2));
      for (let xx = -half; xx <= half; xx++) {
        const lit = xx < -half / 3 && yy < 0;
        if (!lit || inked(cx + dx + xx, top + dy + yy, 13)) rect(ctx, INK, cx + dx + xx, top + dy + yy, 1, 1);
      }
    }
  }
  // Terracotta pot: dithered, with a rim and a lit left side.
  rect(ctx, INK, cx - 8, top, 17, 3);
  rect(ctx, CREAM, cx - 7, top + 1, 15, 1);
  rect(ctx, INK, cx - 7, top + 3, 15, 11);
  fillTone(ctx, cx - 6, top + 3, 13, 10, (x) => (x < cx - 2 ? 5 : 9));
  rect(ctx, INK, cx - 5, top + 13, 11, 1);
}

/** The whole room as one canvas OFFICE_W wide, with the floor `floorDepth` rows deep below the ground line. */
export function createOfficeRoom(exitLabel: string, floorDepth: number): HTMLCanvasElement {
  const depth = Math.max(8, floorDepth);
  const { canvas, ctx } = createCanvas(OFFICE_W, G + depth);
  shell(ctx, depth);
  exitDoor(ctx, 30, exitLabel);
  bayWindow(ctx);
  shelf(ctx);
  chair(ctx);
  desk(ctx);
  computer(ctx);
  plant(ctx, 197);
  return canvas;
}

/** A tile of dark dither that fills the screen around the room. */
export function createBackdrop(width: number, height: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(width + 8, height);
  fillToneRows(ctx, 0, 0, width + 8, height, () => 6);
  return canvas;
}
