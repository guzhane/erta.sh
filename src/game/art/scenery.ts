// Background for the opening scene, in the "subtle shaded" style: light dithered tones behind
// crisp ink outlines. Layers are drawn once into offscreen canvases and scroll at their own speed.

import { GROUND_Y, WORLD_H, WORLD_W } from "../levels/outside.ts";
import { createCanvas, seededRandom } from "../render/canvas.ts";
import { fillToneRows, inked } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";
import { drawForestFloor, forestFloorStart } from "./forest.ts";

// Layers start this far left of world x = 0, so a centered world on a wide screen is still covered.
export const LAYER_MARGIN = 300;
// The layers are built for a screen this wide, in art pixels, and rebuilt wider for a wider one (`createLayers`).
export const MAX_VIEW_W = 720;
// Clouds wrap around a band this wide; a wider screen shows the band again beside itself.
export const CLOUD_BAND = 1200;
// A layer at parallax `speed` shows layer x L at screen L - LAYER_MARGIN - viewX * speed, and viewX runs up to
// WORLD_W - W, so it has to be this wide to never run out of picture on the right of a screen `viewW` wide.
export const layerWidth = (speed: number, viewW = MAX_VIEW_W) =>
  LAYER_MARGIN + Math.max(MAX_VIEW_W, viewW) + Math.ceil(WORLD_W * speed);
// On a screen wider than the world the world is centered, so viewX is negative: (WORLD_W - W) / 2. Once that pulls the
// layer's left end onto the screen, the layer needs this many more columns left of its x = 0 (whole dither cells).
export const layerLead = (speed: number, viewW = MAX_VIEW_W) =>
  8 * Math.ceil(Math.max(0, (speed * (viewW - WORLD_W)) / 2 - LAYER_MARGIN) / 8);
// Where to draw something in a layer so it sits near world x on screen when the player is there
// (for a screen about 400 px wide).
const REF_VIEW_W = 400;
export const layerX = (worldX: number, speed: number) =>
  Math.round(LAYER_MARGIN + worldX * speed + (REF_VIEW_W / 2) * (1 - speed));
// The inverse: which world x a layer x stands for.
const worldXOf = (lx: number, speed: number) => (lx - LAYER_MARGIN - (REF_VIEW_W / 2) * (1 - speed)) / speed;

const SHORE = GROUND_Y - 32;
const SEA_END = GROUND_Y - 14;

/** `lead`: columns in the canvas left of layer x = 0 (see `layerLead`). */
export type Layer = { canvas: HTMLCanvasElement; speed: number; lead: number };

function blank(w: number, h: number) {
  const { canvas, ctx } = createCanvas(w, h);
  ctx.fillStyle = INK;
  return { canvas, ctx };
}

// A layer's canvas for a screen `viewW` wide. Drawing uses layer x: the context is shifted so x = 0 is where it always was.
function blankLayer(speed: number, viewW: number) {
  const lead = layerLead(speed, viewW);
  const width = layerWidth(speed, viewW);
  const { canvas, ctx } = blank(lead + width, WORLD_H);
  ctx.translate(lead, 0);
  return { canvas, ctx, lead, width };
}

// A seed of its own for stretch k of something scattered along x (k = 0 keeps `seed`; k may be negative).
const stretchSeed = (seed: number, k: number) => seed + (k >= 0 ? 2 * k : -2 * k - 1) * 101;

function ellipse(fill: (x: number, y: number) => void, cx: number, cy: number, rx: number, ry: number) {
  for (let y = -ry; y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(1 - (y / ry) ** 2));
    for (let x = -half; x <= half; x++) fill(cx + x, cy + y);
  }
}

// --- Mountains and bay ---------------------------------------------------------------------

// The broad shape of the near ridge (Sakar), without its small bumps; used for light and shadow.
const broadRidge = (x: number) => 15 * Math.sin(x / 47 + 1) + 7 * Math.sin(x / 19) - 26 * Math.exp(-(((x - 400) / 42) ** 2));
const nearRidge = (x: number) => Math.round(SHORE - 28 + broadRidge(x) + 2 * Math.sin(x / 6));
const farRidge = (x: number) => Math.round(SHORE - 34 + 8 * Math.sin(x / 33 + 2) + 4 * Math.sin(x / 13));

