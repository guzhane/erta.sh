// The secret sky cloud gauntlet renderer (3 escalating altitude tiers): strictly two-color (ink and cream) plus
// the spot-color golden fish biscuit on Level 1.
// Draws solid clouds, dashed/shaking dissolving wispy clouds, gliding moving clouds, bouncy updraft clouds,
// phasing/blinking clouds, patrolling dark storm-puff hazards, goal updraft ribbons, and the Level 3 summit flag.

import { CLOUD_BAND, CLOUDS, createScenery, LAYER_MARGIN, skyWash } from "../art/scenery.ts";
import { drawTreats } from "../art/treats.ts";
import {
  type ActiveSkyCloud,
  activeSkyClouds,
  activeSkyHazards,
  createSkyRuntime,
  SKY_EXIT_X,
  SKY_STAGES,
  type SkySceneId,
  skyGoalCloud,
} from "../levels/sky.ts";
import { createCanvas } from "../render/canvas.ts";
import { fillTone } from "../render/dither.ts";
import { CREAM, cream, INK, ink, isPaletteInverted } from "../render/palette.ts";
import { sprite, thinHalo } from "../render/sprite.ts";
import type { SceneArt } from "./types.ts";

const STORM_PALETTE: Record<string, string> = { K: INK, C: CREAM };
const STORM_HALO = thinHalo(CREAM);

// 13x11 menacing little dark ink storm-puff with a flickering cream lightning spark (2 frames).
const STORM_A: string[] = [
  "....KKKKK....",
  "..KKKKKKKKK..",
  ".KKKKKKKKKKK.",
  "KKKKCKKKCKKKK",
  "KKKKKKKKKKKKK",
  ".KKKKKKKKKKK.",
  "..KKKKKKKKK..",
  ".....KKC.....",
  "....KCK......",
  ".....CK......",
  "....K........",
];

const STORM_B: string[] = [
  "....KKKKK....",
  "..KKKKKKKKK..",
  ".KKKKKKKKKKK.",
  "KKKKCKKKCKKKK",
  "KKKKKKKKKKKKK",
  ".KKKKKKKKKKK.",
  "..KKKKKKKKK..",
  "......CKK....",
  ".....KCK.....",
  "......KC.....",
  ".......K.....",
];

// 11x11 crescent moon for high-altitude sky levels (tiers 2 & 3).
const CRESCENT_MOON: string[] = [
  "....KKK....",
  "..KKCCCK...",
  ".KCCCCK....",
  ".KCCCk.....".replace("k", "K"),
  "KCCCCK.....",
  "KCCCCK.....",
  "KCCCCK.....",
  ".KCCCK.....",
  ".KCCCCK....",
  "..KKCCCK...",
  "....KKK....",
];

// Deterministic upper-sky star coordinates [xOffset, yOffset, twinklePhase] tiled across STAR_BAND.
const STAR_BAND = 240;
const STARS: readonly [number, number, number][] = [
  [18, 16, 0],
  [54, 34, 1],
  [92, 12, 2],
  [128, 42, 0],
  [164, 22, 1],
  [198, 48, 2],
  [226, 18, 0],
  [36, 56, 2],
  [148, 62, 1],
];

