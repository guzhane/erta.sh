// A small 1970s tabletop transistor radio on a wooden stand, drawn procedurally in ink and cream.
// When playing, tiny pixel musical notes float upward (a single static note under reduced motion).

import { CREAM, INK } from "../render/palette.ts";
import { sprite } from "../render/sprite.ts";
import { pen } from "./buildings.ts";

export const RADIO_W = 16;
export const RADIO_H = 22;

const palette = { K: INK, e: CREAM };

// 6x7 single eighth note and 7x7 beamed note pair, each carried in a 1px cream halo so they read over pine and dither.
const NOTE_SINGLE = ["..eee.", ".eKKe.", ".eKeKe", ".eKe..", "eKKKe.", "eKKKe.", ".eee.."];

const NOTE_DOUBLE = ["..eeee.", ".eKKKKe", ".eKeeKe", ".eKeeKe", "eKKeKKe", "eKKeKKe", ".ee.ee."];

/** Every sprite grid in this file with its palette (checked by sprites.test.ts). */
export const radioNoteSprites = { grids: [NOTE_SINGLE, NOTE_DOUBLE], palette };

export type RadioNote = { dx: number; dy: number; variant: 0 | 1 };

/** Floating musical note offsets relative to (worldX, groundY). Empty when the radio is off. */
export function radioNotes(time: number, playing: boolean, reducedMotion: boolean): RadioNote[] {
  if (!playing) return [];
  if (reducedMotion) return [{ dx: 5, dy: -37, variant: 0 }];
  const period = 2.4;
  return ([0, 1] as const).map((i) => {
    const phase = (((time / period + i * 0.5) % 1) + 1) % 1;
    const sway = Math.round(Math.sin(phase * Math.PI * 2) * 2);
    return {
      dx: (i === 0 ? -2 : 4) + sway,
      dy: Math.round(-28 - phase * 15),
      variant: i,
    };
  });
}

/** Draws the street radio centered on `worldX`, standing on `groundY` (screen coordinates). */
export function drawRadio(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  groundY: number,
  worldX: number,
  time: number,
  reducedMotion: boolean,
  playing: boolean,
) {
  const left = Math.round(offsetX + worldX - RADIO_W / 2);
  const top = Math.round(groundY - RADIO_H);
  const p = pen(ctx, left, top);

  // Telescoping antenna rising from the back right to row 0 (RADIO_H above ground).
  for (let k = 0; k < 5; k++) p.dot(12 + Math.floor(k / 2), 4 - k);

  // Carrying handle on top of the casing.
  p.fill(4, 3, 8, 1, INK);
  p.dot(4, 4);
  p.dot(11, 4);

  // Radio body (14x9) sitting on the stand, cream-lit on the left with a shaded right side.
  p.box(1, 5, 14, 9, (x) => (x > 10 ? 5 : 0));
  // Speaker grille slats on the left.
  p.fill(3, 7, 5, 1, INK);
  p.fill(3, 9, 5, 1, INK);
  p.fill(3, 11, 5, 1, INK);
  // Tuning dial window on the right: cream needle shifts when playing.
  p.fill(9, 7, 4, 3, INK);
  p.dot(playing ? 11 : 10, 8, CREAM);
  // Power lamp + tuning knob underneath.
  p.fill(9, 11, 2, 1, INK);
  p.dot(12, 11, INK);

  // Wooden stand/crate (16x9) resting on groundY.
  p.box(0, 13, RADIO_W, 9, (x) => (x > 11 ? 7 : 3));
  p.fill(1, 17, RADIO_W - 2, 1, INK);

  const originX = Math.round(offsetX + worldX);
  for (const note of radioNotes(time, playing, reducedMotion)) {
    const img = sprite(note.variant === 0 ? NOTE_SINGLE : NOTE_DOUBLE, palette);
    ctx.drawImage(img, originX + note.dx - Math.floor(img.width / 2), Math.round(groundY) + note.dy - img.height);
  }
}
