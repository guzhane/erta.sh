// Roke Knoll and Lookfar: a lush, Miyazaki-inspired Earthsea pixel-art sanctuary past the left edge of the office roof.
// Uses the curated ROKE_PALETTE (src/game/render/palette.ts) with whole-pixel coordinates and ordered dithering,
// while the hero stays strictly ink and cream.

import { LOOKFAR_BOAT_X, ROKE_GROUND_Y, ROKE_MAGE_X, ROKE_SHORE_X, ROKE_TREE_X, ROKE_W } from "../levels/roke.ts";
import { createCanvas } from "../render/canvas.ts";
import { inked } from "../render/dither.ts";
import { CREAM, INK, ROKE_PALETTE as P } from "../render/palette.ts";
import { drawText, textWidth } from "../render/pixel-font.ts";
import { rect } from "../render/shapes.ts";
import { sprite } from "../render/sprite.ts";

type Ctx = CanvasRenderingContext2D;

/** Sea horizon y in world pixels. */
export const ROKE_HORIZON_Y = 158;
/** World-x origin of the cached static mountain island canvas. */
export const ROKE_MOUNTAIN_LEFT = -24;
/** Height of the cached static mountain island canvas above the horizon. */
export const ROKE_MOUNTAIN_H = 52;
/** World-x origin of the cached static knoll/tree/jetty canvas. */
export const ROKE_WORLD_LEFT = 80;
/** Height of Lookfar's mast & sail above the ground line, so the E prompt floats cleanly above it. */
export const LOOKFAR_PROMPT_H = 56;

const MAGE_PALETTE: Record<string, string> = {
  K: INK,
  c: P.cloakMid, // traveler's cloak shadow
  l: P.cloakLit, // traveler's cloak lit shoulder & collar
  s: P.woodLit, // warm copper-brown Earthsea skin
  r: P.skyHorizon, // pale cheek scar & warm highlight
  m: P.woodMid, // belt, shadow & yew staff midtone
  d: P.woodDark, // dark hair, boots & yew staff shadow
  w: P.woodLit, // yew staff lit edge
  t: P.stoneLit, // light linen tunic
  u: P.stoneShade, // silver temple streak, trousers & tunic shade
  g: P.flowerGold, // glowing staff rune & cloak clasp
  h: P.cloudLit, // mage-light core
};

const mirrorRows = (rows: readonly string[]): string[] => rows.map((row) => [...row].reverse().join(""));

// Sparrowhawk (Ged), Archmage of Roke (24x37), facing left toward the sea and Lookfar:
// bare-headed with wind-swept dark hair, bronze skin with his cheek scar, an open high-collared
// indigo traveler's cloak billowing in the sea breeze over a belted tunic and boots, gripping a
// tall yew staff topped with softly glowing mage-light.
const MAGE_REST: string[] = [
  "..h.....................",
  ".hgh....................",
  ".wgd....................",
  ".Kmd.....KKKKK..........",
  "..wd...KKdddddKK........",
  "..wd..KdddddddddKK......",
  "..wd..KddKddduudddK.....",
  "..wd..KsssddduddddKK....",
  "..wd..KKKssssdddddK.....",
  "..wd..KsKsssmssddKK.....",
  "..wd.KsssssrssdddK......",
  "..wd..KssmssssKddK......",
  "..wd...KssssmKKdK.......",
  "..wd....KKKKKllKK.......",
  "..wd...KKlgKclllK.......",
  "..wd..KlllKclllccK......",
  "..wd.KllcKtcllccccK.....",
  ".KssKllKtttcllccccK.....",
  ".KssKKKttttcllcccccK....",
  "..wd..KttttcllcccccK....",
  "..wd..KttttcllccccccK...",
  "..wd..KtttKcllccccccK...",
  "..wd..KmgmmcllcccccccK..",
  "..wd..KddddcllcccccccK..",
  "..wd..KtttuKllcccccccK..",
  "..wd..KtttuKllccclccccK.",
  "..wd..KuuuuKllccclccccK.",
  "..wd..KKKKKKllccclccccK.",
  "..wd...KuuKuuKccclccccK.",
  "..wd...KuuKuuKccclccccK.",
  "..wd...KuuK.KuKccclccK..",
  "..wd...KuuK.KuKcccccK...",
  "..wd..KdmK...KdmKccK....",
  "..wd..KddK...KddKKK.....",
  "..wd..KddK...KddK.......",
  "..wd.KdddK..KdddK.......",
  "..KK.KKKKK..KKKKK.......",
];

const MAGE_BLINK: string[] = MAGE_REST.map((row, i) => (i === 9 ? "..wd..KsssssmssddKK....." : row));

export const MAGE_W = MAGE_REST[0].length;
export const MAGE_H = MAGE_REST.length;
export const MAGE_ANCHOR = 11;

/** World-space bounding box of Sparrowhawk, for speech-bubble collision avoidance. */
export function sparrowhawkBox(groundY: number = ROKE_GROUND_Y) {
  const left = ROKE_MAGE_X - MAGE_ANCHOR;
  return { left, top: groundY - MAGE_H, right: left + MAGE_W, bottom: groundY };
}

/** World-space head point above Sparrowhawk where his speech bubble points. */
export function sparrowhawkHead(groundY: number = ROKE_GROUND_Y) {
  return { x: ROKE_MAGE_X, y: groundY - MAGE_H - 2 };
}

// Detailed russet-and-cream sparrowhawk perched on the wind-bent tree (10x8), looking left toward the sea.
const HAWK_PALETTE: Record<string, string> = {
  K: INK,
  w: P.woodMid,
  d: P.woodDark,
  c: P.cloudLit,
  g: P.flowerGold,
};

const HAWK_SPRITE: string[] = mirrorRows([
  "....KK....",
  "...KwwK...",
  "...KwgKK..",
  "..KwcwwK..",
  ".KddccwK..",
  "KddKwwK...",
  "...K.K....",
  "...K.K....",
]);

/** Helper: Bayer-dithered blend between two colors at pixel (x, y) with `tone` in 0..16 (0 = colorA, 16 = colorB). */
function ditherColor(x: number, y: number, colorA: string, colorB: string, tone: number): string {
  return inked(x, y, tone) ? colorB : colorA;
}