function drawSolidCloud(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, moving: boolean) {
  const w = x2 - x1;
  const bodyH = 10;
  ctx.fillStyle = cream();
  ctx.fillRect(x1 + 2, y, w - 4, bodyH);
  ctx.fillRect(x1, y + 2, w, bodyH - 3);
  ctx.fillRect(x1 + 5, y + bodyH, Math.max(2, w - 10), 3);

  fillTone(ctx, x1 + 2, y + 6, w - 4, 4, () => (moving ? 0.35 : 0.25), -x1, -y);
  fillTone(ctx, x1 + 5, y + 10, Math.max(2, w - 10), 3, () => 0.5, -x1, -y);

  ctx.fillStyle = ink();
  ctx.fillRect(x1 + 2, y, w - 4, 1);
  if (moving) ctx.fillRect(x1 + 3, y + 2, w - 6, 1);
  ctx.fillRect(x1 + 1, y + 1, 1, 1);
  ctx.fillRect(x2 - 2, y + 1, 1, 1);
  ctx.fillRect(x1, y + 2, 1, bodyH - 3);
  ctx.fillRect(x2 - 1, y + 2, 1, bodyH - 3);
  ctx.fillRect(x1 + 1, y + bodyH - 1, 2, 1);
  ctx.fillRect(x2 - 3, y + bodyH - 1, 2, 1);
  ctx.fillRect(x1 + 3, y + bodyH, 2, 1);
  ctx.fillRect(x2 - 5, y + bodyH, 2, 1);
  ctx.fillRect(x1 + 5, y + bodyH + 3, Math.max(2, w - 10), 1);
  ctx.fillRect(x1 + 4, y + bodyH + 1, 1, 2);
  ctx.fillRect(x2 - 5, y + bodyH + 1, 1, 2);
}

function drawBounceCloud(
  ctx: CanvasRenderingContext2D,
  cloud: ActiveSkyCloud,
  ox: number,
  oy: number,
  time: number,
  reducedMotion: boolean,
) {
  const x1 = Math.round(ox + cloud.x1);
  const x2 = Math.round(ox + cloud.x2);
  // Brief 2px downward squash when springing the player upward.
  const y = Math.round(oy + cloud.y + (cloud.bouncing && !reducedMotion ? 2 : 0));
  const w = x2 - x1;
  const cx = Math.round((x1 + x2) / 2);

  // Plump rounded body with crisp spring chevrons inside.
  ctx.fillStyle = cream();
  ctx.fillRect(x1 + 2, y, w - 4, 9);
  ctx.fillRect(x1, y + 2, w, 5);
  ctx.fillRect(x1 + 4, y + 9, Math.max(2, w - 8), 2);
  fillTone(ctx, x1 + 2, y + 6, w - 4, 3, () => 0.35, -x1, -y);

  ctx.fillStyle = ink();
  // Double-rim top edge signals springy updraft pad.
  ctx.fillRect(x1 + 2, y, w - 4, 1);
  ctx.fillRect(x1 + 1, y + 1, 1, 1);
  ctx.fillRect(x2 - 2, y + 1, 1, 1);
  ctx.fillRect(x1, y + 2, 1, 5);
  ctx.fillRect(x2 - 1, y + 2, 1, 5);
  ctx.fillRect(x1 + 1, y + 7, 2, 1);
  ctx.fillRect(x2 - 3, y + 7, 2, 1);
  ctx.fillRect(x1 + 3, y + 8, 1, 2);
  ctx.fillRect(x2 - 4, y + 8, 1, 2);
  ctx.fillRect(x1 + 4, y + 10, Math.max(2, w - 8), 1);

  // Upward chevron (^) centered inside the cloud.
  ctx.fillRect(cx, y + 2, 1, 1);
  ctx.fillRect(cx - 1, y + 3, 1, 1);
  ctx.fillRect(cx + 1, y + 3, 1, 1);
  ctx.fillRect(cx - 2, y + 4, 1, 1);
  ctx.fillRect(cx + 2, y + 4, 1, 1);

  // Tiny rising updraft motes above the bounce cloud.
  const drift = reducedMotion ? 0 : Math.floor(time * 16) % 8;
  ctx.fillRect(cx - 4, y - 3 - drift, 1, 2);
  ctx.fillRect(cx + 4, y - 3 - ((drift + 4) % 8), 1, 2);
}

