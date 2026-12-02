// The office interior: a small room with a door, a window onto the bay, a desk with a chunky old computer and a
// chair, a shelf of books, a hanging lamp and a plant. Everything is sized to the hero (31 rows tall): the desk comes
// to his waist, the monitor's top to his head, and the ceiling is a little under three of him. Drawn once into a canvas (rebuilt when the screen's floor depth changes).
// Light comes from the left (the window), so the right sides of things are shaded.

import {
  COMPUTER,
  DESK_TOP,
  EXIT,
  EXIT_X,
  LIGHT_SWITCH,
  OFFICE_FLOOR_H,
  OFFICE_GROUND_Y,
  OFFICE_MUG,
  OFFICE_ROOM_H,
  OFFICE_W,
  OFFICE_WALL,
} from "../levels/office.ts";
import { createCanvas } from "../render/canvas.ts";
import { fillTone, fillToneRows, inked } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";
import { drawText, pixelLabel, textWidth } from "../render/pixel-font.ts";
import { box, ellipse, rect } from "../render/shapes.ts";

type Ctx = CanvasRenderingContext2D;

const G = OFFICE_GROUND_Y;
const CEILING = G - OFFICE_ROOM_H;
const WAINSCOT = 20;
const WINDOW = { x: 54, y: G - 56, w: 30, h: 34 };
// The desk. Its height, and where the computer on it stands, come from levels/office.ts (DESK_TOP, COMPUTER), which
// the stop, the prompt and the zoom read too.
const DESK = { left: 118, right: 166, top: G - DESK_TOP };

function shade(ctx: Ctx, x: number, y: number, w: number, h: number, tone: number) {
  fillTone(ctx, x, y, w, h, () => tone);
}