/** Paints a sculpted, multi-layered Miyazaki cumulus cloud bank (no harsh outlines). */
function drawCumulus(ctx: Ctx, baseX: number, baseY: number, lobes: readonly [number, number, number, number][]) {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [dx, dy, rx, ry] of lobes) {
    minX = Math.min(minX, baseX + dx - rx);
    maxX = Math.max(maxX, baseX + dx + rx);
    minY = Math.min(minY, baseY + dy - ry);
    maxY = Math.max(maxY, baseY + dy + ry);
  }
  const x0 = Math.floor(minX);
  const x1 = Math.ceil(maxX);
  const y0 = Math.floor(minY);
  const y1 = Math.ceil(maxY);

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      // Find the lobe this pixel sits deepest inside, and compute vertical + horizontal light shading.
      let bestDepth = -1;
      let litScore = 0;
      for (const [dx, dy, rx, ry] of lobes) {
        const nx = (px - (baseX + dx)) / rx;
        const ny = (py - (baseY + dy)) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 <= 1) {
          const depth = 1 - d2;
          if (depth > bestDepth) {
            bestDepth = depth;
            // Sunlight comes from upper-left: top-left of each lobe is bright cream-white, bottom-right is cool periwinkle.
            litScore = -ny * 0.72 - nx * 0.32;
          }
        }
      }
      if (bestDepth < 0) continue;
      // Overall height in the cloud bank also shifts from warm sunlit top to cool flat base.
      const heightFrac = (baseY - py) / Math.max(1, baseY - y0);
      const light = litScore * 0.65 + heightFrac * 0.55;
      let color: string;
      if (light > 0.42) color = P.cloudLit;
      else if (light > 0.24) color = ditherColor(px, py, P.cloudMid, P.cloudLit, Math.round(((light - 0.24) / 0.18) * 16));
      else if (light > -0.04) color = P.cloudMid;
      else if (light > -0.22) color = ditherColor(px, py, P.cloudShade, P.cloudMid, Math.round(((light + 0.22) / 0.18) * 16));
      else color = P.cloudShade;
      rect(ctx, color, px, py, 1, 1);
    }
  }
}

const rgbCache = new Map<string, readonly [number, number, number]>();

function hexRgb(hex: string): readonly [number, number, number] {
  const cached = rgbCache.get(hex);
  if (cached) return cached;
  const n = Number.parseInt(hex.slice(1), 16);
  const rgb: readonly [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, rgb);
  return rgb;
}

