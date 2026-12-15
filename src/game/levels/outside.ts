// The level: one long walk from the office on the left, past the signpost where it starts, through work
// and projects, past the talks stage and on into a red-pine forest, to a fallen log where an old warrior stands.
// World pixels; x grows to the right, y grows down. The physics floor is DEFAULT_PHYSICS.groundY.

import { wanderer } from "../../data/forest.ts";
import { jobs } from "../../data/jobs.ts";
import { signLabels, stopLabels } from "../../data/labels.ts";
import { projects } from "../../data/projects.ts";
import { talks } from "../../data/talks.ts";
import type { Pile } from "../art/crates.ts";
import { stageLedges } from "../art/stage.ts";
import type { BubbleAnchor } from "../engine/bubble.ts";
import type { Direction } from "../engine/movement.ts";
import { DEFAULT_PHYSICS, type Platform, type PlayerState } from "../engine/physics.ts";
import type { TreatSpot } from "../treats.ts";
import { numberParam } from "./params.ts";
import { buildPlatforms, layoutFromStops } from "./platforms.ts";

export const WORLD_W = 1680;
export const WORLD_H = 235;
export const GROUND_Y = DEFAULT_PHYSICS.groundY;
// Start in the middle: content lies both ways.
export const START_X = 300;
export const SIGNPOST_X = 345;
// The left end is a stone wall (WALL_END). On the right the street's grass gives way to the forest path at FOREST_START,
// and the walk ends at END_START with a fallen log and a thicket (art/boundaries.ts) that fill the world to its edge.
// The character stops before the art; stops keep their footprints clear of it.
export const WALL_END = 28;
export const FOREST_START = 1215;
export const END_START = 1560;
export const PLAY_MIN = 36;
export const PLAY_MAX = 1548;

// The signpost's boards (words in src/data/labels.ts).
export const SIGN_RIGHT = signLabels.right;
export const SIGN_LEFT = signLabels.left;

