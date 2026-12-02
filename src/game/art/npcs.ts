// Quest NPC sprites (Akyaka Fisherman, Tech Recruiter, and Talks Stagehand) plus shared world geometry for all
// five street NPCs (fisherman, recruiter, stagehand, hovering pig, and old warrior). Strictly two-color (ink and
// cream) with 1 px cream halos so they read cleanly over dithered scenery and trees.

import type { QuestNpcId } from "../../data/quests.ts";
import { GROUND_Y, STOPS, WANDERER_X } from "../levels/outside.ts";
import { CREAM, INK } from "../render/palette.ts";
import { sprite, thinHalo } from "../render/sprite.ts";
import { PIG_H, PIG_W } from "./mascot.ts";
import { WANDERER_ANCHOR, WANDERER_H, WANDERER_HEAD_DX, WANDERER_W } from "./wanderer.ts";

export const palette: Record<string, string> = {
  K: INK,
  C: CREAM,
};

const HALO = thinHalo(CREAM);

// --- Akyaka Fisherman -----------------------------------------------------------------------

/** World x of the Akyaka Fisherman, centered in the clearing between Pine #1 (150) and Pine #2 (215). */
export const FISHERMAN_X = 182;

// 26x25 grid, sitting on a small crate facing right, wearing a skipper cap, holding an angled fishing rod with a
// tiny bait bucket behind his crate. Two idle frames gently bob the rod tip every ~2.4 s.
const FISHERMAN_A: string[] = [
  ".......KKKKKK.............",
  "......KKCCKKKK............",
  "......KKKKKKKKKK..........",
  "......KKCCCCCCK...........",
  "......KCCCCCKCK...........",
  "......KCCCCCCCCK.......KK.",
  ".......KCCCKKKK.......K..K",
  ".......KCCCCCK.......K...K",
  ".......KKCCCCKK.....K....K",
  "......KKKKKKKK.....K.....K",
  "......KCCKKKKKK...K......K",
  "......KKCCKKKKK..K........",
  "......KKKKCCKKK.K.........",
  "......KKKKKKKCCK..........",
  "......KKKKKKKK............",
  "......KCCCCCCCCK..........",
  "......KCCCCCCCCK..........",
  ".KKK..KKKKKKKCCK..........",
  "K...K.KCCCCCKCCK..........",
  "KKKKK.KCCCCCKCCK..........",
  "KCCCK.KKKKKKKCCK..........",
  "KCCCK.KCCCCCKCCK..........",
  "KKKKK.KCCCCCKKKKK.........",
  "KCCCK.KCCCCCKKCCKK........",
  "KKKKK.KKKKKKKKKKKK........",
];

const FISHERMAN_B: string[] = [
  ".......KKKKKK.............",
  "......KKCCKKKK............",
  "......KKKKKKKKKK..........",
  "......KKCCCCCCK...........",
  "......KCCCCCKCK...........",
  "......KCCCCCCCCK..........",
  ".......KCCCKKKK........KK.",
  ".......KCCCCCK.......KK..K",
  ".......KKCCCCKK.....K....K",
  "......KKKKKKKK.....K.....K",
  "......KCCKKKKKK...K......K",
  "......KKCCKKKKK..K.......K",
  "......KKKKCCKKK.K.........",
  "......KKKKKKKCCK..........",
  "......KKKKKKKK............",
  "......KCCCCCCCCK..........",
  "......KCCCCCCCCK..........",
  ".KKK..KKKKKKKCCK..........",
  "K...K.KCCCCCKCCK..........",
  "KKKKK.KCCCCCKCCK..........",
  "KCCCK.KKKKKKKCCK..........",
  "KCCCK.KCCCCCKCCK..........",
  "KKKKK.KCCCCCKKKKK.........",
  "KCCCK.KCCCCCKKCCKK........",
  "KKKKK.KKKKKKKKKKKK........",
];

export const FISHERMAN_W = FISHERMAN_A[0].length;
export const FISHERMAN_H = FISHERMAN_A.length;
/** Sprite column aligned with FISHERMAN_X (center of his head/cap). */
export const FISHERMAN_ANCHOR = 10;