// Light comes from the left: slopes facing right sit in shadow.
function mountainTone(x: number, y: number) {
  const slope = broadRidge(x + 3) - broadRidge(x - 3);
  const base = slope > 0.6 ? 4 : slope < -0.6 ? 2 : 3;
  return base + (y - nearRidge(x) > 14 ? 1 : 0);
}

const BAY_SPEED = 0.25;

function bay(viewW: number): Layer {
  const { canvas, ctx, lead, width: LAYER_W } = blankLayer(BAY_SPEED, viewW);
  for (let x = -lead; x < LAYER_W; x++) {
    const far = farRidge(x);
    const near = nearRidge(x);
    // Far range: the faintest tone, no outline. Near range: light shading under an ink ridge line.
    for (let y = far; y < near; y++) if (inked(x, y, 1)) ctx.fillRect(x, y, 1, 1);
    for (let y = near + 1; y < SHORE; y++) if (inked(x, y, mountainTone(x, y))) ctx.fillRect(x, y, 1, 1);
    ctx.fillRect(x, near, 1, 1);
    const next = nearRidge(x + 1);
    if (Math.abs(next - near) > 1) ctx.fillRect(x, Math.min(near, next), 1, Math.abs(next - near));
  }
  ctx.fillRect(-lead, SHORE, lead + LAYER_W, 1);

  // Water: a light shimmer near the far shore that fades out, with a few wave dashes.
  for (let y = SHORE + 1; y < SEA_END; y++) {
    const t = y < SHORE + 5 ? 2 : y < SHORE + 10 ? 1 : 0;
    for (let x = -lead; x < LAYER_W; x++) if (inked(x, y, t)) ctx.fillRect(x, y, 1, 1);
  }
  // The wave dashes are scattered a stretch at a time, so a wider layer adds stretches and moves none.
  const stretch = layerWidth(BAY_SPEED);
  for (let k = Math.floor(-lead / stretch); k * stretch < LAYER_W; k++) {
    const random = seededRandom(stretchSeed(9, k));
    for (let i = 0; i < Math.round(stretch / 17); i++) {
      const y = SHORE + 7 + Math.floor(random() * (SEA_END - SHORE - 8));
      ctx.fillRect(k * stretch + Math.floor(random() * stretch), y, 3 + Math.floor(random() * 4), 1);
    }
  }
  return { canvas, speed: BAY_SPEED, lead };
}

// --- Pines -------------------------------------------------------------------------------

// Red pines: thin leaning trunk, flat layered crown in solid ink with a soft lit top edge.
// `lit`: paint the crown's highlight dots cream (over a backdrop) instead of cutting them out.
export function pine(ctx: CanvasRenderingContext2D, x: number, height: number, lean: number, lit = false) {
  const topY = GROUND_Y - height;
  for (let y = GROUND_Y; y > topY; y--) {
    const t = (GROUND_Y - y) / height;
    ctx.fillRect(Math.round(x + lean * t * t * 10), y, 2, 1);
  }
  const cx = Math.round(x + lean * 10);
  const crown: [number, number, number, number][] = [
    [cx, topY, 17, 4],
    [cx - 10, topY + 5, 9, 3],
    [cx + 11, topY + 4, 10, 3],
    [cx + 2, topY - 4, 9, 3],
  ];
  for (const [ex, ey, rx, ry] of crown) {
    ellipse(
      (px, py) => {
        const highlight = py <= ey - ry + 1 && px < ex + rx / 3;
        if (!highlight || inked(px, py, 13)) ctx.fillRect(px, py, 1, 1);
        else if (lit) {
          ctx.fillStyle = CREAM;
          ctx.fillRect(px, py, 1, 1);
          ctx.fillStyle = INK;
        } else ctx.clearRect(px, py, 1, 1);
      },
      ex,
      ey,
      rx,
      ry,
    );
  }
}

// --- Village -------------------------------------------------------------------------------

