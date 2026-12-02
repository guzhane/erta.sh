// The street: sky, parallax scenery, the signpost, the ground, the end walls and the stops' markers. Everything that
// never changes (signpost, walls, the forest wall and end, buildings and objects, the stage, the crate piles, the office front) is drawn
// once into two world-sized layers and blitted each frame; only the wanderer (he blinks) and the prompts stay per-frame.

import { drawThicketBeyond, drawWallBeyond } from "../art/beyond.ts";
import { drawForestEnd, drawLeftWall } from "../art/boundaries.ts";
import { drawCanopy } from "../art/forest.ts";
import { drawMarker } from "../art/markers.ts";
import { drawPig } from "../art/mascot.ts";
import { drawFisherman, drawRecruiter, drawStagehand } from "../art/npcs.ts";
import { drawHiddenBox, HIDDEN_BOX } from "../art/office.ts";
import { drawRadio } from "../art/radio.ts";
import {
  CLOUD_BAND,
  CLOUDS,
  createGround,
  createLayers,
  createScenery,
  GROUND_LIP,
  groundMargin,
  LAYER_MARGIN,
  MAX_VIEW_W,
  pine,
  skyWash,
} from "../art/scenery.ts";
import { drawPiles } from "../art/secrets.ts";
import { drawSignpost } from "../art/signpost.ts";
import { drawTreats } from "../art/treats.ts";
import { drawWanderer } from "../art/wanderer.ts";
import {
  FOREST_START,
  GROUND_Y,
  PINES,
  RADIO_X,
  SIGN_LEFT,
  SIGN_RIGHT,
  SIGNPOST_X,
  SKY_PINE_PLATFORM,
  SKY_PINE_X,
  STOPS,
  TREATS,
  WORLD_H,
  WORLD_W,
} from "../levels/outside.ts";
import { createCanvas } from "../render/canvas.ts";
import { cream, ink, isPaletteInverted } from "../render/palette.ts";
import type { SceneArt } from "./types.ts";

// Room either side of the world in the layers (a multiple of the 8 px dither cell): the wall's first stones start left
// of world x = 0.
const LAYER_PAD = 16;
// The same for a screen W wide: one wider than the world shows the world centered, with the wall, the forest and the
// thicket carried on to the screen's edges (art/beyond.ts).
const layerPad = (W: number) => LAYER_PAD + 8 * Math.ceil(Math.max(0, W - WORLD_W) / 16);

const PINLET_X = STOPS.find((stop) => stop.id === "pinlet")?.centerX;

// Draws the visible columns of a layer whose left edge is at screen x `left` and top at `top`.
function blit(ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement, left: number, top: number, W: number) {
  const sx = Math.max(0, -left);
  const sw = Math.min(layer.width - sx, W - left - sx);
  if (sw > 0) ctx.drawImage(layer, sx, 0, sw, layer.height, left + sx, top, sw, layer.height);
}

// A world-sized canvas with `pad` columns either side of the world.
const createLayer = (pad: number) => createCanvas(WORLD_W + pad * 2, WORLD_H);

// The forest wall, the pines and the signpost stand behind the ground's lip (and behind the buildings and objects).
function createSignLayer(pad: number): HTMLCanvasElement {
  const { canvas, ctx } = createLayer(pad);
  ctx.fillStyle = ink();
  drawCanopy(ctx, pad, WORLD_W + pad);
  ctx.fillStyle = ink();
  // In the forest the crown's highlights are painted over the dark wall; on the street they cut through to the sky.
  for (const tree of PINES) pine(ctx, pad + tree.x, tree.height, tree.lean, tree.x > FOREST_START);
  drawSignpost(ctx, pad + SIGNPOST_X, GROUND_Y, SIGN_RIGHT, SIGN_LEFT);
  return canvas;
}

// Everything that stands on the ground, in the order it was drawn before: walls, the forest end, markers, crate piles.
function createStandingLayer(pad: number): HTMLCanvasElement {
  const { canvas, ctx } = createLayer(pad);
  drawWallBeyond(ctx, pad, GROUND_Y, pad);
  drawLeftWall(ctx, pad, GROUND_Y);
  drawThicketBeyond(ctx, pad, GROUND_Y, WORLD_W + pad);
  drawForestEnd(ctx, pad, GROUND_Y);
  for (const stop of STOPS) drawMarker(ctx, stop, pad + stop.centerX, GROUND_Y);
  drawPiles(ctx, pad, GROUND_Y);
  return canvas;
}

