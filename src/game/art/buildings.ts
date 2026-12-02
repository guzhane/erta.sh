// The three work buildings, drawn procedurally: crisp ink outlines, light dither shading, shadow on the faces
// that point right (light comes from the left). Each is drawn in local coordinates (x from the left edge,
// y from the top) so its dither pattern stays put when the camera moves.

import { fillTone } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";
import { rect } from "../render/shapes.ts";
import { sprite } from "../render/sprite.ts";
import { logos } from "./logos.ts";

export type BuildingId = "yonelis" | "atolye15" | "reyz";

export type ToneFn = number | ((x: number, y: number) => number);

/** A surface the hero can stand on, in world pixels: columns x1..x2-1 at row y (the top edge of the art). */
export type Ledge = { name: string; x1: number; x2: number; y: number };

export type Pen = {
  /** Solid rectangle, local coordinates. */
  fill: (x: number, y: number, w: number, h: number, color: string) => void;
  /** Dithered rectangle; tone may depend on the local x, y. */
  tone: (x: number, y: number, w: number, h: number, tone: ToneFn) => void;
  /** Ink outline of a box with a dithered inside. */
  box: (x: number, y: number, w: number, h: number, tone?: ToneFn) => void;
  dot: (x: number, y: number, color?: string) => void;
};

export function pen(ctx: CanvasRenderingContext2D, left: number, top: number): Pen {
  const fill: Pen["fill"] = (x, y, w, h, color) => rect(ctx, color, left + x, top + y, w, h);
  // The pattern is anchored to the pen's origin, so it stays put on the thing drawn wherever that stands.
  const tone: Pen["tone"] = (x, y, w, h, t) => {
    const at = typeof t === "number" ? () => t : t;
    fillTone(ctx, left + x, top + y, w, h, (px, py) => at(px - left, py - top), -left, -top);
  };
  return {
    fill,
    tone,
    box(x, y, w, h, t = 0) {
      fill(x, y, w, h, INK);
      tone(x + 1, y + 1, w - 2, h - 2, t);
    },
    dot: (x, y, color = INK) => fill(x, y, 1, 1, color),
  };
}

// Logo signs: ink on a cream board with an ink frame. The logo is measured from its rows so sizes can be used without a canvas (tests, layout).
function signSize(id: BuildingId) {
  const rows = logos[id].rows;
  return { w: Math.max(...rows.map((r) => r.length)) + 6, h: rows.length + 6 };
}

/** Draws the board (logo plus a 2px margin and a 1px frame) with its top-left corner at local (x, y). */
function sign(ctx: CanvasRenderingContext2D, p: Pen, left: number, top: number, id: BuildingId, x: number, y: number) {
  const { w, h } = signSize(id);
  p.fill(x, y, w, h, INK);
  p.fill(x + 1, y + 1, w - 2, h - 2, CREAM);
  ctx.drawImage(sprite(logos[id].rows, logos[id].palette), left + x + 3, top + y + 3);
}

const centered = (outer: number, id: BuildingId) => Math.round((outer - signSize(id).w) / 2);

// Wall shading: a faint wash that darkens toward the right-hand edge, where the face turns from the light.
const wall =
  (w: number, base = 1) =>
  (x: number) =>
    base + (x > w - 7 ? 6 : x > w - 12 ? 3 : 0);

// The hero is about 31px tall, so the doors are 30px and the signs hang above them, out of his way.