/** Builds the static golden-hour Ghibli sky, sun, towering cumulus clouds, and dithered Archipelago sea. */
export function createRokeBackdrop(W: number, H: number, artY: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(W, H);
  const horizonY = Math.min(H, Math.max(0, artY + ROKE_HORIZON_Y));

  // Paint both the sky and sea Bayer-dithered gradients directly into ImageData (one blit instead of W*H fillRects).
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const skyZenith = hexRgb(P.skyZenith);
  const skyMid = hexRgb(P.skyMid);
  const skyLow = hexRgb(P.skyLow);
  const skyHorizon = hexRgb(P.skyHorizon);
  const seaDeep = hexRgb(P.seaDeep);
  const seaMid = hexRgb(P.seaMid);
  const seaShallow = hexRgb(P.seaShallow);

  for (let y = 0; y < horizonY; y++) {
    const t = y / Math.max(1, horizonY);
    const rowOff = y * W * 4;
    let colorA: readonly [number, number, number];
    let colorB: readonly [number, number, number];
    let tone: number;
    if (t < 0.28) {
      colorA = skyZenith;
      colorB = skyMid;
      tone = Math.round((t / 0.28) * 16);
    } else if (t < 0.68) {
      colorA = skyMid;
      colorB = skyLow;
      tone = Math.round(((t - 0.28) / 0.4) * 16);
    } else {
      colorA = skyLow;
      colorB = skyHorizon;
      tone = Math.round(((t - 0.68) / 0.32) * 16);
    }
    for (let x = 0; x < W; x++) {
      const rgb = inked(x, y, tone) ? colorB : colorA;
      const idx = rowOff + x * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = 255;
    }
  }

  const seaH = Math.max(0, H - horizonY);
  for (let dy = 0; dy < seaH; dy++) {
    const y = horizonY + dy;
    const depth = dy / Math.max(1, seaH);
    const rowOff = y * W * 4;
    let colorA: readonly [number, number, number];
    let colorB: readonly [number, number, number];
    let tone: number;
    if (dy === 0) {
      colorA = seaDeep;
      colorB = seaDeep;
      tone = 0;
    } else if (depth < 0.34) {
      colorA = seaDeep;
      colorB = seaMid;
      tone = Math.round((depth / 0.34) * 16);
    } else if (depth < 0.72) {
      colorA = seaMid;
      colorB = seaShallow;
      tone = Math.round(((depth - 0.34) / 0.38) * 16);
    } else {
      colorA = seaShallow;
      colorB = seaShallow;
      tone = 0;
    }
    for (let x = 0; x < W; x++) {
      const rgb = tone > 0 && inked(x, y, tone) ? colorB : colorA;
      const idx = rowOff + x * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Soft golden afternoon sun hanging above the western sea (left).
  const sunX = Math.round(W * 0.18);
  const sunY = Math.max(24, horizonY - 96);
  for (let dy = -22; dy <= 22; dy++) {
    for (let dx = -22; dx <= 22; dx++) {
      const dist = Math.hypot(dx, dy);
      const px = sunX + dx;
      const py = sunY + dy;
      if (px < 0 || px >= W || py < 0 || py >= horizonY) continue;
      if (dist <= 7) rect(ctx, P.cloudLit, px, py, 1, 1);
      else if (dist <= 11) {
        if (inked(px, py, Math.round(((11 - dist) / 4) * 16))) rect(ctx, P.flowerGold, px, py, 1, 1);
      } else if (dist <= 20) {
        if (inked(px, py, Math.round(((20 - dist) / 9) * 8))) rect(ctx, P.skyHorizon, px, py, 1, 1);
      }
    }
  }

  // Towering Miyazaki cumulus cloud bank rising majestically from the horizon on the left-center.
  drawCumulus(ctx, Math.round(W * 0.34), horizonY - 2, [
    [-44, -8, 22, 12],
    [-22, -16, 26, 18],
    [2, -32, 24, 22],
    [16, -46, 17, 16],
    [28, -24, 24, 18],
    [52, -12, 22, 13],
    [4, -12, 34, 14],
  ]);

  // Second softer drifting cumulus bank further right behind the wind-bent tree.
  drawCumulus(ctx, Math.round(W * 0.8), horizonY - 12, [
    [-30, -6, 20, 10],
    [-8, -18, 22, 15],
    [14, -26, 18, 14],
    [32, -12, 22, 12],
    [6, -8, 28, 10],
  ]);

  // Small high wisp cloud near upper right.
  drawCumulus(ctx, Math.round(W * 0.64), Math.max(24, horizonY - 110), [
    [-12, 0, 12, 5],
    [2, -3, 14, 6],
    [15, 1, 10, 4],
  ]);

  return canvas;
}

/** Evaluates a piecewise-linear macro ridgeline from sorted [dx, height] control points. */
function ridgeHeight(dx: number, points: readonly [number, number][]): number {
  if (dx <= points[0][0] || dx >= points[points.length - 1][0]) return 0;
  for (let i = 1; i < points.length; i++) {
    const [x0, h0] = points[i - 1];
    const [x1, h1] = points[i];
    if (dx <= x1) {
      const t = (dx - x0) / Math.max(1, x1 - x0);
      return h0 + (h1 - h0) * t;
    }
  }
  return 0;
}

/** Deterministic smooth value noise in [-1, 1] for organic crags, ridges, and rock strata. */
function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

function noise1(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i) * (1 - u) + hash1(i + 1) * u;
}

function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash1(ix + iy * 57);
  const b = hash1(ix + 1 + iy * 57);
  const c = hash1(ix + (iy + 1) * 57);
  const d = hash1(ix + 1 + (iy + 1) * 57);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

type MountainStyle = {
  snow?: string;
  rockLit: string;
  rockMid: string;
  rockShade: string;
  rockDeep: string;
  forestLit?: string;
  forestMid?: string;
  forestShade?: string;
  cliff?: string;
  mist: string;
  foam?: string;
  seed: number;
};

/**
 * Paints a detailed, Miyazaki-inspired mountain island with multi-octave craggy ridgelines, meandering arêtes
 * and gullies, stratified sunlit rock faces, snow/granite summit patches, forested lower slopes, and sea mist.
 */
function drawDetailedMountain(
  ctx: Ctx,
  cx: number,
  horizonY: number,
  W: number,
  profile: readonly [number, number][],
  spines: readonly { x: number; slope: number; reach: number; curve: number }[],
  style: MountainStyle,
) {
  const minDx = profile[0][0];
  const maxDx = profile[profile.length - 1][0];
  const maxH = Math.max(...profile.map(([, h]) => h));

  // Precompute the jagged multi-octave height for every column so slopes and crags stay coherent.
  const heights = new Map<number, number>();
  for (let dx = minDx; dx <= maxDx; dx++) {
    const base = ridgeHeight(dx, profile);
    if (base <= 0) {
      heights.set(dx, 0);
      continue;
    }
    const edgeFade = Math.min(1, base / 8);
    const crag = (noise1(dx * 0.16 + style.seed) * 2.4 + noise1(dx * 0.42 + style.seed * 3.1) * 1.1) * edgeFade;
    heights.set(dx, Math.max(1, Math.round(base + crag)));
  }

  for (let dx = minDx; dx <= maxDx; dx++) {
    const px = cx + dx;
    if (px < 0 || px >= W) continue;
    const h = heights.get(dx) ?? 0;
    if (h <= 0) continue;

    const hLeft = heights.get(dx - 1) ?? 0;
    const hRight = heights.get(dx + 1) ?? 0;
    const slope = (hRight - hLeft) * 0.5;

    for (let py = horizonY - h; py < horizonY; py++) {
      const fromTop = py - (horizonY - h);
      const fromBase = horizonY - py;
      const elev = fromBase / Math.max(1, maxH);

      // Meandering mountain spines & gullies create organic sunlit west facets and deep shadowed east ravines.
      let shade = slope < -0.35 ? 0.52 : slope > 0.35 ? -0.45 : 0.0;
      let onRidgeCrest = false;
      for (const sp of spines) {
        const meander = Math.sin(fromTop * 0.22 + sp.curve) * 2.6 + noise1(fromTop * 0.18 + sp.x) * 1.8;
        const spineX = sp.x + fromTop * sp.slope + meander;
        const d = dx - spineX;
        if (Math.abs(d) < sp.reach) {
          const influence = 1 - Math.abs(d) / sp.reach;
          if (Math.abs(d) <= 1.1) onRidgeCrest = true;
          if (d > 0) shade = Math.max(shade, 0.3 + influence * 0.65);
          else shade = Math.min(shade, -0.25 - influence * 0.65);
        }
      }

      // Layered rock strata & fissure noise for realistic geological texture.
      const strata = noise2(dx * 0.14 + style.seed, py * 0.38) * 0.38;
      const fissure = noise2(dx * 0.35 - style.seed, py * 0.16) * 0.24;
      const s = shade + strata + fissure;

      // Waterline surf foam & atmospheric sea mist at the very base.
      if (style.foam && fromBase === 1 && (dx + Math.round(style.seed)) % 5 !== 0) {
        rect(ctx, style.foam, px, py, 1, 1);
        continue;
      }
      if (fromBase <= 4 && inked(px, py, (5 - fromBase) * 2)) {
        rect(ctx, style.mist, px, py, 1, 1);
        continue;
      }

      // Lush forested foothills & rocky sea-cliffs on the lower slopes of the near mountain.
      const treeLine = 0.26 + noise1(dx * 0.11 + style.seed * 2) * 0.08;
      if (style.forestMid && style.forestShade && elev < treeLine && fromTop > 4) {
        if (style.cliff && fromBase <= 4 && s > 0.1) {
          rect(ctx, style.cliff, px, py, 1, 1);
          continue;
        }
        const canopy = noise2(dx * 0.45, py * 0.45);
        const fShade = s + canopy * 0.35;
        let fCol: string;
        if (style.forestLit && fShade < -0.35) fCol = style.forestLit;
        else if (fShade < 0.1)
          fCol = ditherColor(px, py, style.forestMid, style.forestShade, Math.round(((fShade + 0.35) / 0.45) * 10));
        else fCol = style.forestShade;
        rect(ctx, fCol, px, py, 1, 1);
        continue;
      }

      // High alpine snow / pale granite patches tucked naturally along sunlit ridges and upper gullies.
      if (style.snow && elev > 0.62 && (fromTop <= 4 || onRidgeCrest) && s < 0.05) {
        const snowEdge = elev > 0.74 || fromTop <= 2 || inked(px, py, 10);
        rect(ctx, snowEdge ? style.snow : style.rockLit, px, py, 1, 1);
        continue;
      }

      // Main stratified rock shading (4 tones with smooth Bayer dithering between rocky ledges).
      let color: string;
      if (s < -0.38) {
        color = style.rockLit;
      } else if (s < 0.04) {
        color = ditherColor(px, py, style.rockLit, style.rockMid, Math.round(((s + 0.38) / 0.42) * 16));
      } else if (s < 0.44) {
        color = ditherColor(px, py, style.rockMid, style.rockShade, Math.round(((s - 0.04) / 0.4) * 16));
      } else {
        color = ditherColor(px, py, style.rockShade, style.rockDeep, Math.round(Math.min(1, (s - 0.44) / 0.42) * 16));
      }
      rect(ctx, color, px, py, 1, 1);
    }
  }
}

/** Bakes the static distant Archipelago islands and Mount Gont once in world coordinates. */
export function createRokeMountains(): HTMLCanvasElement {
  const mountainW = 134 + 52 + 1 - ROKE_MOUNTAIN_LEFT; // 211 px, covering [-24 .. 186]
  const { canvas, ctx } = createCanvas(mountainW, ROKE_MOUNTAIN_H);
  const horizonY = ROKE_MOUNTAIN_H;

  // Far misty archipelago range (atmospheric peaks & saddles receding behind the cumulus clouds).
  drawDetailedMountain(
    ctx,
    134 - ROKE_MOUNTAIN_LEFT,
    horizonY,
    mountainW,
    [
      [-52, 0],
      [-40, 8],
      [-30, 14],
      [-21, 11],
      [-10, 23],
      [-3, 25],
      [4, 19],
      [12, 14],
      [22, 19],
      [31, 13],
      [42, 6],
      [52, 0],
    ],
    [
      { x: -3, slope: 0.38, reach: 18, curve: 1.1 },
      { x: 22, slope: 0.34, reach: 14, curve: 2.7 },
      { x: -30, slope: 0.3, reach: 10, curve: 0.4 },
    ],
    {
      snow: P.cloudMid,
      rockLit: P.cloudShade,
      rockMid: P.isleFar,
      rockShade: P.isleNear,
      rockDeep: P.cloakMid,
      mist: P.skyLow,
      seed: 3.7,
    },
  );

  // Near majestic Earthsea mountain massif on the left (Mount Gont: craggy twin summits, stratified cliffs,
  // forested foothills, sea cliffs, and a thin wisp of cloud curling across its waist).
  drawDetailedMountain(
    ctx,
    36 - ROKE_MOUNTAIN_LEFT,
    horizonY,
    mountainW,
    [
      [-60, 0],
      [-48, 12],
      [-38, 21],
      [-28, 17],
      [-18, 27],
      [-9, 39],
      [-2, 43],
      [5, 34],
      [14, 37],
      [23, 25],
      [34, 18],
      [46, 9],
      [58, 0],
    ],
    [
      { x: -2, slope: 0.42, reach: 24, curve: 0.8 },
      { x: 14, slope: 0.45, reach: 18, curve: 2.3 },
      { x: -18, slope: 0.36, reach: 14, curve: 4.1 },
      { x: -38, slope: 0.32, reach: 12, curve: 1.7 },
    ],
    {
      snow: P.cloudLit,
      rockLit: P.stoneLit,
      rockMid: P.isleFar,
      rockShade: P.isleNear,
      rockDeep: P.cloakMid,
      forestLit: P.grassMid,
      forestMid: P.grassDeep,
      forestShade: P.grassShade,
      cliff: P.woodDark,
      mist: P.skyLow,
      foam: P.seaFoam,
      seed: 1.4,
    },
  );

  return canvas;
}

/** Draws only the animated elements over the baked backdrop & mountains (mist wisp, distant sail, sun-path shimmer, wave glints). */
export function drawRokeSeaMotion(
  ctx: Ctx,
  offsetX: number,
  artY: number,
  W: number,
  H: number,
  time: number,
  reducedMotion: boolean,
) {
  const horizonY = artY + ROKE_HORIZON_Y;

  // Delicate Miyazaki mist wisp curling lazily across the mountain's middle saddle.
  const wispX = offsetX + 28 + (reducedMotion ? 0 : Math.round(Math.sin(time * 0.25) * 2));
  const wispY = horizonY - 14;
  for (let dx = -16; dx <= 18; dx++) {
    const px = wispX + dx;
    if (px < 0 || px >= W) continue;
    const t = 1 - Math.abs(dx) / 18;
    if (t > 0.25 && inked(px, wispY, Math.round(t * 14))) rect(ctx, P.cloudLit, px, wispY, 1, 1);
    if (t > 0.45 && inked(px, wispY + 1, Math.round(t * 10))) rect(ctx, P.cloudMid, px, wispY + 1, 1, 1);
  }

  // Tiny distant white sail gliding in the calm channel between the island peaks.
  const farSailX = offsetX + 94 + (reducedMotion ? 0 : Math.round(Math.sin(time * 0.15) * 3));
  if (farSailX >= 0 && farSailX < W - 3) {
    rect(ctx, P.cloudLit, farSailX, horizonY - 4, 1, 3);
    rect(ctx, P.cloudLit, farSailX + 1, horizonY - 3, 1, 2);
    rect(ctx, P.isleNear, farSailX - 1, horizonY - 1, 4, 1);
  }

  // Shimmering golden-cream sun-path on the water beneath the afternoon sun.
  const sunX = Math.round(W * 0.18);
  const phase = reducedMotion ? 0 : Math.floor(time * 2.2);
  for (let i = 0; i < 14; i++) {
    const dy = 3 + i * 5;
    const py = horizonY + dy;
    if (py >= H) break;
    const spread = 6 + i * 2;
    const drift = reducedMotion ? 0 : ((phase + i * 5) % 7) - 3;
    const len = Math.max(3, 12 - Math.floor(i / 2));
    const sx = sunX - Math.floor(len / 2) + drift + ((i % 3) - 1) * Math.floor(spread / 4);
    rect(ctx, i % 2 === 0 ? P.cloudLit : P.flowerGold, sx, py, len, 1);
  }

  // Gentle sunlit sea-foam wave glints across the water.
  const glints: readonly [number, number, number][] = [
    [144, 10, 6],
    [106, 16, 8],
    [62, 12, 6],
    [18, 24, 9],
    [86, 30, 7],
    [32, 38, 10],
    [98, 46, 8],
    [64, 56, 7],
    [14, 48, 6],
  ];
  for (let i = 0; i < glints.length; i++) {
    const [gx, dy, len] = glints[i];
    const drift = reducedMotion ? 0 : ((phase + i * 3) % 5) - 2;
    const sx = offsetX + gx + drift;
    const sy = horizonY + dy;
    if (sy < H) rect(ctx, P.seaFoam, sx, sy, len, 1);
  }
}

/** Draws a lush, painterly Miyazaki wind-bent tree with 4-tone dappled foliage and a russet sparrowhawk. */
function drawWindTree(ctx: Ctx, x: number, groundY: number) {
  // Gnarled trunk leaning gracefully seaward (left) with warm sunlit left edge and deep bark shadow.
  for (let t = 0; t < 46; t++) {
    const lean = Math.round((t * t) / 140);
    const w = t < 8 ? 6 - Math.floor(t / 3) : t < 26 ? 4 : 3;
    const tx = x - lean - w + 1;
    const ty = groundY - 1 - t;
    rect(ctx, P.woodDark, tx, ty, w, 1);
    if (w >= 3) rect(ctx, P.woodMid, tx + 1, ty, w - 2, 1);
    if (t % 2 === 0) rect(ctx, P.woodLit, tx, ty, 1, 1);
  }

  // Exposed roots gripping the emerald hilltop.
  rect(ctx, P.woodDark, x - 2, groundY - 3, 7, 3);
  rect(ctx, P.woodMid, x - 1, groundY - 2, 5, 1);
  rect(ctx, P.woodDark, x - 10, groundY - 2, 7, 2);
  rect(ctx, P.woodLit, x - 9, groundY - 2, 4, 1);
  rect(ctx, P.woodDark, x + 4, groundY - 2, 5, 2);
  rect(ctx, P.woodMid, x + 4, groundY - 2, 3, 1);

  // Sweeping seaward boughs reaching into the canopy.
  for (let i = 0; i < 18; i++) {
    const bx = x - 8 - i;
    const by = groundY - 31 - Math.round(i * 0.45);
    rect(ctx, P.woodDark, bx, by, 2, 2);
    rect(ctx, P.woodMid, bx, by, 1, 1);
  }
  for (let i = 0; i < 13; i++) {
    const bx = x - 4 + i;
    const by = groundY - 35 - Math.round(i * 0.35);
    rect(ctx, P.woodDark, bx, by, 2, 2);
    rect(ctx, P.woodLit, bx, by, 1, 1);
  }

  // Lush 4-tone dappled Miyazaki foliage crown (organic leaf-cluster union, sunlit from upper-left).
  const clusters: readonly [number, number, number, number][] = [
    [x + 8, groundY - 46, 14, 9],
    [x - 10, groundY - 54, 19, 11],
    [x - 28, groundY - 48, 16, 10],
    [x - 4, groundY - 40, 15, 8],
    [x - 22, groundY - 39, 14, 7],
    [x - 16, groundY - 60, 12, 7],
    [x + 2, groundY - 53, 12, 7],
  ];

  const x0 = x - 46;
  const x1 = x + 24;
  const y0 = groundY - 68;
  const y1 = groundY - 31;

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      let bestDepth = -1;
      let localLight = 0;
      for (const [cx, cy, rx, ry] of clusters) {
        const nx = (px - cx) / rx;
        const ny = (py - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 <= 1) {
          const depth = 1 - d2;
          if (depth > bestDepth) {
            bestDepth = depth;
            localLight = -ny * 0.7 - nx * 0.4;
          }
        }
      }
      if (bestDepth < 0) continue;
      // Add subtle organic dappled leaf texture using Bayer pattern so it feels hand-pixeled.
      const overallLight = ((groundY - 32 - py) / 36) * 0.55 - ((px - (x - 14)) / 48) * 0.35;
      const light = localLight * 0.55 + overallLight * 0.55;
      // Crisp deep-pine outer rim at the very bottom/right edge for readability against the bright sky.
      const isBottomRim = bestDepth < 0.14 && light < 0.15;
      let color: string;
      if (isBottomRim) color = P.grassShade;
      else if (light > 0.52) color = P.grassLit;
      else if (light > 0.34) color = ditherColor(px, py, P.grassMid, P.grassLit, Math.round(((light - 0.34) / 0.18) * 16));
      else if (light > 0.14) color = P.grassMid;
      else if (light > -0.06) color = ditherColor(px, py, P.grassDeep, P.grassMid, Math.round(((light + 0.06) / 0.2) * 16));
      else if (light > -0.26) color = P.grassDeep;
      else color = ditherColor(px, py, P.grassShade, P.grassDeep, Math.round(((light + 0.45) / 0.19) * 16));
      rect(ctx, color, px, py, 1, 1);
    }
  }

  // Detailed russet sparrowhawk perched proudly on the highest bough, gazing seaward.
  const hawk = sprite(HAWK_SPRITE, HAWK_PALETTE);
  ctx.drawImage(hawk, x - 14 - hawk.width, groundY - 67 - hawk.height + 3);
}