function drawWispyCloud(ctx: CanvasRenderingContext2D, cloud: ActiveSkyCloud, ox: number, oy: number) {
  const x1 = Math.round(ox + cloud.x1 + cloud.shakeX);
  const x2 = Math.round(ox + cloud.x2 + cloud.shakeX);
  const y = Math.round(oy + cloud.y);
  const w = x2 - x1;

  if (cloud.status === "gone") {
    // Faint dotted ghost outline while reforming.
    ctx.fillStyle = ink();
    for (let x = x1 + 2; x < x2 - 2; x += 4) ctx.fillRect(x, y, 1, 1);
    return;
  }

  ctx.fillStyle = cream();
  ctx.fillRect(x1 + 1, y, w - 2, 7);
  fillTone(ctx, x1 + 1, y + 2, w - 2, 5, () => (cloud.status === "shaking" ? 0.5 : 0.25), -x1, -y);

  // Dashed ink top edge immediately signals "wispy / will dissolve!".
  ctx.fillStyle = ink();
  for (let x = x1 + 1; x < x2 - 1; x += 3) ctx.fillRect(x, y, Math.min(2, x2 - 1 - x), 1);
  ctx.fillRect(x1, y + 1, 1, 4);
  ctx.fillRect(x2 - 1, y + 1, 1, 4);
  for (let x = x1 + 2; x < x2 - 2; x += 4) ctx.fillRect(x, y + 7, 2, 1);
}

function drawBlinkCloud(
  ctx: CanvasRenderingContext2D,
  cloud: ActiveSkyCloud,
  ox: number,
  oy: number,
  time: number,
  reducedMotion: boolean,
) {
  const x1 = Math.round(ox + cloud.x1 + cloud.shakeX);
  const x2 = Math.round(ox + cloud.x2 + cloud.shakeX);
  const y = Math.round(oy + cloud.y);
  const w = x2 - x1;

  if (cloud.status === "gone") {
    // Crisp dotted phase frame while phased out so players can read its timing.
    ctx.fillStyle = ink();
    for (let x = x1 + 1; x < x2 - 1; x += 3) {
      ctx.fillRect(x, y, 1, 1);
      ctx.fillRect(x, y + 7, 1, 1);
    }
    return;
  }

  // During warning phase, strobe every other 12 Hz tick to telegraph imminent vanish.
  const blinkOff = cloud.status === "shaking" && !reducedMotion && Math.floor(time * 12) % 2 === 0;
  if (blinkOff) {
    ctx.fillStyle = ink();
    for (let x = x1 + 1; x < x2 - 1; x += 2) ctx.fillRect(x, y, 1, 1);
    ctx.fillRect(x1, y + 1, 1, 6);
    ctx.fillRect(x2 - 1, y + 1, 1, 6);
    return;
  }

  ctx.fillStyle = cream();
  ctx.fillRect(x1 + 1, y, w - 2, 8);
  // Higher-contrast dither band inside distinguishes phasing clouds from solid pads.
  fillTone(ctx, x1 + 2, y + 2, w - 4, 4, () => (cloud.status === "shaking" ? 0.65 : 0.45), -x1, -y);

  ctx.fillStyle = ink();
  ctx.fillRect(x1 + 1, y, w - 2, 1);
  ctx.fillRect(x1 + 1, y + 7, w - 2, 1);
  ctx.fillRect(x1, y + 1, 1, 6);
  ctx.fillRect(x2 - 1, y + 1, 1, 6);
}

/** Rising two-color updraft ribbons and chevron above a goal cloud hinting you can jump higher to the next level. */
function drawGoalUpdraft(ctx: CanvasRenderingContext2D, x1: number, x2: number, y: number, time: number, reducedMotion: boolean) {
  const cx = Math.round((x1 + x2) / 2);
  const shift = reducedMotion ? 0 : Math.floor(time * 22) % 24;
  ctx.fillStyle = ink();
  // Three rising vertical wind streaks above the goal cloud.
  for (const [dx, phase] of [
    [-12, 0],
    [0, 10],
    [12, 17],
  ] as const) {
    const ry = y - 8 - ((shift + phase) % 24);
    ctx.fillRect(cx + dx, ry, 1, 4);
  }
  // Small floating upward chevron (^) above the updraft.
  const bob = reducedMotion ? 0 : Math.floor(time * 4) % 2;
  const cy = y - 34 - bob;
  ctx.fillRect(cx, cy, 1, 1);
  ctx.fillRect(cx - 1, cy + 1, 1, 1);
  ctx.fillRect(cx + 1, cy + 1, 1, 1);
  ctx.fillRect(cx - 2, cy + 2, 1, 1);
  ctx.fillRect(cx + 2, cy + 2, 1, 1);
}