// ---------- Yöneliş: a small old shop with a tiled gable, shutters and a striped awning ----------
const YW = 64;
const YH = 66;
const Y_ROOF_H = 15;
// The striped awning (its top edge) is the step up to the roof.
const Y_AWNING = { x1: 41, x2: 59, top: YH - 31 };
// Half the gable's width at roof row i (the roof is drawn from this, and so are its ledges).
const yRoofHalf = (i: number) => Math.round((YW / 2) * ((i + 1) / Y_ROOF_H));
// The whole gable can be walked on: the eave line, then a step every third row of tiles up to the ridge. The steps
// are 3 rows apart, low enough for the hero to walk up and down them (STEP_HEIGHT in engine/physics.ts).
const Y_EAVE = { x1: 0, x2: YW, top: Y_ROOF_H - 1 };
// The top step is two rows under the ridge's point, where the gable is wide enough to stand on.
const Y_ROOF_STEPS = [11, 8, 5, 2].map((row, i) => ({
  name: row === 2 ? "ridge" : `roof-${i + 1}`,
  x1: YW / 2 - yRoofHalf(row),
  x2: YW / 2 + yRoofHalf(row),
  top: row,
}));
function yonelis(ctx: CanvasRenderingContext2D, left: number, top: number) {
  const p = pen(ctx, left, top);
  const roofH = Y_ROOF_H;
  // Gable roof: dark tiles in courses, each course's top row (the step the hero stands on) catching the light. The
  // left slope is lit, the right in shadow. Each row's outline reaches the row above, so the slopes are one line.
  for (let i = 0; i < roofH; i++) {
    const half = yRoofHalf(i);
    const x0 = YW / 2 - half;
    const edge = Math.max(2, half - (i > 0 ? yRoofHalf(i - 1) : 0));
    p.fill(x0, i, half * 2, 1, INK);
    if (i > 0 && i < roofH - 1 && half > edge + 1) {
      const course = i % 3 === Y_ROOF_STEPS[0].top % 3;
      p.tone(x0 + edge, i, half * 2 - 2 * edge, 1, (x) => (x > YW / 2 + 4 ? (course ? 5 : 15) : course ? 2 : 12));
    }
  }
  p.fill(0, roofH - 1, YW, 2, INK);
  // Chimney.
  p.box(45, 2, 7, 8, (x) => (x > 48 ? 8 : 2));
  p.fill(44, 1, 9, 2, INK);
  // Walls (old stone): light wash with a few joints.
  p.box(2, roofH + 1, YW - 4, YH - roofH - 1, wall(YW - 4, 2));
  for (let y = roofH + 5; y < YH - 2; y += 6)
    for (let x = 4; x < YW - 6; x += 5) p.dot(x + (Math.floor(y / 6) % 2 === 0 ? 0 : 2), y);
  // Door: centered, with a step. The sign hangs above it.
  const dx = YW / 2 - 6;
  p.box(dx, YH - 30, 13, 30, 0);
  p.tone(dx + 1, YH - 29, 11, 28, (x) => (x > dx + 7 ? 9 : 4));
  p.fill(dx + 3, YH - 27, 7, 10, INK);
  p.tone(dx + 4, YH - 26, 5, 8, 1);
  p.fill(dx + 9, YH - 14, 2, 2, CREAM);
  p.fill(dx - 1, YH - 2, 15, 2, INK);
  sign(ctx, p, left, top, "yonelis", centered(YW, "yonelis"), roofH + 3);
  // Left window with shutters, right window under a striped awning.
  p.box(8, YH - 28, 12, 15, 3);
  p.fill(13, YH - 28, 1, 15, INK);
  p.fill(8, YH - 21, 12, 1, INK);
  p.box(5, YH - 29, 3, 17, 7);
  p.box(20, YH - 29, 3, 17, 9);
  p.box(44, YH - 24, 12, 12, 3);
  p.fill(49, YH - 24, 1, 12, INK);
  for (let i = 0; i < 6; i++) {
    p.fill(41 + i * 3, YH - 31, 3, 6, i % 2 ? INK : CREAM);
    p.fill(41 + i * 3, YH - 31, 3, 1, INK);
    p.fill(41 + i * 3, YH - 26, 3, 1, INK);
  }
  p.fill(41, YH - 31, 1, 6, INK);
  p.fill(58, YH - 31, 1, 6, INK);
  p.tone(42, YH - 25, 16, 2, 9);
  // Barrel by the door.
  p.box(25, YH - 9, 7, 9, (x) => (x > 29 ? 9 : 4));
  p.fill(25, YH - 6, 7, 1, INK);
}