/** Draws the mossy dry-stone wall on the right, sun-dappled emerald meadow, wildflowers, and rocky shoreline. */
function drawKnollAndShore(ctx: Ctx, offsetX: number, groundY: number, W: number, H: number) {
  const shoreX = offsetX + ROKE_SHORE_X;
  const landLeft = Math.max(0, shoreX);

  if (landLeft < W) {
    // Rolling sunlit emerald hill swell behind the footpath.
    for (let px = landLeft; px < W; px++) {
      const distFromShore = px - shoreX;
      const swell =
        distFromShore > 18 ? Math.min(16, Math.round(Math.sin(Math.min(1, (distFromShore - 18) / 145) * (Math.PI / 2)) * 14)) : 0;
      const crestY = groundY - swell;
      if (swell > 0) {
        for (let py = crestY; py < groundY; py++) {
          const fromTop = py - crestY;
          // Dappled shade under the wind-bent tree (around ROKE_TREE_X - 36 .. ROKE_TREE_X + 18).
          const underTree = px >= offsetX + ROKE_TREE_X - 34 && px <= offsetX + ROKE_TREE_X + 18 && fromTop >= 3;
          let color: string;
          if (fromTop === 0) color = underTree ? P.grassDeep : P.grassLit;
          else if (fromTop <= 2) color = underTree ? P.grassDeep : ditherColor(px, py, P.grassMid, P.grassLit, 9);
          else if (underTree) color = ditherColor(px, py, P.grassShade, P.grassDeep, 7);
          else if (fromTop <= 6) color = P.grassMid;
          else color = ditherColor(px, py, P.grassDeep, P.grassMid, 8);
          rect(ctx, color, px, py, 1, 1);
        }
      }
    }

    // Warm sunlit dirt-and-pebble footpath right along the walking line (groundY), edged in lush grass.
    rect(ctx, P.grassDeep, landLeft, groundY, W - landLeft, 1);
    rect(ctx, P.woodLit, landLeft + 4, groundY + 1, Math.max(0, W - landLeft - 4), 2);
    for (let px = landLeft + 6; px < W; px += 7) {
      rect(ctx, P.stoneLit, px, groundY + 1, 2, 1);
      rect(ctx, P.woodMid, px + 3, groundY + 2, 2, 1);
    }

    // Deep earth & verdant grassy cliff face beneath the walking line.
    const belowH = Math.max(0, H - groundY - 3);
    const ditherRows = Math.min(18, belowH);
    for (let dy = 0; dy < ditherRows; dy++) {
      const py = groundY + 3 + dy;
      for (let px = landLeft; px < W; px++) {
        let color: string;
        if (dy < 4) color = ditherColor(px, py, P.grassMid, P.grassDeep, 10);
        else if (dy < 10) color = ditherColor(px, py, P.grassDeep, P.woodMid, Math.round(((dy - 4) / 6) * 16));
        else color = ditherColor(px, py, P.woodMid, P.woodDark, Math.round(((dy - 10) / 8) * 16));
        rect(ctx, color, px, py, 1, 1);
      }
    }
    if (belowH > ditherRows) {
      rect(ctx, P.woodDark, landLeft, groundY + 3 + ditherRows, W - landLeft, belowH - ditherRows);
    }

    // Rocky coastal bank dropping into foaming turquoise water at the shore edge.
    for (let dy = 0; dy < Math.min(20, H - groundY); dy++) {
      const edgeX = shoreX - Math.round(dy * 0.7);
      if (edgeX >= 0 && edgeX < W) {
        const span = shoreX - edgeX + 2;
        rect(ctx, dy < 4 ? P.stoneLit : dy < 11 ? P.stoneShade : P.woodDark, edgeX, groundY + dy, span, 1);
        if (dy >= 9 && dy <= 14) rect(ctx, P.seaFoam, edgeX - 3, groundY + dy, 3, 1);
      }
    }
  }

  // Mossy weathered dry-stone wall on the far right (echoing the street's stone wall you jumped over).
  const wx = offsetX + ROKE_W - 32;
  for (let r = 0; r < 3; r++) {
    const y = groundY - (r + 1) * 6;
    const shift = r % 2 === 0 ? 0 : 4;
    for (let sx = wx + shift; sx < wx + 24; sx += 9) {
      rect(ctx, P.woodDark, sx, y, 10, 7);
      rect(ctx, P.stoneLit, sx + 1, y + 1, 8, 2);
      rect(ctx, P.stoneShade, sx + 1, y + 3, 8, 3);
    }
  }
  // Soft emerald moss cushions growing over the top stones.
  rect(ctx, P.grassDeep, wx + 2, groundY - 19, 8, 2);
  rect(ctx, P.grassLit, wx + 3, groundY - 19, 5, 1);
  rect(ctx, P.grassDeep, wx + 15, groundY - 19, 6, 2);
  rect(ctx, P.grassLit, wx + 16, groundY - 19, 3, 1);

  // Swaying meadow grass blades & tiny Miyazaki wildflowers (buttercups, daisies, poppies).
  const flowers: readonly [number, string][] = [
    [150, P.flowerGold],
    [164, P.cloudLit],
    [194, P.flowerRed],
    [206, P.flowerGold],
    [238, P.cloudLit],
    [249, P.flowerRed],
    [268, P.flowerGold],
    [280, P.cloudLit],
  ];
  for (const [fx, col] of flowers) {
    const sx = offsetX + fx;
    rect(ctx, P.grassDeep, sx, groundY - 3, 1, 3);
    rect(ctx, P.grassMid, sx - 1, groundY - 2, 1, 2);
    rect(ctx, P.grassLit, sx + 1, groundY - 2, 1, 2);
    rect(ctx, col, sx, groundY - 4, 2, 2);
  }
}