/** Crisp two-color pixel-art Summit Flag & star finial crowning the Level 3 goal cloud. */
function drawSummitFlag(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, reducedMotion: boolean) {
  const poleH = 26;
  const topY = y - poleH;
  // Pole & small base plinth.
  ctx.fillStyle = ink();
  ctx.fillRect(x - 2, y - 2, 5, 2);
  ctx.fillRect(x, topY, 1, poleH);

  // Star finial atop the pole.
  ctx.fillRect(x, topY - 4, 1, 5);
  ctx.fillRect(x - 2, topY - 2, 5, 1);
  ctx.fillStyle = cream();
  ctx.fillRect(x, topY - 2, 1, 1);

  // Fluttering pennant (2-frame wave).
  const wave = !reducedMotion && Math.floor(time * 5) % 2 === 1 ? 1 : 0;
  ctx.fillStyle = ink();
  ctx.fillRect(x + 1, topY + 1, 5, 7);
  ctx.fillRect(x + 6, topY + 1 + wave, 5, 6);
  ctx.fillRect(x + 11, topY + 2 + wave, 3, 4);
  ctx.fillRect(x + 14, topY + 3 + wave, 2, 2);
  // Small cream star emblem on the pennant.
  ctx.fillStyle = cream();
  ctx.fillRect(x + 4, topY + 3, 1, 3);
  ctx.fillRect(x + 3, topY + 4, 3, 1);
}

/** Small exit post & dangling knotted rope at the left edge of the starting cloud to descend back to the street. */
function drawExitRope(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, reducedMotion: boolean) {
  // Small ink post with a downward chevron sign on top of the cloud edge.
  ctx.fillStyle = ink();
  ctx.fillRect(x - 1, y - 10, 2, 10);
  ctx.fillRect(x - 4, y - 16, 8, 7);
  ctx.fillStyle = cream();
  ctx.fillRect(x - 3, y - 15, 6, 5);
  // Downward arrow (v) inside the sign.
  ctx.fillStyle = ink();
  ctx.fillRect(x - 2, y - 14, 1, 1);
  ctx.fillRect(x + 1, y - 14, 1, 1);
  ctx.fillRect(x - 1, y - 13, 2, 1);
  ctx.fillRect(x, y - 12, 1, 1);

  // Knotted rope dangling below the cloud edge with a gentle 1px breeze sway.
  const sway = !reducedMotion && Math.floor(time * 3) % 2 === 1 ? -1 : 0;
  ctx.fillRect(x - 2, y + 8, 1, 6);
  ctx.fillRect(x - 2 + sway, y + 14, 1, 6);
  ctx.fillRect(x - 3 + sway, y + 20, 2, 2);
}

/** Small diegetic altitude cairn on the starting cloud with 1, 2, or 3 tiny stacked notches. */
function drawTierMarker(ctx: CanvasRenderingContext2D, x: number, y: number, tier: 1 | 2 | 3) {
  ctx.fillStyle = ink();
  ctx.fillRect(x, y - 2, 7, 2);
  for (let i = 0; i < tier; i++) {
    const sy = y - 5 - i * 3;
    ctx.fillRect(x + 1, sy, 5, 2);
    ctx.fillStyle = cream();
    ctx.fillRect(x + 2, sy, 3, 1);
    ctx.fillStyle = ink();
  }
}

/** Altitude-tuned upper-sky Bayer dither wash (strictly two colors). */
function altitudeSkyWash(W: number, tier: 1 | 2 | 3): HTMLCanvasElement {
  if (tier === 1) return skyWash(W);
  const h = tier === 2 ? 72 : 112;
  const topTone = tier === 2 ? 0.28 : 0.48;
  const { canvas, ctx } = createCanvas(W, h);
  fillTone(ctx, 0, 0, W, h, (_x, y) => topTone * (1 - y / h));
  return canvas;
}