// ---------- Atölye15: an agency studio with a sawtooth skylight roof and big glass ----------
const AW = 84;
const AH = 64;
const A_ROOF_H = 16;
// Sawtooth: three teeth, each with a flat flashing cap 8 wide on top (the cap is what you stand on).
const A_TOOTH = 26;
const A_CAP = 8;
const A_TEETH = [0, 1, 2].map((t) => ({ x1: 3 + t * A_TOOTH, x2: 3 + t * A_TOOTH + A_CAP, top: 0 }));
const aToothW = (i: number) => Math.round(A_CAP + (A_TOOTH - A_CAP) * (i / (A_ROOF_H - 1)));
function atolye15(ctx: CanvasRenderingContext2D, left: number, top: number) {
  const p = pen(ctx, left, top);
  const roofH = A_ROOF_H;
  // Sawtooth roof: three identical bays, each rising vertically on the lit left side (clerestory glass)
  // and sloping smoothly down to the right with a crisp 2px roofline, sitting above one solid ink cornice.
  for (let t = 0; t < 3; t++) {
    const x0 = 3 + t * A_TOOTH;
    for (let i = 0; i < roofH; i++) {
      const w = aToothW(i);
      const edge = Math.max(2, w - (i > 0 ? aToothW(i - 1) : A_CAP));
      p.fill(x0, i, w, 1, INK);
      if (i > 0 && i < roofH - 1) {
        const inner = w - 1 - edge;
        if (inner > 0) {
          // Left 2px catches the light as the vertical skylight glazing; the sloped roof behind it shades darker.
          const glass = Math.min(2, inner);
          p.fill(x0 + 1, i, glass, 1, i === 5 || i === 10 ? INK : CREAM);
          if (inner > glass) {
            const roofX = x0 + 1 + glass;
            const roofW = inner - glass;
            p.tone(roofX, i, roofW, 1, (x) => (x > x0 + Math.floor(w * 0.65) ? 10 : 6));
          }
        }
      }
    }
  }
  p.fill(2, roofH - 1, AW - 4, 3, INK);
  // Body.
  const by = roofH + 2;
  p.box(2, by, AW - 4, AH - by, wall(AW - 4, 1));
  // Big windows either side of the door: glass with a diagonal glint and mullions.
  const glass = (x: number, w: number) => {
    const y = by + 14;
    const h = 28;
    p.box(x, y, w, h, (i) => (i > x + w - 6 ? 6 : 3));
    for (let k = 0; k < 9; k++) {
      p.dot(x + 4 + k, y + h - 6 - k, CREAM);
      p.dot(x + 5 + k, y + h - 6 - k, CREAM);
    }
    p.fill(x + Math.floor(w / 2), y, 1, h, INK);
    p.fill(x, y + 16, w, 1, INK);
  };
  glass(6, 22);
  glass(56, 22);
  // Door.
  const dx = AW / 2 - 6;
  p.box(dx, AH - 30, 13, 30, 0);
  p.fill(dx + 6, AH - 30, 1, 30, INK);
  p.tone(dx + 7, AH - 29, 5, 28, 6);
  p.fill(dx + 4, AH - 16, 1, 3, INK);
  p.fill(dx + 8, AH - 16, 1, 3, INK);
  sign(ctx, p, left, top, "atolye15", centered(AW, "atolye15"), by + 1);
  // A plant in a pot by the door.
  p.fill(dx - 9, AH - 6, 5, 6, INK);
  p.fill(dx - 10, AH - 8, 7, 2, INK);
  p.fill(dx - 8, AH - 14, 1, 6, INK);
  p.fill(dx - 6, AH - 16, 1, 8, INK);
  p.fill(dx - 4, AH - 13, 1, 5, INK);
}