/** Draws the warm weathered cedar jetty extending left over the turquoise sea. */
function drawJetty(ctx: Ctx, offsetX: number, groundY: number, H: number) {
  const left = offsetX + 84;
  const right = offsetX + ROKE_SHORE_X + 4;
  const w = right - left;

  // Shaded cedar pilings descending into the water with mossy waterlines & white surf foam.
  const pilings = [left + 2, left + 18, left + 36, right - 12];
  for (const px of pilings) {
    const h = Math.min(28, Math.max(0, H - groundY - 3));
    if (h > 0) {
      rect(ctx, P.woodDark, px, groundY + 3, 4, h);
      rect(ctx, P.woodMid, px + 1, groundY + 4, 2, Math.max(0, h - 6));
      rect(ctx, P.woodLit, px, groundY + 4, 1, Math.min(8, h));
      if (groundY + 12 < H) {
        rect(ctx, P.grassShade, px, groundY + 12, 4, 2);
        rect(ctx, P.seaFoam, px - 2, groundY + 14, 8, 1);
      }
    }
  }

  // Sunlit oak/cedar deck planks right at groundY so the hero walks smoothly onto the jetty.
  rect(ctx, P.woodDark, left, groundY, w, 5);
  rect(ctx, P.woodLit, left + 1, groundY + 1, w - 2, 1);
  rect(ctx, P.woodMid, left + 1, groundY + 2, w - 2, 2);
  for (let sx = left + 6; sx < right - 2; sx += 6) {
    rect(ctx, P.woodDark, sx, groundY + 1, 1, 3);
  }

  // Sturdy mooring bollard at the left end of the jetty.
  const bx = offsetX + 85;
  rect(ctx, P.woodDark, bx, groundY - 7, 5, 7);
  rect(ctx, P.woodLit, bx + 1, groundY - 6, 2, 5);
  rect(ctx, P.woodMid, bx + 3, groundY - 6, 1, 5);
  rect(ctx, P.woodDark, bx - 1, groundY - 8, 7, 2);
  rect(ctx, P.woodLit, bx, groundY - 8, 4, 1);
}

