// Roke Knoll scene: bakes the Miyazaki-inspired golden-hour sky & sea backdrop, static mountain islands, and
// static knoll/tree/jetty once per viewport size, so each frame only blits cached layers and draws the
// lightweight animated shimmer, drifting leaves, Sparrowhawk, and gently bobbing Lookfar.

import {
  createRokeBackdrop,
  createRokeMountains,
  createRokeWorld,
  drawDriftingLeaves,
  drawLookfar,
  drawRokeSeaMotion,
  drawSparrowhawk,
  ROKE_HORIZON_Y,
  ROKE_MOUNTAIN_H,
  ROKE_MOUNTAIN_LEFT,
  ROKE_WORLD_LEFT,
} from "../art/roke.ts";
import { ROKE_GROUND_Y } from "../levels/roke.ts";
import type { SceneArt } from "./types.ts";

export function createRokeArt(): SceneArt {
  let backdrop: { canvas: HTMLCanvasElement; W: number; H: number; artY: number } | undefined;
  let mountains: HTMLCanvasElement | undefined;
  let world: { canvas: HTMLCanvasElement; W: number; H: number; groundY: number } | undefined;

  return {
    resize(_W, _H, _groundBand) {
      backdrop = undefined;
      world = undefined;
    },
    draw(ctx, { W, H, artY, offsetX, time, reducedMotion }) {
      if (backdrop?.W !== W || backdrop.H !== H || backdrop.artY !== artY) {
        backdrop = { canvas: createRokeBackdrop(W, H, artY), W, H, artY };
      }
      if (!mountains) {
        mountains = createRokeMountains();
      }
      const groundY = artY + ROKE_GROUND_Y;
      if (world?.W !== W || world.H !== H || world.groundY !== groundY) {
        world = { canvas: createRokeWorld(W, H, groundY), W, H, groundY };
      }
      ctx.drawImage(backdrop.canvas, 0, 0);
      ctx.drawImage(mountains, offsetX + ROKE_MOUNTAIN_LEFT, artY + ROKE_HORIZON_Y - ROKE_MOUNTAIN_H);
      drawRokeSeaMotion(ctx, offsetX, artY, W, H, time, reducedMotion);
      ctx.drawImage(world.canvas, offsetX + ROKE_WORLD_LEFT, 0);
      drawDriftingLeaves(ctx, offsetX, groundY, time, reducedMotion);
      drawSparrowhawk(ctx, offsetX, groundY, time, reducedMotion);
      drawLookfar(ctx, offsetX, groundY, time, reducedMotion);
    },
  };
}