// ---------- Reyz: a modern office, flat roof, a ribbon window and a glass ground floor ----------
const RW = 76;
const RH = 80;
// The whole flat roof, under the rooftop unit.
const R_ROOF = { x1: 0, x2: RW, top: 7 };
function reyz(ctx: CanvasRenderingContext2D, left: number, top: number) {
  const p = pen(ctx, left, top);
  // Rooftop unit and slab.
  p.box(14, 0, 14, 8, (x) => (x > 22 ? 8 : 2));
  for (let x = 16; x < 27; x += 3) p.fill(x, 2, 1, 4, INK);
  p.fill(R_ROOF.x1, R_ROOF.top, RW, 4, INK);
  p.tone(1, 8, RW - 2, 1, 10);
  // Body.
  p.box(3, 11, RW - 6, RH - 11, wall(RW - 6, 1));
  // A ribbon window with a glint per pane.
  p.fill(7, 15, RW - 14, 14, INK);
  for (let i = 0; i < 4; i++) {
    const x = 8 + i * 15;
    p.tone(x, 16, 14, 12, (px) => (px > x + 9 ? 6 : 3));
    for (let k = 0; k < 5; k++) p.dot(x + 3 + k, 24 - k, CREAM);
  }
  // Fascia with the sign, then the glass ground floor.
  p.fill(3, 31, RW - 6, 1, INK);
  sign(ctx, p, left, top, "reyz", centered(RW, "reyz"), 34);
  p.fill(3, 49, RW - 6, 1, INK);
  const dx = RW / 2 - 7;
  p.box(dx, RH - 30, 15, 30, 0);
  p.fill(dx + 7, RH - 30, 1, 30, INK);
  p.tone(dx + 1, RH - 29, 6, 28, 3);
  p.tone(dx + 8, RH - 29, 6, 28, 6);
  p.fill(dx + 5, RH - 16, 1, 3, INK);
  p.fill(dx + 9, RH - 16, 1, 3, INK);
  // Side glazing.
  p.box(7, RH - 30, 20, 30, 3);
  p.fill(17, RH - 30, 1, 30, INK);
  for (let k = 0; k < 8; k++) p.dot(10 + k, RH - 14 - k, CREAM);
  p.box(RW - 27, RH - 30, 20, 30, (x) => (x > RW - 12 ? 7 : 4));
  p.fill(RW - 17, RH - 30, 1, 30, INK);
  // Plinth.
  p.fill(3, RH - 2, RW - 6, 2, INK);
}

type Building = { w: number; h: number; draw: (ctx: CanvasRenderingContext2D, left: number, top: number) => void };
const BUILDINGS: Record<BuildingId, Building> = {
  yonelis: { w: YW, h: YH, draw: yonelis },
  atolye15: { w: AW, h: AH, draw: atolye15 },
  reyz: { w: RW, h: RH, draw: reyz },
};

const LEDGES: Record<BuildingId, readonly { name: string; x1: number; x2: number; top: number }[]> = {
  yonelis: [{ name: "awning", ...Y_AWNING }, { name: "eave", ...Y_EAVE }, ...Y_ROOF_STEPS],
  atolye15: A_TEETH.map((tooth, i) => ({ name: `tooth-${i + 1}`, ...tooth })),
  reyz: [{ name: "roof", ...R_ROOF }],
};

const originOf = (id: BuildingId, x: number, groundY: number) => ({
  left: Math.round(x - BUILDINGS[id].w / 2),
  top: Math.round(groundY - BUILDINGS[id].h),
});

/** The standable surfaces of the building drawn by drawBuilding(ctx, id, x, groundY), in world pixels. */
export function buildingLedges(id: BuildingId, x: number, groundY: number): Ledge[] {
  const { left, top } = originOf(id, x, groundY);
  return LEDGES[id].map((l) => ({ name: l.name, x1: left + l.x1, x2: left + l.x2, y: top + l.top }));
}

export const isBuildingId = (id: string): id is BuildingId => id in BUILDINGS;
export const buildingSize = (id: BuildingId) => ({ w: BUILDINGS[id].w, h: BUILDINGS[id].h });

/** Draws the building centered on x, standing on groundY. */
export function drawBuilding(ctx: CanvasRenderingContext2D, id: BuildingId, x: number, groundY: number) {
  const b = BUILDINGS[id];
  const { left, top } = originOf(id, x, groundY);
  b.draw(ctx, left, top);
}