// A far hillside above the bay's water, with small houses that sit partly behind its ridge. Everything
// stays above SHORE, so the water band is untouched.
const VILLAGE_SPEED = 0.5;
const HILL_CENTER = 700;
const HILL_HALF = 420;
const HILL_HEIGHT = 24;

function hillHeight(worldX: number): number {
  const t = (worldX - HILL_CENTER) / HILL_HALF;
  return Math.abs(t) >= 1 ? 0 : HILL_HEIGHT * (1 - t * t) ** 2;
}

// Tiny house: ink-framed walls with light shading and a solid gable roof; baseY is the bottom row.
function house(ctx: CanvasRenderingContext2D, x: number, baseY: number, w: number, h: number) {
  const roof = Math.ceil(w / 2);
  for (let y = baseY - h; y < baseY; y++)
    for (let px = x; px < x + w; px++) {
      const edge = px === x || px === x + w - 1 || y === baseY - h;
      ctx.fillStyle = edge || inked(px, y, 3) ? INK : CREAM;
      ctx.fillRect(px, y, 1, 1);
    }
  ctx.fillStyle = INK;
  for (let r = 0; r < roof; r++) {
    const half = Math.min(w + 2, 2 + Math.round((r * (w + 2)) / roof));
    ctx.fillRect(Math.round(x + w / 2 - half / 2), baseY - h - roof + r, half, 1);
  }
}

const HOUSES: [number, number, number][] = [
  [450, 8, 5],
  [500, 7, 5],
  [565, 9, 6],
  [640, 7, 5],
  [705, 9, 6],
  [770, 7, 5],
  [835, 8, 5],
  [900, 7, 5],
];

function village(viewW: number): Layer {
  const { canvas, ctx, lead, width } = blankLayer(VILLAGE_SPEED, viewW);
  const top = (lx: number) => SHORE - Math.round(hillHeight(worldXOf(lx, VILLAGE_SPEED)));
  // Houses first, standing a little below the ridge; the hill is drawn over their feet.
  for (const [wx, w, h] of HOUSES) {
    const lx = layerX(wx, VILLAGE_SPEED);
    house(ctx, lx, top(lx) + 3, w, h);
  }
  for (let x = -lead; x < width; x++) {
    const y0 = top(x);
    if (y0 >= SHORE - 1) continue;
    ctx.fillStyle = CREAM;
    ctx.fillRect(x, y0 + 1, 1, SHORE - 1 - y0);
    ctx.fillStyle = INK;
    for (let y = y0 + 1; y < SHORE; y++) if (inked(x, y, 2)) ctx.fillRect(x, y, 1, 1);
    ctx.fillRect(x, y0, 1, 1);
    const next = Math.min(top(x + 1), SHORE - 1);
    if (Math.abs(next - y0) > 1) ctx.fillRect(x, Math.min(y0, next), 1, Math.abs(next - y0));
  }
  return { canvas, speed: VILLAGE_SPEED, lead };
}

// --- Sky -----------------------------------------------------------------------------------

function cloud(): HTMLCanvasElement {
  const { canvas, ctx } = blank(46, 20);
  const [cx, cy] = [23, 11];
  const blobs: [number, number, number, number][] = [
    [cx, cy, 16, 5],
    [cx - 9, cy + 2, 9, 4],
    [cx + 10, cy + 2, 10, 4],
    [cx - 2, cy - 4, 8, 4],
  ];
  const inside = (x: number, y: number) => blobs.some(([bx, by, rx, ry]) => ((x - bx) / rx) ** 2 + ((y - by) / ry) ** 2 <= 1);
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      // Cream inside (so the sky's dots don't show through), light shading underneath.
      ctx.fillStyle = edge || (y > cy + 3 && inked(x, y, 2)) ? INK : CREAM;
      ctx.fillRect(x, y, 1, 1);
    }
  return canvas;
}

function sun(): HTMLCanvasElement {
  const { canvas, ctx } = blank(33, 33);
  for (let y = -16; y <= 16; y++)
    for (let x = -16; x <= 16; x++) {
      const d = Math.hypot(x, y);
      if (d > 15) continue;
      // A clear ring around the disc keeps the sky's dots off it.
      ctx.fillStyle = d > 9 && d <= 10 ? INK : CREAM;
      ctx.fillRect(x + 16, y + 16, 1, 1);
    }
  return canvas;
}