// The room's shell: dithered wall with a wainscot, ink walls, ceiling and a plank floor `floorDepth` rows deep.
function shell(ctx: Ctx, floorDepth: number) {
  const inner = OFFICE_W - 2 * OFFICE_WALL;
  fillToneRows(ctx, OFFICE_WALL, CEILING + OFFICE_WALL, inner, G - CEILING - OFFICE_WALL, (y) => (y > G - WAINSCOT ? 4 : 2));
  rect(ctx, INK, OFFICE_WALL, G - WAINSCOT - 1, inner, 1);
  rect(ctx, INK, OFFICE_WALL, G - WAINSCOT + 1, inner, 1);
  // Soft shade in the right-hand corner, away from the window.
  fillTone(
    ctx,
    OFFICE_W - OFFICE_WALL - 14,
    CEILING + OFFICE_WALL,
    14,
    G - CEILING - OFFICE_WALL - WAINSCOT - 1,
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
  const { w, h } = EXIT.door;
  const x = cx - Math.floor(w / 2);
  const y = G - h;
  rect(ctx, INK, x - 2, y - 2, w + 4, h + 2);
  rect(ctx, INK, x, y, w, h);
  shade(ctx, x + 1, y + 1, w - 2, h - 1, 5);
  // Two panels, 4 rows from the top, the bottom and each other, and a handle at half height.
  const ph = (h - 12) / 2;
  for (const py of [y + 4, y + 8 + ph]) {
    box(ctx, x + 4, py, w - 8, ph);
    shade(ctx, x + 12, py + 1, 4, ph - 2, 3);
  }
  rect(ctx, INK, x + w - 5, y + h / 2, 2, 4);
  // A small sign above.
  const text = pixelLabel(label);
  const sw = textWidth(text) + 6;
  const signY = G - EXIT.top;
  box(ctx, Math.round(cx - sw / 2), signY, sw, EXIT.sign.h);
  drawText(ctx, text, Math.round(cx - sw / 2) + 3, signY + 2, INK);
}

// What the window sees: a faint sky, the far ridge (Sakar) as an ink line over light dither, a nearer ridge, the
// horizon with the bay below it (a few wave dashes) and a little sailboat.
function bayView(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const horizon = y + 22;
  const farRidge = (i: number) => y + 6 + Math.round(5 * Math.sin(i / 8 + 2.2) + 2 * Math.sin(i / 3) + (i / w) * 2);
  const nearRidge = (i: number) => y + 15 + Math.round(3 * Math.sin(i / 5 + 0.5) + Math.sin(i / 2));
  for (let i = 0; i < w; i++) {
    for (let py = y; py < y + h; py++) {
      const far = farRidge(i);
      const near = nearRidge(i);
      let tone = 0;
      if (py < far) tone = 1.5 * (1 - (py - y) / 9);
      else if (py < horizon) tone = py >= near && i < w * 0.8 ? 6 : 3;
      else tone = py < horizon + 3 ? 4 : py < horizon + 7 ? 2 : 1;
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
  // Water: a few ink dashes.
  for (const [dx, dy, dw] of [
    [3, 3, 4],
    [8, 6, 5],
    [22, 8, 4],
    [4, 9, 3],
  ])
    rect(ctx, INK, x + dx, horizon + dy, dw, 1);
  // The sailboat: a hull and a triangular sail.
  const bx = x + 20;
  const by = horizon + 3;
  rect(ctx, INK, bx - 2, by, 6, 1);
  rect(ctx, INK, bx - 1, by + 1, 4, 1);
  rect(ctx, INK, bx, by - 6, 1, 6);
  for (let r = 0; r < 5; r++) rect(ctx, CREAM, bx + 1, by - 1 - r, Math.max(0, 3 - r), 1);
  for (let r = 0; r < 5; r++) rect(ctx, INK, bx + 1 + Math.max(0, 3 - r), by - 1 - r, 1, 1);
}

function bayWindow(ctx: Ctx) {
  const { x, y, w, h } = WINDOW;
  rect(ctx, INK, x - 2, y - 2, w + 4, h + 4);
  rect(ctx, CREAM, x, y, w, h);
  bayView(ctx, x, y, w, h);
  // Frame bars (thin, so the view reads) and a sill.
  rect(ctx, INK, x + (w >> 1), y, 1, h);
  rect(ctx, INK, x, y + (h >> 1), w, 1);
  rect(ctx, INK, x - 4, y + h + 2, w + 8, 2);
}

function desk(ctx: Ctx) {
  const { left, right, top } = DESK;
  const legs = G - top - 3;
  // Left leg, drawers on the right, and the shadowed kneehole between them.
  shade(ctx, left + 3, top + 3, right - left - 17, legs, 5);
  rect(ctx, INK, left + 1, top + 3, 2, legs);
  box(ctx, right - 14, top + 3, 14, legs);
  shade(ctx, right - 6, top + 4, 5, legs - 2, 3);
  rect(ctx, INK, right - 14, top + 8, 14, 1);
  for (const hy of [top + 5, top + 11]) rect(ctx, INK, right - 10, hy, 5, 1);
  // The top slab, with a lit front edge.
  rect(ctx, INK, left, top, right - left + 1, 3);
  rect(ctx, CREAM, left + 1, top + 1, right - left - 1, 1);
}

// A chunky beige-box computer: a desktop case with a floppy slot under a deep CRT monitor.
function computer(ctx: Ctx) {
  const top = DESK.top;
  const cx = COMPUTER.x;
  const glass = { x: cx - COMPUTER.glass.w / 2, y: G - COMPUTER.glass.top, w: COMPUTER.glass.w, h: COMPUTER.glass.h };
  // The case.
  box(ctx, cx - 14, top - 4, 28, 4);
  rect(ctx, INK, cx - 11, top - 2, 9, 1);
  rect(ctx, INK, cx + 8, top - 3, 3, 2);
  // The monitor: body, dark glass and a shaded right side.
  box(ctx, cx - 10, G - COMPUTER.top, 20, 16);
  shade(ctx, cx + 6, top - 18, 3, 14, 4);
  rect(ctx, INK, glass.x - 1, glass.y - 1, glass.w + 2, glass.h + 2);
  shade(ctx, glass.x, glass.y, glass.w, glass.h, 13);
  // A glint on the glass, and a text cursor.
  rect(ctx, CREAM, glass.x + 1, glass.y + 1, 3, 1);
  rect(ctx, CREAM, glass.x + 1, glass.y + 2, 1, 2);
  rect(ctx, CREAM, glass.x + 4, glass.y + 5, 4, 1);
  // Chin: a vent slot and a power light.
  for (let i = 0; i < 3; i++) rect(ctx, INK, cx - 7 + i * 2, top - 6, 1, 2);
  rect(ctx, INK, cx + 4, top - 6, 2, 2);
  // Keyboard in front of the case (the mug on the right is drawn per-frame by drawOfficeMug).
  rect(ctx, INK, cx - 9, top - 1, 18, 1);
}

function chair(ctx: Ctx) {
  // Side view, facing the desk, clear of it: a padded back on the left, a cushioned seat, a post and a star base.
  box(ctx, 96, G - 27, 4, 17);
  shade(ctx, 97, G - 26, 2, 15, 10);
  // The seat: an ink slab with a cream cushion on top, joined to the back.
  rect(ctx, INK, 96, G - 11, 16, 3);
  rect(ctx, CREAM, 100, G - 10, 11, 1);
  // Post, star base and casters.
  rect(ctx, INK, 103, G - 8, 2, 6);
  rect(ctx, INK, 98, G - 2, 12, 1);
  for (const wx of [98, 103, 108]) rect(ctx, INK, wx, G - 1, 2, 1);
}

function shelf(ctx: Ctx) {
  const left = 160;
  const right = 200;
  const y = G - 50;
  // Books standing in a row, some leaning at the end.
  const books: [number, number, number][] = [
    [3, 8, 0],
    [2, 7, 8],
    [3, 9, 0],
    [2, 7, 5],
    [3, 6, 0],
    [3, 8, 8],
    [2, 7, 0],
  ];
  let x = left + 2;
  for (const [w, h, tone] of books) {
    box(ctx, x, y - h, w, h);
    if (tone && w > 2) shade(ctx, x + 1, y - h + 1, w - 2, h - 2, tone);
    rect(ctx, INK, x, y - h + 2, w, 1);
    x += w;
  }
  // A leaning book at the end, and a small stack lying flat beside it.
  for (let i = 0; i < 7; i++) rect(ctx, INK, x + (i >> 2), y - 1 - i, 2, 1);
  box(ctx, right - 12, y - 3, 10, 3);
  box(ctx, right - 11, y - 6, 8, 3);
  // The plank and its brackets.
  rect(ctx, INK, left, y, right - left, 2);
  for (const bx of [left + 4, right - 6]) for (let i = 0; i < 3; i++) rect(ctx, INK, bx, y + 2 + i, 3 - i, 1);
}

// A lamp hanging over the chair, clear of the prompt that appears above the computer: a cord from the ceiling and a cone shade, lit on the left.
function lamp(ctx: Ctx, cx: number) {
  const top = CEILING + OFFICE_WALL;
  rect(ctx, INK, cx, top, 1, 12);
  for (let i = 0; i < 5; i++) {
    rect(ctx, INK, cx - 2 - i, top + 12 + i, 5 + 2 * i, 1);
    if (i > 0) rect(ctx, CREAM, cx - 1 - i, top + 12 + i, i, 1);
  }
  rect(ctx, INK, cx - 7, top + 17, 15, 1);
  rect(ctx, CREAM, cx - 1, top + 18, 3, 1);
}

// A small olive tree in a terracotta pot: a bent ink trunk with two branches and clusters of small leaves
// (solid ink with a few cream flecks, lit from the left).
function plant(ctx: Ctx, cx: number) {
  const top = G - 8;
  for (let i = 0; i < 18; i++) rect(ctx, INK, cx + Math.round(Math.sin(i / 4)), top - i, 1, 1);
  for (let i = 0; i < 5; i++) {
    rect(ctx, INK, cx - i, top - 11 - i, 1, 1);
    rect(ctx, INK, cx + 1 + i, top - 13 - i, 1, 1);
  }
  const clusters: [number, number, number, number][] = [
    [-6, -17, 3, 2],
    [6, -19, 3, 2],
    [0, -21, 4, 3],
    [-3, -25, 3, 2],
    [3, -26, 3, 2],
  ];
  for (const [dx, dy, rx, ry] of clusters) {
    ellipse(cx + dx, top + dy, rx, ry, (x, y, half) => {
      const lit = x - (cx + dx) < -half / 3 && y < top + dy;
      if (!lit || inked(x, y, 13)) rect(ctx, INK, x, y, 1, 1);
    });
  }
  // Terracotta pot: dithered, with a rim and a lit left side.
  rect(ctx, INK, cx - 5, top, 11, 2);
  rect(ctx, INK, cx - 4, top + 2, 9, 6);
  fillTone(ctx, cx - 3, top + 2, 7, 5, (x) => (x < cx - 1 ? 5 : 9));
}

/**
 * The whole room as one canvas OFFICE_W wide: a closed box with OFFICE_FLOOR_H rows under the floor line, the last
 * OFFICE_WALL of them the bottom wall. `floorDepth` is how many rows the screen has under the line; a screen with
 * fewer than the box needs just shows less floor.
 */
export function createOfficeRoom(exitLabel: string, floorDepth: number): HTMLCanvasElement {
  const depth = Math.min(OFFICE_FLOOR_H, Math.max(8, floorDepth));
  const { canvas, ctx } = createCanvas(OFFICE_W, G + depth);
  shell(ctx, depth);
  if (depth === OFFICE_FLOOR_H) rect(ctx, INK, 0, G + depth - OFFICE_WALL, OFFICE_W, OFFICE_WALL);
  exitDoor(ctx, EXIT_X, exitLabel);
  bayWindow(ctx);
  shelf(ctx);
  lamp(ctx, 106);
  chair(ctx);
  desk(ctx);
  computer(ctx);
  plant(ctx, 198);
  return canvas;
}

/** Alternates between two steam wave phases every ~0.45 s (static with reduced motion). */
export function mugSteamPhase(time: number, reducedMotion: boolean): 0 | 1 {
  if (reducedMotion) return 0;
  return ((Math.floor(time / 0.45) % 2) + 2) % 2 === 0 ? 0 : 1;
}

/**
 * Draws the coffee mug on the desk beside the computer when `state.visible` is true, with a subtle rising ink
 * steam curl when `state.warm` is true. `offsetX` is the screen x of world x = 0, `artY` of world y = 0.
 */
export function drawOfficeMug(
  ctx: Ctx,
  offsetX: number,
  artY: number,
  time: number,
  reducedMotion: boolean,
  state: { visible: boolean; warm: boolean },
) {
  if (!state.visible) return;
  const left = Math.round(offsetX + OFFICE_MUG.x - 2);
  const top = Math.round(artY + OFFICE_MUG.deskTop);
  box(ctx, left, top - 5, 4, 5);
  rect(ctx, INK, left + 4, top - 4, 1, 3);
  if (!state.warm) return;
  const phase = mugSteamPhase(time, reducedMotion);
  const offsets = phase === 0 ? [1, 2, 2, 1, 1] : [2, 1, 1, 2, 2];
  for (let i = 0; i < offsets.length; i++) rect(ctx, INK, left + offsets[i], top - 8 - i, 1, 1);
}

/**
 * Draws the wall light switch beside the exit door: a 5x7 switch plate whose rocker sits up when the lights are on
 * (light theme) and down when they are off (dark/inverted theme).
 */
export function drawLightSwitch(ctx: Ctx, offsetX: number, artY: number, darkMode: boolean) {
  const left = Math.round(offsetX + LIGHT_SWITCH.x - Math.floor(LIGHT_SWITCH.w / 2));
  const top = Math.round(artY + G - LIGHT_SWITCH.top);
  box(ctx, left, top, LIGHT_SWITCH.w, LIGHT_SWITCH.h);
  // Rocker toggle in the middle column: up (rows +2..+3) for lights on, down (rows +3..+4) for lights off.
  rect(ctx, INK, left + 2, top + (darkMode ? 3 : 2), 1, 2);
}

/** A tile of dark dither that fills the screen around the room. */
export function createBackdrop(width: number, height: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(width + 8, height);
  fillToneRows(ctx, 0, 0, width + 8, height, () => 6);
  return canvas;
}