export function createOutsideArt(): SceneArt {
  // Nothing is drawn until the first resize, so a visit that starts in the office builds the street when its door is
  // used. After that each piece is rebuilt only when its own inputs (or palette polarity) change.
  let builtInverted: boolean | undefined;
  let scenery: ReturnType<typeof createScenery> | undefined;
  let sky: { canvas: HTMLCanvasElement; W: number } | undefined;
  let ground: { canvas: HTMLCanvasElement; depth: number; margin: number } | undefined;
  // The parallax layers are built for a screen MAX_VIEW_W wide and rebuilt (a step wider) only for a wider one.
  let layers: ReturnType<typeof createLayers> = [];
  let layersFor = MAX_VIEW_W;
  // The world layers only change on a screen wider than the world.
  let world: { sign: HTMLCanvasElement; standing: HTMLCanvasElement; pad: number } | undefined;

  return {
    resize(W, _H, groundBand) {
      const inverted = isPaletteInverted();
      if (builtInverted !== inverted) {
        builtInverted = inverted;
        scenery = undefined;
        sky = undefined;
        ground = undefined;
        layers = [];
        layersFor = MAX_VIEW_W;
        world = undefined;
      }
      if (!scenery) {
        scenery = createScenery();
        layers = scenery.layers;
      }
      if (sky?.W !== W) sky = { canvas: skyWash(W), W };
      const margin = groundMargin(W);
      const depth = Math.max(8, groundBand);
      if (ground?.depth !== depth || ground.margin !== margin) ground = { canvas: createGround(depth, margin), depth, margin };
      const pad = layerPad(W);
      if (world?.pad !== pad) world = { sign: createSignLayer(pad), standing: createStandingLayer(pad), pad };
      if (W > layersFor) {
        layersFor = Math.ceil(W / 256) * 256;
        layers = createLayers(layersFor);
      }
    },
    draw(ctx, { W, H, artY, offsetX, time, reducedMotion, foundTreats, radioPlaying, hiddenBoxRevealed }) {
      if (!scenery || !sky || !ground || !world) return;
      ctx.fillStyle = cream();
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(sky.canvas, 0, 0);

      // Screen-left edge in world x; parallax layers move by a fraction of it.
      const viewX = -offsetX;
      ctx.drawImage(scenery.sun, Math.round(W * 0.72 - viewX * 0.05), artY + 30);
      for (const [x, y, speed] of CLOUDS) {
        const drift = reducedMotion ? 0 : time * speed;
        const cx = ((((x + drift - viewX * 0.1) % CLOUD_BAND) + CLOUD_BAND) % CLOUD_BAND) - LAYER_MARGIN;
        // On a screen wider than what is left of the band, the band starts again beside itself.
        for (let sx = Math.round(cx); sx < W; sx += CLOUD_BAND) ctx.drawImage(scenery.cloud, sx, artY + y);
      }
      for (const layer of layers) {
        blit(ctx, layer.canvas, Math.round(-LAYER_MARGIN - viewX * layer.speed) - layer.lead, artY, W);
      }

      blit(ctx, world.sign, offsetX - world.pad, artY, W);
      ctx.drawImage(ground.canvas, offsetX - ground.margin, artY + GROUND_Y - GROUND_LIP);
      blit(ctx, world.standing, offsetX - world.pad, artY, W);
      drawHiddenBox(ctx, offsetX, artY + GROUND_Y - HIDDEN_BOX.above, Boolean(hiddenBoxRevealed));
      drawTreats(ctx, TREATS, foundTreats, offsetX, artY, time, reducedMotion);
      drawFisherman(ctx, offsetX, artY + GROUND_Y, time, reducedMotion);
      drawRecruiter(ctx, offsetX, artY + GROUND_Y, time, reducedMotion);
      drawStagehand(ctx, offsetX, artY + GROUND_Y, time, reducedMotion);
      drawWanderer(ctx, offsetX, artY + GROUND_Y, time, reducedMotion);
      drawRadio(ctx, offsetX, artY + GROUND_Y, RADIO_X, time, reducedMotion, radioPlaying);
      if (PINLET_X !== undefined) drawPig(ctx, offsetX, artY, PINLET_X, time, reducedMotion);
      // Subtle upward cloud-wisp glint above the tall pine between Reyz and Pinlet hinting at the sky stage.
      const wispBob = reducedMotion ? 0 : Math.floor(time * 2) % 3;
      const wx = Math.round(offsetX + SKY_PINE_X);
      const wy = Math.round(artY + SKY_PINE_PLATFORM.y - 36 - wispBob);
      ctx.fillStyle = ink();
      ctx.fillRect(wx - 4, wy, 9, 1);
      ctx.fillRect(wx - 6, wy + 2, 13, 1);
      ctx.fillRect(wx - 2, wy - 2, 5, 1);
    },
  };
}