/**
 * Draws the baked static midground layer (knoll, wildflowers, wind-bent tree, jetty) in world coordinates
 * starting at ROKE_WORLD_LEFT, so panning on narrow viewports never rebuilds it.
 */
export function createRokeWorld(W: number, H: number, groundY: number): HTMLCanvasElement {
  const worldRight = Math.max(ROKE_W, Math.ceil((W + ROKE_W) / 2) + 2);
  const canvasW = worldRight - ROKE_WORLD_LEFT;
  const origin = -ROKE_WORLD_LEFT;
  const { canvas, ctx } = createCanvas(canvasW, H);
  drawKnollAndShore(ctx, origin, groundY, canvasW, H);
  drawWindTree(ctx, origin + ROKE_TREE_X, groundY);
  drawJetty(ctx, origin, groundY, H);
  return canvas;
}

/** Draws a few tiny wind-blown leaves drifting seaward from the wind-bent tree. */
export function drawDriftingLeaves(ctx: Ctx, offsetX: number, groundY: number, time: number, reducedMotion: boolean) {
  if (reducedMotion) return;
  const leaves: readonly [number, number, number][] = [
    [0, -48, 11],
    [2.1, -40, 14],
    [4.4, -52, 9],
  ];
  for (const [phase, startY, speed] of leaves) {
    const t = ((time + phase) % 5.5) / 5.5;
    const lx = Math.round(offsetX + ROKE_TREE_X - 28 - t * speed * 4.5);
    const ly = Math.round(groundY + startY + t * 28 + Math.sin(time * 3 + phase) * 3);
    rect(ctx, phase > 2 ? P.grassLit : P.grassMid, lx, ly, 2, 1);
  }
}

