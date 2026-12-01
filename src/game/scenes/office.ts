// The office: a dark dithered backdrop with the room cut out of it. The room is drawn once and blitted.

import { createBackdrop, createOfficeRoom } from "../art/office-interior.ts";
import { OFFICE_STOPS } from "../levels/office.ts";
import { CREAM } from "../render/palette.ts";
import type { SceneArt } from "./types.ts";

export function createOfficeArt(): SceneArt {
  const exitLabel = OFFICE_STOPS.find((stop) => stop.id === "exit")?.label ?? "";
  let backdrop = createBackdrop(1, 1);
  let backdropFor = { W: 1, H: 1 };
  let room = createOfficeRoom(exitLabel, 8);
  let roomFor = 8;

  return {
    // Each is rebuilt only when its own inputs changed, so walking back in through the door rebuilds nothing.
    resize(W, H, groundBand) {
      if (W !== backdropFor.W || H !== backdropFor.H) {
        backdrop = createBackdrop(W, H);
        backdropFor = { W, H };
      }
      if (groundBand !== roomFor) {
        room = createOfficeRoom(exitLabel, groundBand);
        roomFor = groundBand;
      }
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