export type NpcIdleFrame = "frameA" | "frameB";

/** Fisherman idle loop: gentle rod tip bob every 2.4 s (holds frameA with reduced motion). */
export function fishermanFrame(time: number, reducedMotion: boolean): NpcIdleFrame {
  if (reducedMotion) return "frameA";
  const t = ((time % 2.4) + 2.4) % 2.4;
  return t < 1.2 ? "frameA" : "frameB";
}

const FISHERMAN_FRAMES: Record<NpcIdleFrame, string[]> = {
  frameA: FISHERMAN_A,
  frameB: FISHERMAN_B,
};

/** Draws the Akyaka Fisherman sitting on his crate, boots resting on `groundY`. */
export function drawFisherman(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  groundY: number,
  time: number,
  reducedMotion: boolean,
) {
  const img = sprite(FISHERMAN_FRAMES[fishermanFrame(time, reducedMotion)], palette, HALO);
  ctx.drawImage(img, Math.round(offsetX + FISHERMAN_X - FISHERMAN_ANCHOR) - HALO.side, Math.round(groundY) - img.height);
}

// --- Tech Recruiter -------------------------------------------------------------------------

/** World x of the Tech Recruiter, standing in the clearing between Pine #3 (830) and Pinlet (872). */
export const RECRUITER_X = 852;

// 19x31 grid, standing facing left (toward visitors arriving from Reyz), wearing glasses and a blazer/tie,
// holding a clipboard. Two idle frames perform a subtle clipboard glance/nod every ~2.4 s.
const RECRUITER_A: string[] = [
  ".......KKKKKK......",
  "......KKKKKKKK.....",
  ".....KKKKKKKKKK....",
  ".....KCCCCCCKKK....",
  "....KKCKKCKCCKK....",
  "....KCCKKCCKCCK....",
  ".....KCCCCCKKK.....",
  "......KCCCCKK......",
  ".......KKKKKK......",
  ".......KCCCCK......",
  "......KKKKKKKK.....",
  "..KK..KKKCCKKK.....",
  "KKKKK.KKKCCKKKK....",
  "KCCCK.KKCCCKKKK....",
  "KCKCK.KKKKKKKCK....",
  "KCCCKCCKKCCKKKK....",
  "KCKCKKKCCKKKKKK....",
  "KKKKK..KKKKKKK.....",
  "......KKKKKKKK.....",
  "......KCCCCCCK.....",
  "......KCCCCCCK.....",
  "......KCCKKCCK.....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  "....KKCCK..KKCK....",
  "....KKKKK..KKKK....",
];

const RECRUITER_B: string[] = [
  "...................",
  ".......KKKKKK......",
  "......KKKKKKKK.....",
  ".....KKKKKKKKKK....",
  ".....KCCCCCCKKK....",
  "....KKCKKCKCCKK....",
  "....KCCKKCCKCCK....",
  ".....KCCCCCKKK.....",
  "......KCCCCKK......",
  ".......KKKKKK......",
  "..KK..KKKKKKKK.....",
  "KKKKK.KKKCCKKK.....",
  "KCCCK.KKKCCKKKK....",
  "KCKCK.KKCCCKKKK....",
  "KCCCKCCKKCCKKCK....",
  "KCKCKKKCCKKKKKK....",
  "KKKKK.KKKKKKKKK....",
  ".......KKKKKKK.....",
  "......KKKKKKKK.....",
  "......KCCCCCCK.....",
  "......KCCCCCCK.....",
  "......KCCKKCCK.....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  ".....KCCK..KCCK....",
  "....KKCCK..KKCK....",
  "....KKKKK..KKKK....",
];

export const RECRUITER_W = RECRUITER_A[0].length;
export const RECRUITER_H = RECRUITER_A.length;
/** Sprite column aligned with RECRUITER_X (center of head). */
export const RECRUITER_ANCHOR = 9;

/** Recruiter idle loop: subtle clipboard glance every 2.4 s (holds frameA with reduced motion). */
export function recruiterFrame(time: number, reducedMotion: boolean): NpcIdleFrame {
  if (reducedMotion) return "frameA";
  const t = ((time % 2.4) + 2.4) % 2.4;
  return t < 1.4 ? "frameA" : "frameB";
}

