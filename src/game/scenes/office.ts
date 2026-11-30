// The office: a dark dithered backdrop with the room cut out of it. The room is drawn once and blitted.

import { createBackdrop, createOfficeRoom } from "../art/office-interior.ts";
import { OFFICE_STOPS } from "../levels/office.ts";
import { CREAM } from "../render/palette.ts";
import type { SceneArt } from "./types.ts";

export function createOfficeArt(): SceneArt {
  const exitLabel = OFFICE_STOPS.find((stop) => stop.id === "exit")?.label ?? "";
  let backdrop = createBackdrop(1, 1);
  let room = createOfficeRoom(exitLabel, 8);

  return {
    resize(W, H, groundBand) {
      backdrop = createBackdrop(W, H);
      room = createOfficeRoom(exitLabel, groundBand);
    },
    draw(ctx, { W, H, artY, offsetX }) {
      ctx.fillStyle = CREAM;
      ctx.fillRect(0, 0, W, H);
      // The backdrop moves with the room, one dither cell at a time, so it doesn't swim when the camera pans.
      ctx.drawImage(backdrop, (offsetX & 7) - 8, 0);
      // The room canvas starts at world y = 0.
      ctx.drawImage(room, offsetX, artY);
    },
  };
}
