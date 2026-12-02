// The office: a dark dithered backdrop with the room cut out of it. The room is drawn once and blitted.

import { createBackdrop, createOfficeRoom, drawLightSwitch, drawOfficeMug } from "../art/office-interior.ts";
import { drawCat } from "../art/secrets.ts";
import { drawTreats } from "../art/treats.ts";
import { OFFICE_STOPS, OFFICE_TREATS } from "../levels/office.ts";
import { isPaletteInverted } from "../render/palette.ts";
import type { SceneArt } from "./types.ts";

export function createOfficeArt(): SceneArt {
  const exitLabel = OFFICE_STOPS.find((stop) => stop.id === "exit")?.label ?? "";
  // Built on the first resize, and after that only when their own inputs (or palette polarity) change,
  // so walking back in through the door rebuilds nothing.
  let builtInverted: boolean | undefined;
  let backdrop: { canvas: HTMLCanvasElement; W: number; H: number } | undefined;
  let room: { canvas: HTMLCanvasElement; groundBand: number } | undefined;

  return {
    resize(W, H, groundBand) {
      const inverted = isPaletteInverted();
      if (builtInverted !== inverted) {
        builtInverted = inverted;
        backdrop = undefined;
        room = undefined;
      }
      if (backdrop?.W !== W || backdrop.H !== H) backdrop = { canvas: createBackdrop(W, H), W, H };
      if (room?.groundBand !== groundBand) room = { canvas: createOfficeRoom(exitLabel, groundBand), groundBand };
    },
    draw(ctx, { artY, offsetX, time, reducedMotion, player, foundTreats, officeMug, darkMode }) {
      if (!backdrop || !room) return;
      // The backdrop covers the whole screen. It moves with the room, one dither cell at a time, so it doesn't swim
      // when the camera pans.
      ctx.drawImage(backdrop.canvas, (offsetX & 7) - 8, 0);
      // The room canvas starts at world y = 0.
      ctx.drawImage(room.canvas, offsetX, artY);
      drawLightSwitch(ctx, offsetX, artY, darkMode ?? false);
      drawTreats(ctx, OFFICE_TREATS, foundTreats, offsetX, artY, time, reducedMotion);
      drawOfficeMug(ctx, offsetX, artY, time, reducedMotion, officeMug ?? { visible: true, warm: false });
      drawCat(ctx, offsetX, artY, reducedMotion ? 0 : time, player);
    },
  };
}