const RECRUITER_FRAMES: Record<NpcIdleFrame, string[]> = {
  frameA: RECRUITER_A,
  frameB: RECRUITER_B,
};

/** Draws the Tech Recruiter standing after Reyz, boots on `groundY`. */
export function drawRecruiter(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  groundY: number,
  time: number,
  reducedMotion: boolean,
) {
  const img = sprite(RECRUITER_FRAMES[recruiterFrame(time, reducedMotion)], palette, HALO);
  ctx.drawImage(img, Math.round(offsetX + RECRUITER_X - RECRUITER_ANCHOR) - HALO.side, Math.round(groundY) - img.height);
}

// --- Talks Stagehand ------------------------------------------------------------------------

/** World x of the Talks Stagehand, standing right beside the Talks Stage left step (1111). */
export const STAGEHAND_X = 1096;

// 19x31 grid, standing beside the stage facing right, wearing an over-ear AV headset with a tiny mic boom and
// holding a cream/ink clipboard. Two idle frames perform a subtle clipboard/nod check every ~2.2 s.
const STAGEHAND_A: string[] = [
  "......KKK..........",
  ".....KKCKK.........",
  "....KKKKKKKK.......",
  "....KKCKCCCCK......",
  "....KKKCKCCKCK.....",
  "....KKKCKCCCCCK....",
  "....KKKKKCCCCK.....",
  ".....KKKCKCCCKK....",
  "......KKCKKKKK.....",
  ".......KCCCCK......",
  ".....KKKKKKKK......",
  ".....KKCCKKKK..KK..",
  "....KKKCCKKKK.KKKKK",
  "....KKKKCCKKK.KCCCK",
  "....KKKKKKKKK.KCKCK",
  "....KKKKCCKKCCKCCCK",
  "....KKKKKKCCKKKCKCK",
  ".....KKKKKKK..KKKKK",
  ".....KKKKKKKK......",
  ".....KCCCCCCK......",
  ".....KCCCCCCK......",
  ".....KCCKKCCK......",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCKK..KCCKK....",
  "....KKKK..KKKKK....",
];

const STAGEHAND_B: string[] = [
  "...................",
  "......KKK..........",
  ".....KKCKK.........",
  "....KKKKKKKK.......",
  "....KKCKCCCCK......",
  "....KKKCKCCKCK.....",
  "....KKKCKCCCCCK....",
  "....KKKKKCCCCK.....",
  ".....KKKCKCCCKK....",
  "......KKCKKKKK.....",
  ".....KKKKKKKK..KK..",
  ".....KKCCKKKK.KKKKK",
  "....KKKCCKKKK.KCCCK",
  "....KKKKCCKKK.KCKCK",
  "....KKKKCCKKCCKCCCK",
  "....KKKKKKCCKKKCKCK",
  "....KKKKKKKKK.KKKKK",
  ".....KKKKKKK.......",
  ".....KKKKKKKK......",
  ".....KCCCCCCK......",
  ".....KCCCCCCK......",
  ".....KCCKKCCK......",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCCK..KCCK.....",
  "....KCKK..KCCKK....",
  "....KKKK..KKKKK....",
];

export const STAGEHAND_W = STAGEHAND_A[0].length;
export const STAGEHAND_H = STAGEHAND_A.length;
/** Sprite column aligned with STAGEHAND_X (center of his head/headset). */
export const STAGEHAND_ANCHOR = 8;

/** Stagehand idle loop: subtle clipboard/nod check every 2.2 s (holds frameA with reduced motion). */
export function stagehandFrame(time: number, reducedMotion: boolean): NpcIdleFrame {
  if (reducedMotion) return "frameA";
  const t = ((time % 2.2) + 2.2) % 2.2;
  return t < 1.3 ? "frameA" : "frameB";
}

const STAGEHAND_FRAMES: Record<NpcIdleFrame, string[]> = {
  frameA: STAGEHAND_A,
  frameB: STAGEHAND_B,
};

