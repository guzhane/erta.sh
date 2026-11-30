// Background for the opening scene, in the "subtle shaded" style: light dithered tones behind
// crisp ink outlines. Layers are drawn once into offscreen canvases and scroll at their own speed.

import { GROUND_Y, SHORE_X, WORLD_H, WORLD_W } from "../levels/outside.ts";
import { createCanvas, seededRandom } from "../render/canvas.ts";
import { fillTone, inked } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";

// Layers start this far left of world x = 0, so a centered world on a wide screen is still covered.
export const LAYER_MARGIN = 300;
// The widest screen the layers must cover, in art pixels.
export const MAX_VIEW_W = 720;
// Clouds wrap around a band wider than any screen.
export const CLOUD_BAND = 1200;
// A layer at parallax `speed` shows layer x L at screen L - LAYER_MARGIN - viewX * speed, and viewX runs up to
// WORLD_W - W, so it has to be this wide to never run out of picture at either end.
export const layerWidth = (speed: number) => LAYER_MARGIN + MAX_VIEW_W + Math.ceil(WORLD_W * speed);
// Where to draw something in a layer so it sits near world x on screen when the player is there
// (for a screen about 400 px wide).
const REF_VIEW_W = 400;
export const layerX = (worldX: number, speed: number) =>
  Math.round(LAYER_MARGIN + worldX * speed + (REF_VIEW_W / 2) * (1 - speed));
// The inverse: which world x a layer x stands for.
const worldXOf = (lx: number, speed: number) => (lx - LAYER_MARGIN - (REF_VIEW_W / 2) * (1 - speed)) / speed;

const SHORE = GROUND_Y - 32;
const SEA_END = GROUND_Y - 14;

export type Layer = { canvas: HTMLCanvasElement; speed: number };

function blank(w: number, h: number) {
  const { canvas, ctx } = createCanvas(w, h);
  ctx.fillStyle = INK;
  return { canvas, ctx };
}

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

function bay(): Layer {
  const LAYER_W = layerWidth(BAY_SPEED);
  const { canvas, ctx } = blank(LAYER_W, WORLD_H);
  for (let x = 0; x < LAYER_W; x++) {
    const far = farRidge(x);
    const near = nearRidge(x);
    // Far range: the faintest tone, no outline. Near range: light shading under an ink ridge line.
    for (let y = far; y < near; y++) if (inked(x, y, 1)) ctx.fillRect(x, y, 1, 1);
    for (let y = near + 1; y < SHORE; y++) if (inked(x, y, mountainTone(x, y))) ctx.fillRect(x, y, 1, 1);
    ctx.fillRect(x, near, 1, 1);
    const next = nearRidge(x + 1);
    if (Math.abs(next - near) > 1) ctx.fillRect(x, Math.min(near, next), 1, Math.abs(next - near));
  }
  ctx.fillRect(0, SHORE, LAYER_W, 1);

  // Water: a light shimmer near the far shore that fades out, with a few wave dashes.
  for (let y = SHORE + 1; y < SEA_END; y++) {
    const t = y < SHORE + 5 ? 2 : y < SHORE + 10 ? 1 : 0;
    for (let x = 0; x < LAYER_W; x++) if (inked(x, y, t)) ctx.fillRect(x, y, 1, 1);
  }
  const random = seededRandom(9);
  for (let i = 0; i < Math.round(LAYER_W / 17); i++) {
    const y = SHORE + 7 + Math.floor(random() * (SEA_END - SHORE - 8));
    ctx.fillRect(Math.floor(random() * LAYER_W), y, 3 + Math.floor(random() * 4), 1);
  }
  return { canvas, speed: BAY_SPEED };
}

// --- Pines -------------------------------------------------------------------------------

// Red pines: thin leaning trunk, flat layered crown in solid ink with a soft lit top edge.
function pine(ctx: CanvasRenderingContext2D, x: number, height: number, lean: number) {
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
        else ctx.clearRect(px, py, 1, 1);
      },
      ex,
      ey,
      rx,
      ry,
    );
  }
}

const PINE_SPEED = 0.7;

