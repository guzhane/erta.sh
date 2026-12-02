// The secret sky cloud gauntlet renderer: strictly two-color (ink and cream) plus the spot-color golden fish biscuit.
// Draws solid clouds, dashed/shaking dissolving wispy clouds, gliding moving clouds, and dark storm-puff hazards.

import { CLOUD_BAND, CLOUDS, createScenery, LAYER_MARGIN, skyWash } from "../art/scenery.ts";
import { drawTreats } from "../art/treats.ts";
import { type ActiveSkyCloud, activeSkyClouds, activeSkyHazards, createSkyRuntime, SKY_TREATS } from "../levels/sky.ts";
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

/** Distant mountain silhouettes peeking along the bottom edge so the player feels high above Akyaka. */
function createHorizon(W: number): HTMLCanvasElement {
  const h = 36;
  const { canvas, ctx } = createCanvas(W, h);
  for (let x = 0; x < W; x++) {
    const ridge = Math.round(12 + Math.sin(x * 0.025) * 7 + Math.sin(x * 0.06 + 1.4) * 4);
    const top = Math.max(2, h - ridge);
    ctx.fillStyle = ink();
    ctx.fillRect(x, top, 1, 1);
    fillTone(ctx, x, top + 1, 1, h - top - 1, () => 0.18);
  }
  return canvas;
}

const DEFAULT_RUNTIME = createSkyRuntime();

export function createSkyArt(): SceneArt {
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
      if (sky?.W !== W) sky = { canvas: skyWash(W), W };
      if (horizon?.W !== W) horizon = { canvas: createHorizon(W), W };
    },
    draw(ctx, { W, H, artY, offsetX, time, reducedMotion, foundTreats, sky: runtime }) {
      if (!scenery || !sky || !horizon) return;
      ctx.fillStyle = cream();
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(sky.canvas, 0, 0);

      const viewX = -offsetX;
      ctx.drawImage(scenery.sun, Math.round(W * 0.78 - viewX * 0.04), artY + 22);
      for (const [x, y, speed] of CLOUDS) {
        const drift = reducedMotion ? 0 : time * speed * 1.25;
        const cx = ((((x + drift - viewX * 0.15) % CLOUD_BAND) + CLOUD_BAND) % CLOUD_BAND) - LAYER_MARGIN;
        for (let sx = Math.round(cx); sx < W; sx += CLOUD_BAND) ctx.drawImage(scenery.cloud, sx, artY + y);
      }

      // Distant mountain peaks far below along the bottom edge of the screen.
      ctx.drawImage(horizon.canvas, 0, H - horizon.canvas.height);

      // Dynamic cloud platforms (solid, wispy dissolving, and gliding moving clouds).
      const activeRuntime = runtime ?? DEFAULT_RUNTIME;
      for (const cloud of activeSkyClouds(activeRuntime, reducedMotion)) {
        if (cloud.kind === "wispy") {
          drawWispyCloud(ctx, cloud, offsetX, artY);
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

      // Patrolling dark storm-puff hazards.
      const stormGrid = !reducedMotion && Math.floor(time * 6) % 2 === 1 ? STORM_B : STORM_A;
      const stormImg = sprite(stormGrid, STORM_PALETTE, STORM_HALO);
      for (const hazard of activeSkyHazards(activeRuntime.elapsed, reducedMotion)) {
        ctx.drawImage(
          stormImg,
          Math.round(offsetX + hazard.x - stormImg.width / 2),
          Math.round(artY + hazard.y - stormImg.height / 2),
        );
      }

      drawTreats(ctx, SKY_TREATS, foundTreats, offsetX, artY, time, reducedMotion);
    },
  };
}
