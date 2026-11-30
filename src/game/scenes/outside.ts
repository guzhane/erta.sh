// The street: sky, parallax scenery, the signpost, the ground, the end walls and the stops' markers.

import { drawLeftWall, drawShore } from "../art/boundaries.ts";
import { drawMarker } from "../art/markers.ts";
import { CLOUD_BAND, CLOUDS, createGround, type createScenery, GROUND_LIP, LAYER_MARGIN, skyWash } from "../art/scenery.ts";
import { drawNote, drawProps } from "../art/secrets.ts";
import { drawSignpost } from "../art/signpost.ts";
import { GROUND_Y, SIGN_LEFT, SIGN_RIGHT, SIGNPOST_X, STOPS } from "../levels/outside.ts";
import { CREAM } from "../render/palette.ts";
import type { SceneArt } from "./types.ts";

export function createOutsideArt(scenery: ReturnType<typeof createScenery>): SceneArt {
  // Sized to the screen, so rebuilt on resize.
  let sky = skyWash(1);
  let ground = createGround(1);

  return {
    resize(W, _H, groundBand) {
      sky = skyWash(W);
      ground = createGround(Math.max(8, groundBand));
    },
    draw(ctx, { W, H, artY, offsetX, time, reducedMotion, player }) {
      ctx.fillStyle = CREAM;
      ctx.fillRect(0, 0, W, H);
      ctx.drawImage(sky, 0, 0);

      // Screen-left edge in world x; parallax layers move by a fraction of it.
      const viewX = -offsetX;
      ctx.drawImage(scenery.sun, Math.round(W * 0.72 - viewX * 0.05), artY + 30);
      for (const [x, y, speed] of CLOUDS) {
        const drift = reducedMotion ? 0 : time * speed;
        const cx = ((((x + drift - viewX * 0.1) % CLOUD_BAND) + CLOUD_BAND) % CLOUD_BAND) - LAYER_MARGIN;
        ctx.drawImage(scenery.cloud, Math.round(cx), artY + y);
      }
      for (const layer of scenery.layers) {
        ctx.drawImage(layer.canvas, Math.round(-LAYER_MARGIN - viewX * layer.speed), artY);
      }

      drawSignpost(ctx, offsetX + SIGNPOST_X, artY + GROUND_Y, SIGN_RIGHT, SIGN_LEFT);
      ctx.drawImage(ground, offsetX - LAYER_MARGIN, artY + GROUND_Y - GROUND_LIP);
      drawLeftWall(ctx, offsetX, artY + GROUND_Y);
      drawShore(ctx, offsetX, artY + GROUND_Y);
      for (const stop of STOPS) drawMarker(ctx, stop, offsetX + stop.centerX, artY + GROUND_Y);
      drawProps(ctx, offsetX, artY, reducedMotion ? 0 : time, player);
    },
    drawFront(ctx, { artY, offsetX }) {
      drawNote(ctx, offsetX, artY);
    },
  };
}