// World x, height, lean: dense around the start and the work stops, one lone pine by the office,
// few near the water.
const PINES: [number, number, number][] = [
  [150, 54, -0.5],
  [215, 62, -1],
  [390, 70, 0.6],
  [525, 58, 1],
  [810, 66, -0.6],
  [1090, 56, 0.8],
];

function pines(): Layer {
  const { canvas, ctx } = blank(layerWidth(PINE_SPEED), WORLD_H);
  for (const [x, height, lean] of PINES) pine(ctx, layerX(x, PINE_SPEED), height, lean);
  return { canvas, speed: PINE_SPEED };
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

function village(): Layer {
  const { canvas, ctx } = blank(layerWidth(VILLAGE_SPEED), WORLD_H);
  const top = (lx: number) => SHORE - Math.round(hillHeight(worldXOf(lx, VILLAGE_SPEED)));
  // Houses first, standing a little below the ridge; the hill is drawn over their feet.
  for (const [wx, w, h] of HOUSES) {
    const lx = layerX(wx, VILLAGE_SPEED);
    house(ctx, lx, top(lx) + 3, w, h);
  }
  for (let x = 0; x < canvas.width; x++) {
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
  return { canvas, speed: VILLAGE_SPEED };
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
  fillTone(ctx, 0, 0, width, height, (_x, y) => 2.25 * (1 - y / height));
  return canvas;
}

export function createScenery() {
  return { layers: [bay(), village(), pines()], cloud: cloud(), sun: sun() };
}

// Clouds drift slowly; positions wrap around a band wider than any screen.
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

// The plain, drawn once for the whole world: a 2px ink edge with grass, a light dotted soil
// below, and a few cream stones with ink undersides. Draw it at screen x = (world x 0) - LAYER_MARGIN.
export function createGround(depth: number): HTMLCanvasElement {
  const width = WORLD_W + 2 * LAYER_MARGIN;
  const top = GROUND_LIP;
  const { canvas, ctx } = blank(width, depth + top);
  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, width, depth + top);
  fillTone(ctx, 0, top + 2, width, depth - 2, (_x, y) => (y < top + 5 ? 6 : y < top + 30 ? 4 : 3));
  ctx.fillStyle = INK;
  ctx.fillRect(0, top, width, 2);
  // Clear the lip so the background shows between the grass blades.
  ctx.clearRect(0, 0, width, top);

  for (let x = 0; x < width; x++) {
    const n = (x * 37) % 23;
    if (n === 0) ctx.fillRect(x, top - 2, 1, 2);
    else if (n === 5 || n === 11) ctx.fillRect(x, top - 1, 1, 1);
  }
  const random = seededRandom(11);
  const stoneRows = Math.max(1, Math.min(depth - 12, 24));
  for (let i = 0; i < Math.round(width / 21); i++) {
    const x = Math.floor(random() * width);
    const y = top + 8 + Math.floor(random() * stoneRows);
    ctx.fillStyle = CREAM;
    ctx.fillRect(x, y, 4, 2);
    ctx.fillStyle = INK;
    ctx.fillRect(x, y + 2, 4, 1);
  }

  // Past the bank there is no ground: open water, a little lower than the plain.
  const bank = LAYER_MARGIN + SHORE_X;
  ctx.clearRect(bank, 0, width - bank, depth + top);
  ctx.fillStyle = INK;
  ctx.fillRect(bank - 2, top, 2, 8);
  fillTone(ctx, bank, top + 8, width - bank, depth - 8, (_x, y) => (y < top + 14 ? 3 : 2));
  ctx.fillRect(bank, top + 8, width - bank, 1);
  const waves = seededRandom(5);
  for (let i = 0; i < 40; i++) {
    const wy = top + 11 + Math.floor(waves() * Math.max(1, Math.min(depth - 14, 30)));
    ctx.clearRect(bank + 2 + Math.floor(waves() * (width - bank - 12)), wy - 1, 8, 3);
  }
  ctx.fillStyle = INK;
  for (let wy = top + 12; wy < top + 12 + Math.min(depth - 14, 30); wy += 5)
    for (let wx = bank + 3 + (wy % 3) * 5; wx < width - 8; wx += 17) ctx.fillRect(wx, wy, 5, 1);
  return canvas;
}
