// Roke Knoll: the serene hidden hilltop and shore past the left edge of the office roof.
// You jump left off the office roof and arrive on the right side of the knoll, walking left toward the sea and Lookfar.
// Pure data (no DOM), so it can be tested; drawing lives in src/game/art/roke.ts and src/game/scenes/roke.ts.

import { lookfarLabel, rokeMage } from "../../data/roke.ts";
import type { Platform } from "../engine/physics.ts";
import type { TreatSpot } from "../treats.ts";
import { GROUND_Y, type Stop } from "./outside.ts";

export const ROKE_W = 320;
export const ROKE_H = 235;
export const ROKE_GROUND_Y = GROUND_Y;
/** Where the hero arrives on the right side of the knoll after jumping left from the office roof. */
export const ROKE_START_X = 258;
export const ROKE_PLAY_MIN = 88;
export const ROKE_PLAY_MAX = 292;

/** Where the grassy knoll meets the wooden jetty extending left out over the sea. */
export const ROKE_SHORE_X = 140;
/** Center of the wind-bent tree on the knoll. */
export const ROKE_TREE_X = 224;
/** Where Sparrowhawk stands facing seaward (left). */
export const ROKE_MAGE_X = 180;
/** Where the hero stands on the jetty to board Lookfar. */
export const LOOKFAR_STOP_X = 96;
/** Center of the sailboat Lookfar moored beside the jetty (also where its E prompt floats). */
export const LOOKFAR_BOAT_X = 46;

export const ROKE_PLATFORMS: readonly Platform[] = [];
export const ROKE_TREATS: readonly TreatSpot[] = [];

export const ROKE_STOPS: readonly Stop[] = [
  {
    id: "lookfar",
    centerX: LOOKFAR_STOP_X,
    halfWidth: 20,
    kind: "door",
    content: { type: "roke", id: "lookfar" },
    label: lookfarLabel,
    promptX: LOOKFAR_BOAT_X,
  },
  {
    id: rokeMage.id,
    centerX: ROKE_MAGE_X,
    halfWidth: 14,
    kind: "bubble",
    content: { type: "roke", id: rokeMage.id },
    label: rokeMage.heading,
    anchor: "npc",
  },
];
