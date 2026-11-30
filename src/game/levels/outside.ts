// The level: one long walk from the office on the left, past the signpost where it starts, through work
// and projects, to the talks stage at the water's edge on the right.
// World pixels; x grows to the right, y grows down. The physics floor is DEFAULT_PHYSICS.groundY.

import { jobs } from "../../data/jobs.ts";
import { projects } from "../../data/projects.ts";
import { talks } from "../../data/talks.ts";
import { DEFAULT_PHYSICS, type Platform } from "../engine/physics.ts";

export const WORLD_W = 1300;
export const WORLD_H = 235;
export const GROUND_Y = DEFAULT_PHYSICS.groundY;
// Start in the middle: content lies both ways.
export const START_X = 300;
export const SIGNPOST_X = 330;
// The left end is a stone wall (WALL_END), the right end a bank with rocks (ROCKS_START..SHORE_X) and open water
// beyond it. The character stops before the art; stops keep their footprints clear of it.
export const WALL_END = 28;
export const ROCKS_START = 1214;
export const SHORE_X = 1250;
export const PLAY_MIN = 36;
export const PLAY_MAX = 1208;

export const PLATFORMS: readonly Platform[] = [];

// Draft labels for the signpost, to agree with Oguzhan.
export const SIGN_RIGHT = "WORK";
export const SIGN_LEFT = "OFFICE";

export type StopKind = "bubble" | "building" | "object" | "door";
export type StopContent = { type: "intro" | "job" | "project" | "talk" | "office"; id: string };
export type Stop = {
  id: string;
  /** Where the character stands to use the stop. */
  centerX: number;
  /** Half the width the stop's art takes up (its footprint); footprints never overlap. */
  halfWidth: number;
  kind: StopKind;
  content: StopContent;
  /** The short name shown on the stop's marker and, later, in the interaction prompt. */
  label: string;
};

function found<T extends { id: string }>(list: readonly T[], id: string): T {
  const item = list.find((entry) => entry.id === id);
  if (!item) throw new Error(`No content with id "${id}"`);
  return item;
}

const jobStop = (id: string, centerX: number, halfWidth: number): Stop => ({
  id,
  centerX,
  halfWidth,
  kind: "building",
  content: { type: "job", id },
  label: found(jobs, id).company,
});

const projectStop = (id: string, centerX: number, halfWidth: number): Stop => ({
  id,
  centerX,
  halfWidth,
  kind: "object",
  content: { type: "project", id },
  label: found(projects, id).name,
});

// Left to right. Ids of job, project and talk stops are the ids in src/data/.
export const STOPS: readonly Stop[] = [
  { id: "office", centerX: 70, halfWidth: 40, kind: "door", content: { type: "office", id: "office" }, label: "Office" },
  { id: "intro", centerX: START_X, halfWidth: 30, kind: "bubble", content: { type: "intro", id: "intro" }, label: "Hello" },
  // Footprints match the art in src/game/art/buildings.ts (half the building width, plus a little air).
  jobStop("yonelis", 450, 34),
  jobStop("atolye15", 600, 44),
  jobStop("reyz", 750, 40),
  projectStop("pinlet", 900, 28),
  projectStop("ember", 1020, 28),
  {
    id: talks[0].id,
    centerX: 1160,
    halfWidth: 45, // the stage in src/game/art/stage.ts is 90 wide
    kind: "object",
    content: { type: "talk", id: talks[0].id },
    label: "Talks",
  },
];
export const STOP_RANGE = 40;

// ?x=<number> starts the walk there instead of at the signpost (handy for screenshots). Anything that
// isn't a number is ignored; numbers are clamped to where the character can stand.
export function startXFromSearch(search: string): number {
  const raw = new URLSearchParams(search).get("x");
  const value = raw === null || raw.trim() === "" ? Number.NaN : Number(raw);
  if (!Number.isFinite(value)) return START_X;
  return Math.min(PLAY_MAX, Math.max(PLAY_MIN, Math.round(value)));
}
