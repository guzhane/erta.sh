// The office interior: one small room, about a screen wide. Same world units as the street (x grows right,
// y grows down, the floor is the physics ground).

import { DEFAULT_PHYSICS, type Platform } from "../engine/physics.ts";
import type { Stop } from "./outside.ts";

export const OFFICE_W = 220;
export const OFFICE_H = 235;
export const OFFICE_GROUND_Y = DEFAULT_PHYSICS.groundY;
// Walls are 6 px thick; the character stops a little before them.
export const OFFICE_WALL = 6;
export const OFFICE_PLAY_MIN = 14;
export const OFFICE_PLAY_MAX = 196;
// Where you stand when you walk in, or when ?at=office starts you here: between the door and the desk.
export const OFFICE_START_X = 78;

export const OFFICE_PLATFORMS: readonly Platform[] = [];

// Left to right. The panel for "computer" is data/office.ts.
export const OFFICE_STOPS: readonly Stop[] = [
  { id: "exit", centerX: 30, halfWidth: 14, kind: "door", content: { type: "office", id: "exit" }, label: "Exit" },
  { id: "computer", centerX: 148, halfWidth: 26, kind: "object", content: { type: "office", id: "computer" }, label: "Computer" },
];