/** Distant horizon along the bottom edge: mountain silhouettes on tiers 1–2, low cloud deck on tier 3. */
function createHorizon(W: number, tier: 1 | 2 | 3): HTMLCanvasElement {
  if (tier === 3) {
    // Low-altitude cloud deck far below the stratosphere.
    const h = 20;
    const { canvas, ctx } = createCanvas(W, h);
    for (let x = 0; x < W; x++) {
      const puff = Math.round(7 + Math.abs(Math.sin(x * 0.045)) * 7 + Math.sin(x * 0.11) * 2);
      const top = Math.max(2, h - puff);
      ctx.fillStyle = ink();
      ctx.fillRect(x, top, 1, 1);
      fillTone(ctx, x, top + 1, 1, h - top - 1, () => 0.14);
    }
    return canvas;
  }

  const h = tier === 1 ? 36 : 22;
  const tone = tier === 1 ? 0.18 : 0.12;
  const { canvas, ctx } = createCanvas(W, h);
  for (let x = 0; x < W; x++) {
    const ridge =
      tier === 1
        ? Math.round(12 + Math.sin(x * 0.025) * 7 + Math.sin(x * 0.06 + 1.4) * 4)
        : Math.round(7 + Math.sin(x * 0.03 + 0.7) * 4 + Math.sin(x * 0.08) * 2);
    const top = Math.max(2, h - ridge);
    ctx.fillStyle = ink();
    ctx.fillRect(x, top, 1, 1);
    fillTone(ctx, x, top + 1, 1, h - top - 1, () => tone);
  }
  return canvas;
}

