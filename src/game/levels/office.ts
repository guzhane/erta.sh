// The office interior: one small room, about a screen wide. Same world units as the street (x grows right,
// y grows down, the floor is the physics ground).

import { stopLabels } from "../../data/labels.ts";
import { DEFAULT_PHYSICS, type Platform } from "../engine/physics.ts";
import { type Stop, WORLD_H } from "./outside.ts";

export const OFFICE_W = 220;
// The room is as tall as the street, so the two scenes share one ground line on screen.
export const OFFICE_H = WORLD_H;
export const OFFICE_GROUND_Y = DEFAULT_PHYSICS.groundY;
// Walls are 6 px thick; the character stops a little before them.
export const OFFICE_WALL = 6;
export const OFFICE_PLAY_MIN = 14;
export const OFFICE_PLAY_MAX = 196;
// Where you stand when you walk in, or when ?at=office starts you here: between the door and the desk.
export const OFFICE_START_X = 78;

export const OFFICE_PLATFORMS: readonly Platform[] = [];

// The glass of the computer's screen: its center in world x and in rows above the floor (see art/office-interior.ts).
// The zoom (levels/zoom.ts) goes into this point.
export const COMPUTER_SCREEN = { x: 136, above: 26, size: 12 } as const;

// Left to right. The computer opens the desktop (components/Desktop.astro) rather than a panel.
export const OFFICE_STOPS: readonly Stop[] = [
  { id: "exit", centerX: 30, halfWidth: 14, kind: "door", content: { type: "office", id: "exit" }, label: stopLabels.exit },
  {
    id: "computer",
    centerX: 136,
    halfWidth: 26,
    kind: "object",
    content: { type: "office", id: "computer" },
    label: stopLabels.computer,
  },
];