export type StopKind = "bubble" | "building" | "object" | "door" | "radio" | "switch";
export type StopContent = {
  type: "intro" | "job" | "project" | "talk" | "office" | "radio" | "wanderer" | "roke" | "sky";
  id: string;
};
export type Stop = {
  id: string;
  /** Where the character stands to use the stop. */
  centerX: number;
  /** Half the width the stop's art takes up (its footprint); footprints never overlap. */
  halfWidth: number;
  /** Optional tighter interaction range in world pixels (defaults to STOP_RANGE). */
  range?: number;
  kind: StopKind;
  content: StopContent;
  /** The short name shown on the stop's marker and, later, in the interaction prompt. */
  label: string;
  /**
   * Set for stops on a platform: the world y of its surface. Such a stop is only in range while the player stands
   * at that height, so it can be reached by jumping only. Left out for stops on the ground.
   */
  y?: number;
  /** Set with `y`: the platform the stop lies on. It counts only while the player stands on that very platform. */
  platformId?: string;
  /**
   * For a stop on the ground whose art can be stood on (the talks stage): the platform heights it can also be used
   * from, so its prompt stays when you jump up onto it.
   */
  alsoAt?: readonly number[];
  /** Where the prompt floats, in world x, when not over `centerX` (the office computer: over its monitor). */
  promptX?: number;
  /** Bubble stops only: whose head the bubble points at. The hero's when left out. */
  anchor?: BubbleAnchor;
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

const STAGE_X = 1160;
/** Where the street radio stands: left of the starting signpost, clear of the pine and intro bubble. */
export const RADIO_X = 258;

/** Where the old warrior stands: just past END_START, beside the fallen log. From PLAY_MAX he is within STOP_RANGE. */
export const WANDERER_X = 1576;

// Left to right. Ids of job, project and talk stops are the ids in src/data/.
const GROUND_STOPS: readonly Stop[] = [
  { id: "office", centerX: 70, halfWidth: 40, kind: "door", content: { type: "office", id: "office" }, label: stopLabels.office },
  {
    id: "radio",
    centerX: RADIO_X,
    halfWidth: 10,
    kind: "radio",
    content: { type: "radio", id: "radio" },
    label: stopLabels.radio,
  },
  {
    id: "intro",
    centerX: START_X,
    halfWidth: 30,
    kind: "bubble",
    content: { type: "intro", id: "intro" },
    label: stopLabels.intro,
  },
  // Footprints match the art in src/game/art/buildings.ts (half the building width, plus a little air).
  jobStop("yonelis", 450, 34),
  jobStop("atolye15", 600, 44),
  jobStop("reyz", 750, 40),
  projectStop("pinlet", 900, 28),
  projectStop("pergamon", 1020, 28),
  {
    id: talks[0].id,
    centerX: STAGE_X,
    halfWidth: 45, // the stage in src/game/art/stage.ts is 90 wide
    kind: "object",
    content: { type: "talk", id: talks[0].id },
    label: stopLabels.talks,
    // Still usable from the deck and from the podium.
    alsoAt: stageLedges(STAGE_X, GROUND_Y).map((ledge) => ledge.y),
  },
  // The old warrior beside the end log (art/wanderer.ts, speech bubble only): his footprint covers his sword and shield.
  {
    id: wanderer.id,
    centerX: WANDERER_X,
    halfWidth: 18,
    kind: "bubble",
    content: { type: "wanderer", id: wanderer.id },
    label: stopLabels.wanderer,
    anchor: "npc",
  },
];
export const STOP_RANGE = 40;

// The red pines stand in world space, behind the props, only in the gaps between stop footprints (and clear of the
// signpost and the end art). x is the trunk's foot, lean bends the crown sideways (by lean * 10 px at the top).
export type Pine = { x: number; height: number; lean: number };
export const PINES: readonly Pine[] = [
  { x: 150, height: 54, lean: -0.5 },
  { x: 215, height: 62, lean: -1 },
  // Tall enough for its crown to clear the mountains behind it, which stand up to about 79 rows from there.
  { x: 830, height: 76, lean: 0 },
  { x: 1080, height: 56, lean: 0 },
  // The forest: taller and closer together, with a calm canopy band behind them (art/forest.ts).
  { x: 1290, height: 82, lean: 0.5 },
  { x: 1238, height: 74, lean: 0.5 },
  { x: 1342, height: 84, lean: -0.5 },
  { x: 1372, height: 72, lean: 0.5 },
  { x: 1402, height: 92, lean: 0 },
  { x: 1432, height: 78, lean: -1 },
  { x: 1462, height: 88, lean: 0.5 },
  { x: 1490, height: 76, lean: 0 },
  { x: 1518, height: 90, lean: -0.5 },
];
/** How far the crown reaches either side of the trunk's top (pine() in art/scenery.ts; scenery.test.ts measures it). */
export const PINE_CROWN = { left: 19, right: 21 };
/** World x range a pine's crown covers. */
export function pineSpan(pine: Pine): { left: number; right: number } {
  const top = pine.x + pine.lean * 10;
  return { left: Math.min(pine.x, top - PINE_CROWN.left), right: Math.max(pine.x + 2, top + PINE_CROWN.right) };
}

// Stepping barrels and crates, as few and as low as the jumps allow, drawn between the buildings (clear of every stop's
// footprint). Their tops are platforms: pile-a leads to the Atölye15 roof, pile-b to the Reyz roof, pile-c to the Pinlet
// board and the Pergamon archive.
export const PILES: readonly Pile[] = [
  {
    id: "pile-a",
    left: 516,
    items: [
      { kind: "barrel", w: 14, h: 16 },
      { kind: "crate", w: 16, h: 32 },
    ],
  },
  {
    id: "pile-b",
    left: 668,
    items: [
      { kind: "barrel", w: 14, h: 24 },
      { kind: "crate", w: 16, h: 48 },
    ],
  },
  {
    id: "pile-c",
    left: 940,
    items: [
      { kind: "barrel", w: 12, h: 16 },
      { kind: "crate", w: 18, h: 32 },
    ],
  },
];

/** World x of the tall pine between Reyz and Pinlet whose crown leads up to the secret sky stage. */
export const SKY_PINE_X = 830;
/** Standable crown platform on top of the tall pine (reachable by jumping right from the Reyz roof). */
export const SKY_PINE_PLATFORM: Platform = {
  id: "sky-pine",
  x1: SKY_PINE_X - 16,
  x2: SKY_PINE_X + 18,
  y: GROUND_Y - 76,
};
/** Rising above this world y while jumping off the tall pine triggers the secret sky stage. */
export const SKY_ENTRY_Y = SKY_PINE_PLATFORM.y - 34;

/** True when the player does a full high jump off the tall pine between Reyz and Pinlet. */
export function isSkyEntryJump(player: { x: number; y: number; vy: number; grounded: boolean }): boolean {
  return (
    !player.grounded &&
    player.vy < 0 &&
    player.y <= SKY_ENTRY_Y &&
    player.x >= SKY_PINE_PLATFORM.x1 - 6 &&
    player.x <= SKY_PINE_PLATFORM.x2 + 6
  );
}

const stage = GROUND_STOPS.find((stop) => stop.content.type === "talk");
if (!stage) throw new Error("The street has no talks stage");
export const PLATFORMS: readonly Platform[] = [
  ...buildPlatforms(layoutFromStops(GROUND_STOPS, stage.centerX, PILES), GROUND_Y),
  SKY_PINE_PLATFORM,
];

function platformTreat(id: string, platformId: string, xAt: (platform: Platform) => number, drawYOffset = 0): TreatSpot {
  const platform = PLATFORMS.find((entry) => entry.id === platformId);
  if (!platform) throw new Error(`The street has no platform "${platformId}"`);
  return {
    id,
    x: xAt(platform),
    y: platform.y,
    ...(drawYOffset !== 0 ? { drawY: platform.y + drawYOffset } : {}),
    platformId: platform.id,
  };
}

export const TREATS: readonly TreatSpot[] = [
  // The gable peak sits 2 px above the standable ridge ledge (art/buildings.ts).
  platformTreat("yonelis-ridge", "yonelis-ridge", (p) => Math.round((p.x1 + p.x2) / 2), -2),
];

export const OFFICE_ROOF_ID = "office-roof";
export const HIDDEN_BOX_ID = "hidden-box";

/**
 * The invisible stepping block beside the office becomes visible once the hero jumps over (or lands on) it.
 */
export function shouldRevealHiddenBox(
  player: Pick<PlayerState, "x" | "y">,
  box: Pick<Platform, "x1" | "x2" | "y">,
  footHalfWidth: number = DEFAULT_PHYSICS.footHalfWidth,
): boolean {
  return player.x + footHalfWidth > box.x1 && player.x - footHalfWidth < box.x2 && player.y <= box.y;
}

/**
 * Walking to the left edge of the office roof stops at PLAY_MIN; jumping toward the left from the office roof
 * triggers the secret warp to Roke Knoll. Impossible to reach from a ground jump (ground jump peaks ~12 px below).
 */
export function shouldTriggerRoofWarp(
  player: Pick<PlayerState, "x" | "y" | "vx" | "grounded">,
  direction: Direction,
  roofY: number,
  minX: number = PLAY_MIN,
): boolean {
  return !player.grounded && player.y <= roofY + 8 && player.x <= minX + 2 && (direction === -1 || player.vx < 0);
}

// Left to right.
export const STOPS: readonly Stop[] = GROUND_STOPS;

// ?x=<number> starts the walk there instead of at the signpost (handy for screenshots). Anything that
// isn't a number is ignored; numbers are clamped to where the character can stand.
export function startXFromSearch(search: string): number {
  const value = numberParam(search, "x");
  return value === null ? START_X : Math.min(PLAY_MAX, Math.max(PLAY_MIN, Math.round(value)));
}

// ?y=<number> starts the player standing that many pixels above the ground, on the platform at that x closest to
// the height. Without a platform there (or with anything that isn't a positive number) they start on the ground, so
// they can never start inside the art.
export function startHeightFromSearch(search: string): number | null {
  const value = numberParam(search, "y");
  if (value === null) return null;
  // Round first: 0.3 is a crate-high start of 0, which is the ground.
  const rounded = Math.round(value);
  return rounded > 0 ? rounded : null;
}

export type StartSpot = { x: number; y: number; supportId: string };

export function standingStart(
  x: number,
  height: number | null,
  platforms: readonly Platform[] = PLATFORMS,
  groundY: number = GROUND_Y,
): StartSpot {
  const foot = DEFAULT_PHYSICS.footHalfWidth;
  const wanted = height ?? 0;
  const under = platforms
    .filter((p) => height !== null && x + foot > p.x1 && x - foot < p.x2)
    .sort((a, b) => Math.abs(groundY - a.y - wanted) - Math.abs(groundY - b.y - wanted))[0];
  return under ? { x, y: under.y, supportId: under.id } : { x, y: groundY, supportId: "ground" };
}