export function createSkyArt(stageId: SkySceneId = "sky"): SceneArt {
  const stage = SKY_STAGES[stageId];
  const defaultRuntime = createSkyRuntime(stageId);
  let builtInverted: boolean | undefined;
  let scenery: ReturnType<typeof createScenery> | undefined;
  let sky: { canvas: HTMLCanvasElement; W: number } | undefined;
  let horizon: { canvas: HTMLCanvasElement; W: number } | undefined;

  return {
    resize(W) {
      const inverted = isPaletteInverted();
      if (builtInverted !== inverted) {
        builtInverted = inverted;
        scenery = undefined;
        sky = undefined;
        horizon = undefined;
      }
      if (!scenery) scenery = createScenery();
      if (sky?.W !== W) sky = { canvas: altitudeSkyWash(W, stage.tier), W };
      if (horizon?.W !== W) horizon = { canvas: createHorizon(W, stage.tier), W };
    },
    draw(ctx, { W, H, artY, offsetX, time, reducedMotion, foundTreats, sky: runtime }) {
      if (!scenery || !sky || !horizon) return;
      ctx.fillStyle = cream();
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(sky.canvas, 0, 0);

      const viewX = -offsetX;

      // Celestial backdrop: sun on tier 1, crescent moon + subtle stars on tier 2, bright stars + moon on tier 3.
      if (stage.tier === 1) {
        ctx.drawImage(scenery.sun, Math.round(W * 0.78 - viewX * 0.04), artY + 22);
      } else {
        const moonImg = sprite(CRESCENT_MOON, STORM_PALETTE, STORM_HALO);
        ctx.drawImage(moonImg, Math.round(W * 0.78 - viewX * 0.03), Math.max(8, artY + 14));

        // Crisp 1px / 3px twinkling two-color stars across the upper sky.
        const starCount = stage.tier === 3 ? STARS.length : 5;
        ctx.fillStyle = ink();
        for (let i = 0; i < starCount; i++) {
          const [sx0, sy0, phase] = STARS[i];
          const sxBase = ((((sx0 - viewX * 0.06) % STAR_BAND) + STAR_BAND) % STAR_BAND) - 8;
          const sy = Math.max(4, artY + sy0);
          const twinkle = !reducedMotion && Math.floor(time * 2.5 + phase) % 3 === 0;
          for (let sx = Math.round(sxBase); sx < W; sx += STAR_BAND) {
            if (stage.tier === 3 && twinkle) {
              ctx.fillRect(sx, sy - 1, 1, 3);
              ctx.fillRect(sx - 1, sy, 3, 1);
            } else {
              ctx.fillRect(sx, sy, 1, 1);
            }
          }
        }
      }

      const cloudSpeedScale = stage.tier === 1 ? 1.25 : stage.tier === 2 ? 1.65 : 2.1;
      for (const [x, y, speed] of CLOUDS) {
        const drift = reducedMotion ? 0 : time * speed * cloudSpeedScale;
        const cx = ((((x + drift - viewX * 0.15) % CLOUD_BAND) + CLOUD_BAND) % CLOUD_BAND) - LAYER_MARGIN;
        const cy = stage.tier === 3 ? artY + y + 26 : artY + y;
        for (let sx = Math.round(cx); sx < W; sx += CLOUD_BAND) ctx.drawImage(scenery.cloud, sx, cy);
      }

      // Distant mountain peaks (tiers 1–2) or low cloud deck (tier 3) along the bottom edge.
      ctx.drawImage(horizon.canvas, 0, H - horizon.canvas.height);

      // Dynamic cloud platforms.
      const activeRuntime = runtime && runtime.stageId === stageId ? runtime : defaultRuntime;
      for (const cloud of activeSkyClouds(activeRuntime, reducedMotion)) {
        if (cloud.kind === "wispy") {
          drawWispyCloud(ctx, cloud, offsetX, artY);
        } else if (cloud.kind === "bounce") {
          drawBounceCloud(ctx, cloud, offsetX, artY, time, reducedMotion);
        } else if (cloud.kind === "blink") {
          drawBlinkCloud(ctx, cloud, offsetX, artY, time, reducedMotion);
        } else {
          drawSolidCloud(
            ctx,
            Math.round(offsetX + cloud.x1),
            Math.round(offsetX + cloud.x2),
            Math.round(artY + cloud.y),
            cloud.kind === "moving",
          );
        }
      }

      // Exit post/rope and diegetic altitude cairn on the starting cloud (1, 2, or 3 notches).
      const startCloud = stage.clouds[0];
      drawExitRope(ctx, Math.round(offsetX + SKY_EXIT_X), Math.round(artY + startCloud.y), time, reducedMotion);
      drawTierMarker(ctx, Math.round(offsetX + startCloud.x1 + 15), Math.round(artY + startCloud.y), stage.tier);

      // Goal cloud cue: rising updraft ribbons on Levels 1 & 2, Summit Flag on Level 3.
      const goal = skyGoalCloud(stageId);
      if (stage.nextScene !== null) {
        drawGoalUpdraft(
          ctx,
          Math.round(offsetX + goal.x1),
          Math.round(offsetX + goal.x2),
          Math.round(artY + goal.y),
          time,
          reducedMotion,
        );
      } else {
        drawSummitFlag(ctx, Math.round(offsetX + goal.x2 - 18), Math.round(artY + goal.y), time, reducedMotion);
      }

      // Patrolling dark storm-puff hazards.
      const stormGrid = !reducedMotion && Math.floor(time * 6) % 2 === 1 ? STORM_B : STORM_A;
      const stormImg = sprite(stormGrid, STORM_PALETTE, STORM_HALO);
      for (const hazard of activeSkyHazards(activeRuntime.elapsed, reducedMotion, stageId)) {
        ctx.drawImage(
          stormImg,
          Math.round(offsetX + hazard.x - stormImg.width / 2),
          Math.round(artY + hazard.y - stormImg.height / 2),
        );
      }

      drawTreats(ctx, stage.treats, foundTreats, offsetX, artY, time, reducedMotion);
    },
  };
}