/** Draws the Talks Stagehand standing beside the stage, boots on `groundY`. */
export function drawStagehand(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  groundY: number,
  time: number,
  reducedMotion: boolean,
) {
  const img = sprite(STAGEHAND_FRAMES[stagehandFrame(time, reducedMotion)], palette, HALO);
  ctx.drawImage(img, Math.round(offsetX + STAGEHAND_X - STAGEHAND_ANCHOR) - HALO.side, Math.round(groundY) - img.height);
}

// --- Shared NPC sprites export & world geometry ---------------------------------------------

/** Every sprite grid in this file with its strictly two-color palette (checked by sprites.test.ts). */
export const npcSprites = {
  grids: [FISHERMAN_A, FISHERMAN_B, RECRUITER_A, RECRUITER_B, STAGEHAND_A, STAGEHAND_B],
  palette,
};

// Pinlet's flying pig geometry (matches art/mascot.ts: boardX + PIG_DX + PIG_W / 2).
const PINLET_BOARD_X = STOPS.find((stop) => stop.id === "pinlet")?.centerX ?? 900;
const PIG_DX = 12;
const PIG_HOVER = 74;
const PIG_MAX_RISE = 3;

/** World x centered over the hovering pig above Pinlet's noticeboard. */
export const PIG_NPC_X = Math.floor(PINLET_BOARD_X + PIG_DX + PIG_W / 2);

export type WorldRect = { left: number; top: number; right: number; bottom: number };

/** World bounding box for each quest NPC so speech bubbles stay clear of their sprite. */
export function npcBox(id: QuestNpcId): WorldRect {
  switch (id) {
    case "fisherman": {
      const left = FISHERMAN_X - FISHERMAN_ANCHOR;
      return { left, top: GROUND_Y - FISHERMAN_H, right: left + FISHERMAN_W, bottom: GROUND_Y };
    }
    case "recruiter": {
      const left = RECRUITER_X - RECRUITER_ANCHOR;
      return { left, top: GROUND_Y - RECRUITER_H, right: left + RECRUITER_W, bottom: GROUND_Y };
    }
    case "stagehand": {
      const left = STAGEHAND_X - STAGEHAND_ANCHOR;
      return { left, top: GROUND_Y - STAGEHAND_H, right: left + STAGEHAND_W, bottom: GROUND_Y };
    }
    case "pig": {
      const left = PINLET_BOARD_X + PIG_DX;
      return {
        left,
        top: GROUND_Y - PIG_HOVER - PIG_MAX_RISE - PIG_H,
        right: left + PIG_W,
        bottom: GROUND_Y - PIG_HOVER,
      };
    }
    case "warrior": {
      const left = WANDERER_X - WANDERER_ANCHOR;
      return { left, top: GROUND_Y - WANDERER_H, right: left + WANDERER_W, bottom: GROUND_Y };
    }
  }
}

/** World anchor point above each NPC's head for speech bubble tails. */
export function npcHead(id: QuestNpcId): { x: number; y: number } {
  switch (id) {
    case "fisherman":
      return { x: FISHERMAN_X, y: GROUND_Y - FISHERMAN_H };
    case "recruiter":
      return { x: RECRUITER_X, y: GROUND_Y - RECRUITER_H };
    case "stagehand":
      return { x: STAGEHAND_X, y: GROUND_Y - STAGEHAND_H };
    case "pig":
      return { x: PIG_NPC_X, y: npcBox("pig").top };
    case "warrior":
      return { x: WANDERER_X + WANDERER_HEAD_DX, y: GROUND_Y - WANDERER_H };
  }
}

/** World position for the E prompt pointer tip above each NPC, leaving 2 px air gap above sprite + halo. */
export function npcPromptSpot(id: QuestNpcId): { x: number; y: number } {
  const head = npcHead(id);
  switch (id) {
    case "pig":
      return { x: head.x, y: head.y - 3 };
    case "fisherman":
    case "recruiter":
    case "stagehand":
      return { x: head.x, y: head.y - 4 };
    case "warrior":
      return { x: head.x, y: head.y - 5 };
  }
}