/** Draws Sparrowhawk standing calmly on the knoll, facing seaward (left). */
export function drawSparrowhawk(ctx: Ctx, offsetX: number, groundY: number, time: number, reducedMotion: boolean) {
  const blink = !reducedMotion && ((time % 5.8) + 5.8) % 5.8 > 5.62;
  const img = sprite(blink ? MAGE_BLINK : MAGE_REST, MAGE_PALETTE);
  ctx.drawImage(img, Math.round(offsetX + ROKE_MAGE_X - MAGE_ANCHOR), Math.round(groundY) - img.height);
}

/** Draws a crisp whole-pixel line between (x0, y0) and (x1, y1). */
function pixelLine(ctx: Ctx, color: string, x0: number, y0: number, x1: number, y1: number, thick = 1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    rect(ctx, color, Math.round(x0 + dx * t), Math.round(y0 + dy * t), thick, thick);
  }
}

/** Draws the enlarged, hero-scaled sailboat Lookfar (58 px mahogany hull with "LOOKFAR" painted on the side). */
export function drawLookfar(ctx: Ctx, offsetX: number, groundY: number, time: number, reducedMotion: boolean) {
  const bob = reducedMotion ? 0 : Math.round(Math.sin(time * 1.5));
  const cx = Math.round(offsetX + LOOKFAR_BOAT_X);
  const waterY = Math.round(groundY + 8 + bob);

  // Slack mooring rope from the jetty bollard to Lookfar's stern cleat.
  const sternX = cx + 28;
  const bollardX = Math.round(offsetX + 86);
  const ropeSteps = Math.max(1, bollardX - sternX);
  for (let i = 0; i <= ropeSteps; i++) {
    const t = i / ropeSteps;
    const rx = sternX + i;
    const ry = Math.round(waterY - 9 + t * (groundY - 5 - (waterY - 9)) + Math.sin(t * Math.PI) * 3);
    rect(ctx, P.woodLit, rx, ry, 1, 1);
  }

  // Sweeping bowsprit projecting forward from the left prow.
  pixelLine(ctx, P.woodDark, cx - 28, waterY - 10, cx - 40, waterY - 15, 2);
  pixelLine(ctx, P.woodLit, cx - 28, waterY - 10, cx - 39, waterY - 15, 1);

  // Tall main mast (56 px high) rising from midship.
  const mastX = cx - 2;
  const mastTop = waterY - 60;
  rect(ctx, P.woodDark, mastX, mastTop, 3, 52);
  rect(ctx, P.woodLit, mastX, mastTop, 1, 51);
  rect(ctx, P.woodMid, mastX + 1, mastTop + 1, 1, 50);

  // Long fluttering crimson-and-gold pennant at the masthead.
  const flutter = reducedMotion ? 0 : Math.floor(time * 2.6) % 2;
  rect(ctx, P.flowerRed, mastX - 10, mastTop, 10, 2);
  rect(ctx, P.flowerRed, mastX - 14, mastTop + flutter, 4, 2);
  rect(ctx, P.flowerRed, mastX - 17, mastTop + (flutter ? 0 : 1), 3, 1);
  rect(ctx, P.flowerGold, mastX - 3, mastTop, 3, 1);

  // Triangular jib foresail sweeping from the upper mast down to the bowsprit.
  for (let dy = 0; dy < 38; dy++) {
    const t = dy / 37;
    const leftX = Math.round(mastX - 3 - t * 32);
    const rightX = Math.round(mastX - 3 - t * 14);
    const sy = mastTop + 8 + dy;
    const w = Math.max(1, rightX - leftX + 1);
    rect(ctx, P.cloudLit, leftX, sy, w, 1);
    if (w > 4) rect(ctx, P.cloudMid, leftX, sy, 2, 1);
    if (dy % 9 === 0 && w > 5) rect(ctx, P.skyHorizon, leftX + 2, sy, w - 3, 1);
    rect(ctx, P.woodDark, leftX - 1, sy, 1, 1);
    rect(ctx, P.woodMid, rightX + 1, sy, 1, 1);
  }
  pixelLine(ctx, P.woodDark, mastX - 2, mastTop + 7, cx - 38, waterY - 14, 1);

  // Large billowing gaff mainsail (extending aft to the right of the mast, with sail-cloth seams & sunlit shading).
  const boomY = waterY - 15;
  for (let dy = 0; dy < 40; dy++) {
    const t = dy / 39;
    const sailW = Math.max(4, Math.round(9 + t * 18 + Math.sin(t * Math.PI) * 5));
    const sy = mastTop + 5 + dy;
    rect(ctx, P.cloudLit, mastX + 3, sy, sailW, 1);
    // Warm sunlit contour near the mast and soft sky-shaded trailing edge.
    if (sailW > 6) rect(ctx, P.skyHorizon, mastX + 3, sy, 3, 1);
    if (sailW > 8) rect(ctx, P.cloudMid, mastX + 3 + sailW - 3, sy, 3, 1);
    // Subtle stitched horizontal sail-panel seams.
    if (dy > 4 && dy % 10 === 0) rect(ctx, P.cloudMid, mastX + 4, sy, sailW - 2, 1);
    rect(ctx, P.woodDark, mastX + 3 + sailW, sy, 1, 1);
  }
  // Wooden gaff spar (top) and sturdy boom (bottom).
  pixelLine(ctx, P.woodDark, mastX + 2, mastTop + 6, mastX + 14, mastTop + 3, 2);
  pixelLine(ctx, P.woodLit, mastX + 2, mastTop + 6, mastX + 14, mastTop + 3, 1);
  rect(ctx, P.woodDark, mastX + 2, boomY, 29, 2);
  rect(ctx, P.woodLit, mastX + 2, boomY, 28, 1);
  // Rigging shrouds from masthead to gunwale.
  pixelLine(ctx, P.woodDark, mastX + 2, mastTop + 4, cx + 24, waterY - 10, 1);

  // Rudder & wooden tiller at the right stern.
  rect(ctx, P.woodDark, cx + 28, waterY - 7, 3, 9);
  rect(ctx, P.woodMid, cx + 29, waterY - 6, 1, 7);
  pixelLine(ctx, P.woodLit, cx + 29, waterY - 9, cx + 21, waterY - 12, 1);

  // Sweeping 58 px clinker-built mahogany hull (11 px deep) scaled to the hero!
  // Raised prow stem on the left & sternpost on the right.
  rect(ctx, P.woodDark, cx - 30, waterY - 13, 3, 4);
  rect(ctx, P.flowerGold, cx - 29, waterY - 13, 1, 3);
  rect(ctx, P.woodDark, cx + 26, waterY - 12, 3, 3);
  rect(ctx, P.woodLit, cx + 27, waterY - 12, 1, 2);

  const hullRows: readonly [number, number, number, string][] = [
    [-29, 58, -10, P.woodDark],
    [-28, 56, -9, P.flowerGold], // golden sheer rail
    [-28, 56, -8, P.woodDark],
    [-27, 54, -7, P.woodMid],
    [-27, 54, -6, P.woodMid],
    [-26, 52, -5, P.woodDark], // clinker strake shadow
    [-25, 50, -4, P.woodMid],
    [-24, 48, -3, P.woodMid],
    [-23, 46, -2, P.woodDark],
    [-21, 42, -1, P.woodDark],
    [-18, 36, 0, P.woodDark],
  ];
  for (const [dx, w, dy, col] of hullRows) {
    rect(ctx, col, cx + dx, waterY + dy, w, 1);
  }

  // Painted Earthsea eye on Lookfar's left prow (white sclera, deep sea-blue iris, ink pupil).
  rect(ctx, P.woodDark, cx - 25, waterY - 8, 7, 4);
  rect(ctx, P.cloudLit, cx - 24, waterY - 7, 5, 2);
  rect(ctx, P.seaDeep, cx - 23, waterY - 7, 2, 2);
  rect(ctx, INK, cx - 23, waterY - 7, 1, 1);

  // "LOOKFAR" painted cleanly in golden-cream pixel letters right along the mahogany hull!
  const label = "LOOKFAR";
  const lw = textWidth(label);
  const labelX = cx - Math.floor(lw / 2) + 4;
  const labelY = waterY - 7;
  // Subtle dark nameplate band behind the lettering so it reads crisply against the hull strakes.
  rect(ctx, P.woodDark, labelX - 2, labelY - 1, lw + 4, 7);
  drawText(ctx, label, labelX, labelY, P.cloudLit);

  // Shimmering white-aqua waterline surf and soft hull reflection beneath Lookfar.
  rect(ctx, P.seaFoam, cx - 24, waterY + 1, 48, 1);
  rect(ctx, P.seaDeep, cx - 20, waterY + 2, 40, 2);
  rect(ctx, P.seaFoam, cx - 16 + (bob === 0 ? 1 : 0), waterY + 4, 32, 1);
  rect(ctx, P.seaDeep, cx - 12, waterY + 6, 24, 1);
}

/** Width of the world used by Roke Knoll art (re-exported for tests). */
export const ROKE_ART_W = ROKE_W;
/** Re-exported for tests confirming strict ink/cream compatibility on non-Roke scenes. */
export const ROKE_BASE_COLORS = [INK, CREAM] as const;