// A faint wash at the top of the screen, fading smoothly to plain cream.
export function skyWash(width: number): HTMLCanvasElement {
  const height = 36;
  const { canvas, ctx } = blank(width, height);
  fillToneRows(ctx, 0, 0, width, height, (y) => 2.25 * (1 - y / height));
  return canvas;
}

/** The parallax layers, back to front, for a screen `viewW` art pixels wide. */
export function createLayers(viewW = MAX_VIEW_W): Layer[] {
  return [bay(viewW), village(viewW)];
}

export function createScenery() {
  return { layers: createLayers(), cloud: cloud(), sun: sun() };
}

// Clouds drift slowly; positions wrap around CLOUD_BAND.
export const CLOUDS: [x: number, y: number, speed: number][] = [
  [60, 52, 2],
  [300, 34, 1.4],
  [520, 66, 2.6],
  [760, 44, 1.8],
  // Higher up: only tall screens show these.
  [180, -30, 1.2],
  [640, -70, 2.2],
  [900, -10, 1.6],
];

// --- Ground --------------------------------------------------------------------------------

// Rows above the ground line in the ground canvas, for grass.
export const GROUND_LIP = 4;

// How far the ground reaches past each end of the world for a screen `viewW` wide: LAYER_MARGIN, and more (in whole
// dither cells) once a centered world leaves more screen than that on either side.
export const groundMargin = (viewW: number) =>
  LAYER_MARGIN + 8 * Math.ceil(Math.max(0, Math.ceil((viewW - WORLD_W) / 2) - LAYER_MARGIN) / 8);

// The plain, drawn once for the whole world: a 2px ink edge with grass, a light dotted soil
// below, and a few cream stones with ink undersides. Draw it at screen x = (world x 0) - margin.
export function createGround(depth: number, margin = LAYER_MARGIN): HTMLCanvasElement {
  // Drawn in the coordinates of the LAYER_MARGIN ground (world x 0 at LAYER_MARGIN), which a wider margin extends
  // on both sides without moving anything.
  const stretch = WORLD_W + 2 * LAYER_MARGIN;
  const left = LAYER_MARGIN - margin;
  const right = stretch - left;
  const width = right - left;
  const top = GROUND_LIP;
  const { canvas, ctx } = blank(width, depth + top);
  ctx.translate(-left, 0);
  ctx.fillStyle = CREAM;
  ctx.fillRect(left, 0, width, depth + top);
  // The street's soil, up to where the forest floor (below) paints its own.
  const soilEnd = forestFloorStart(LAYER_MARGIN);
  fillToneRows(ctx, left, top + 2, soilEnd - left, depth - 2, (y) => (y < top + 5 ? 6 : y < top + 30 ? 4 : 3));
  ctx.fillStyle = INK;
  ctx.fillRect(left, top, width, 2);
  // Clear the lip so the background shows between the grass blades.
  ctx.clearRect(left, 0, width, top);

  for (let x = left; x < right; x++) {
    const n = (((x * 37) % 23) + 23) % 23;
    if (n === 0) ctx.fillRect(x, top - 2, 1, 2);
    else if (n === 5 || n === 11) ctx.fillRect(x, top - 1, 1, 1);
  }
  const stoneRows = Math.max(1, Math.min(depth - 12, 24));
  for (let k = Math.floor(left / stretch); k * stretch < right; k++) {
    const random = seededRandom(stretchSeed(11, k));
    for (let i = 0; i < Math.round(stretch / 21); i++) {
      const x = k * stretch + Math.floor(random() * stretch);
      const y = top + 8 + Math.floor(random() * stoneRows);
      ctx.fillStyle = CREAM;
      ctx.fillRect(x, y, 4, 2);
      ctx.fillStyle = INK;
      ctx.fillRect(x, y + 2, 4, 1);
    }
  }

  // Under the trees the street's grass turns into the forest path.
  drawForestFloor(ctx, LAYER_MARGIN, top, right, depth);
  return canvas;
}
