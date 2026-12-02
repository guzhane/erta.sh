// The office interior: one small room, about a screen wide. Same world units as the street (x grows right,
// y grows down, the floor is the physics ground).

import { stopLabels } from "../../data/labels.ts";
import { DEFAULT_PHYSICS, type Platform } from "../engine/physics.ts";
import type { TreatSpot } from "../treats.ts";
import { type Stop, WORLD_H } from "./outside.ts";

export const OFFICE_W = 220;
export const OFFICE_H = WORLD_H;
// The room is a box in the middle of the screen: OFFICE_ROOM_H rows from the floor line up to the top of the ceiling,
// and OFFICE_FLOOR_H rows of floor and bottom wall under the line (art/office-interior.ts draws both).
export const OFFICE_ROOM_H = 84;
export const OFFICE_FLOOR_H = 24;
export const OFFICE_GROUND_Y = DEFAULT_PHYSICS.groundY;
// Walls are 6 px thick; the character stops a little before them.
export const OFFICE_WALL = 6;
export const OFFICE_PLAY_MIN = 14;
export const OFFICE_PLAY_MAX = 196;
// Where you stand when you walk in, or when ?at=office starts you here: between the door and the chair, just out of
// range of both prompts.
export const OFFICE_START_X = 70;

export const OFFICE_PLATFORMS: readonly Platform[] = [];

// Where the furniture you can use stands. The drawing (art/office-interior.ts), the stops below, the prompt's height
// (art/markers.ts) and the zoom all read these, so moving the door or the computer moves everything that follows it.
export const EXIT_X = 30;
/**
 * The exit door, in rows up from the floor: the door is `door.h` tall, and the EXIT sign `sign.h` tall with its bottom
 * `sign.gap` rows above the door's top. `top` is the top of the sign, the whole thing's height, which the prompt clears
 * (with its usual gap, under the ceiling: office.test.ts).
 */
export const EXIT = (() => {
  const door = { w: 21, h: 40 };
  const sign = { h: 9, gap: 6 };
  return { door, sign, top: door.h + sign.gap + sign.h } as const;
})();
/** Rows from the floor up to the desk's top edge. */
export const DESK_TOP = 14;
/**
 * The computer on the desk: `x` is the middle of its screen, `top` the rows from the floor up to the top of the
 * monitor, and `glass` the lit part of the screen (`top` again counted up from the floor, to its first row).
 */
export const COMPUTER = { x: 136, top: DESK_TOP + 19, glass: { w: 12, h: 8, top: DESK_TOP + 16 } } as const;

// The glass of the computer's screen: its center in world x and in rows above the floor, and its width.
// The zoom (levels/zoom.ts) goes into this point.
export const COMPUTER_SCREEN = {
  x: COMPUTER.x,
  above: COMPUTER.glass.top - COMPUTER.glass.h / 2,
  size: COMPUTER.glass.w,
} as const;

/** Where you stand to use the computer: beside the chair, left of the desk, so the monitor stays in sight next to you. */
export const COMPUTER_STAND_X = COMPUTER.x - 26;
/** The coffee mug on the desk beside the computer (48 px right of COMPUTER_STAND_X, 22 px left of OFFICE_CAT_X). */
export const OFFICE_MUG = { x: COMPUTER.x + 22, y: OFFICE_GROUND_Y, deskTop: OFFICE_GROUND_Y - DESK_TOP } as const;
/** Where Miso naps on the floor: between the desk right edge (166) and the olive tree pot (193). */
export const OFFICE_CAT_X = 180;

/** Wall light switch right beside the exit door, between the door frame (42) and bay window frame (52). */
export const LIGHT_SWITCH = { x: 47, top: 30, w: 5, h: 7 } as const;

// Left to right. The computer opens the desktop (components/Desktop.astro) rather than a panel; its prompt floats
// over the monitor, not over the hero.
export const OFFICE_STOPS: readonly Stop[] = [
  {
    id: "exit",
    centerX: EXIT_X,
    halfWidth: 14,
    range: 16,
    kind: "door",
    content: { type: "office", id: "exit" },
    label: stopLabels.exit,
  },
  {
    id: "light-switch",
    centerX: LIGHT_SWITCH.x,
    halfWidth: 3,
    range: 14,
    kind: "switch",
    content: { type: "office", id: "light-switch" },
    label: stopLabels.lightSwitch,
  },
  {
    id: "computer",
    centerX: COMPUTER_STAND_X,
    promptX: COMPUTER.x,
    halfWidth: 26,
    kind: "object",
    content: { type: "office", id: "computer" },
    label: stopLabels.computer,
  },
];

export const OFFICE_TREATS: readonly TreatSpot[] = [];
