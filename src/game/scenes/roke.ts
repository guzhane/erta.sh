// Roke Knoll scene: bakes the Miyazaki-inspired golden-hour sky and static knoll/tree/jetty once per viewport size,
// and draws the shimmering Archipelago sea, drifting leaves, Sparrowhawk, and gently bobbing Lookfar each frame.

import { createRokeSky, createRokeWorld, drawDriftingLeaves, drawLookfar, drawRokeSea, drawSparrowhawk } from "../art/roke.ts";
import { ROKE_GROUND_Y } from "../levels/roke.ts";
import type { SceneArt } from "./types.ts";

export function createRokeArt(): SceneArt {
  let sky: { canvas: HTMLCanvasElement; W: number; H: number; artY: number } | undefined;
  let world: { canvas: HTMLCanvasElement; W: number; H: number; offsetX: number; groundY: number } | undefined;

  return {
    resize(_W, _H, _groundBand) {
      sky = undefined;
      world = undefined;
    },
    draw(ctx, { W, H, artY, offsetX, time, reducedMotion }) {
      if (sky?.W !== W || sky.H !== H || sky.artY !== artY) {
        sky = { canvas: createRokeSky(W, H, artY), W, H, artY };
      }
      const groundY = artY + ROKE_GROUND_Y;
      if (world?.W !== W || world.H !== H || world.offsetX !== offsetX || world.groundY !== groundY) {
        world = { canvas: createRokeWorld(W, H, offsetX, groundY), W, H, offsetX, groundY };
      }
      ctx.drawImage(sky.canvas, 0, 0);
      drawRokeSea(ctx, offsetX, artY, W, H, time, reducedMotion);
      ctx.drawImage(world.canvas, 0, 0);
      drawDriftingLeaves(ctx, offsetX, groundY, time, reducedMotion);
      drawSparrowhawk(ctx, offsetX, groundY, time, reducedMotion);
      drawLookfar(ctx, offsetX, groundY, time, reducedMotion);
    },
  };
}
