// Scenes: the street outside and the office inside are two level definitions behind one small state machine.
// Pure data and logic (no DOM), so it can be tested; drawing lives in src/game/scenes/.

import { MISO_ALLOWLIST } from "../../lib/miso-allowlist.ts";
import type { Platform } from "../engine/physics.ts";
import type { TreatSpot } from "../treats.ts";
import {
  OFFICE_FLOOR_H,
  OFFICE_GROUND_Y,
  OFFICE_H,
  OFFICE_PLATFORMS,
  OFFICE_PLAY_MAX,
  OFFICE_PLAY_MIN,
  OFFICE_ROOM_H,
  OFFICE_START_X,
  OFFICE_STOPS,
  OFFICE_TREATS,
  OFFICE_W,
} from "./office.ts";
import {
  GROUND_Y,
  PLATFORMS,
  PLAY_MAX,
  PLAY_MIN,
  SKY_PINE_X,
  START_X,
  STOPS,
  type Stop,
  startXFromSearch,
  TREATS,
  WORLD_H,
  WORLD_W,
} from "./outside.ts";
import { numberParam } from "./params.ts";
import {
  ROKE_GROUND_Y,
  ROKE_H,
  ROKE_PLATFORMS,
  ROKE_PLAY_MAX,
  ROKE_PLAY_MIN,
  ROKE_START_X,
  ROKE_STOPS,
  ROKE_TREATS,
  ROKE_W,
} from "./roke.ts";
import {
  isSkyScene,
  SKY_GROUND_Y,
  SKY_H,
  SKY_STAGES,
  type SkySceneId,
  skyStageDoors,
  skyStagePlatforms,
  skyStageStops,
} from "./sky.ts";

export type SceneId = "outside" | "office" | SkySceneId | "roke";

export type Level = {
  id: SceneId;
  worldW: number;
  worldH: number;
  /** A room's height, floor to ceiling top; set for scenes the layout centres on the screen (the office). */
  roomH?: number;
  /** With roomH: the rows of floor and wall the room has under its floor line. */
  roomFloor?: number;
  groundY: number;
  startX: number;
  /** Optional starting y & platform id when spawning on a floating platform instead of `groundY` (the sky stage). */
  startY?: number;
  startSupportId?: string;
  playMin: number;
  playMax: number;
  platforms: readonly Platform[];
  stops: readonly Stop[];
  treats: readonly TreatSpot[];
  /** Door stops: the scene each one leads to. */
  doors: Readonly<Record<string, SceneId>>;
  /** Where the player stands after arriving from another scene. */
  arrivals: Readonly<Partial<Record<SceneId, number>>>;
};

const officeDoor = STOPS.find((stop) => stop.content.type === "office");
if (!officeDoor) throw new Error("The outside level has no office door");

export const LEVELS: Readonly<Record<SceneId, Level>> = {
  outside: {
    id: "outside",
    worldW: WORLD_W,
    worldH: WORLD_H,
    groundY: GROUND_Y,
    startX: START_X,
    playMin: PLAY_MIN,
    playMax: PLAY_MAX,
    platforms: PLATFORMS,
    stops: STOPS,
    treats: TREATS,
    doors: { [officeDoor.id]: "office" },
    // Coming out of the office puts you at its door; falling from any sky level lands you under the tall pine;
    // sailing back on Lookfar returns you to the beginning.
    arrivals: { office: officeDoor.centerX, sky: SKY_PINE_X, sky2: SKY_PINE_X, sky3: SKY_PINE_X, roke: START_X },
  },
  office: {
    id: "office",
    worldW: OFFICE_W,
    worldH: OFFICE_H,
    roomH: OFFICE_ROOM_H,
    roomFloor: OFFICE_FLOOR_H,
    groundY: OFFICE_GROUND_Y,
    startX: OFFICE_START_X,
    playMin: OFFICE_PLAY_MIN,
    playMax: OFFICE_PLAY_MAX,
    platforms: OFFICE_PLATFORMS,
    stops: OFFICE_STOPS,
    treats: OFFICE_TREATS,
    doors: { exit: "outside" },
    arrivals: { outside: OFFICE_START_X },
  },
  sky: {
    id: "sky",
    worldW: SKY_STAGES.sky.width,
    worldH: SKY_H,
    groundY: SKY_GROUND_Y,
    startX: SKY_STAGES.sky.startX,
    startY: SKY_STAGES.sky.startY,
    startSupportId: SKY_STAGES.sky.startPlatformId,
    playMin: SKY_STAGES.sky.playMin,
    playMax: SKY_STAGES.sky.playMax,
    platforms: skyStagePlatforms("sky"),
    stops: skyStageStops("sky"),
    treats: SKY_STAGES.sky.treats,
    doors: skyStageDoors("sky"),
    arrivals: { outside: SKY_STAGES.sky.startX },
  },
  sky2: {
    id: "sky2",
    worldW: SKY_STAGES.sky2.width,
    worldH: SKY_H,
    groundY: SKY_GROUND_Y,
    startX: SKY_STAGES.sky2.startX,
    startY: SKY_STAGES.sky2.startY,
    startSupportId: SKY_STAGES.sky2.startPlatformId,
    playMin: SKY_STAGES.sky2.playMin,
    playMax: SKY_STAGES.sky2.playMax,
    platforms: skyStagePlatforms("sky2"),
    stops: skyStageStops("sky2"),
    treats: SKY_STAGES.sky2.treats,
    doors: skyStageDoors("sky2"),
    arrivals: { sky: SKY_STAGES.sky2.startX },
  },
  sky3: {
    id: "sky3",
    worldW: SKY_STAGES.sky3.width,
    worldH: SKY_H,
    groundY: SKY_GROUND_Y,
    startX: SKY_STAGES.sky3.startX,
    startY: SKY_STAGES.sky3.startY,
    startSupportId: SKY_STAGES.sky3.startPlatformId,
    playMin: SKY_STAGES.sky3.playMin,
    playMax: SKY_STAGES.sky3.playMax,
    platforms: skyStagePlatforms("sky3"),
    stops: skyStageStops("sky3"),
    treats: SKY_STAGES.sky3.treats,
    doors: skyStageDoors("sky3"),
    arrivals: { sky2: SKY_STAGES.sky3.startX },
  },
  roke: {
    id: "roke",
    worldW: ROKE_W,
    worldH: ROKE_H,
    groundY: ROKE_GROUND_Y,
    startX: ROKE_START_X,
    playMin: ROKE_PLAY_MIN,
    playMax: ROKE_PLAY_MAX,
    platforms: ROKE_PLATFORMS,
    stops: ROKE_STOPS,
    treats: ROKE_TREATS,
    doors: { lookfar: "outside" },
    arrivals: { outside: ROKE_START_X },
  },
};

export function arrivalX(from: SceneId, to: SceneId): number {
  return LEVELS[to].arrivals[from] ?? LEVELS[to].startX;
}

/** Resolves an allowlisted showcase stop ID (`STOP_TARGETS`) to its scene and standing x coordinate, or `null`. */
export function resolveStopTarget(stopId: string): { scene: SceneId; x: number } | null {
  if (!MISO_ALLOWLIST.stops.has(stopId)) return null;
  for (const scene of ["outside", "office"] as const) {
    const stop = LEVELS[scene].stops.find((entry) => entry.id === stopId);
    if (stop) return { scene, x: stop.centerX };
  }
  return null;
}

/** Platform treats cannot be grabbed while standing on the ground (e.g. walking past the talks stage podium). */
export function eligibleTreats(spots: readonly TreatSpot[], supportId: string | null): readonly TreatSpot[] {
  return supportId === "ground" ? spots.filter((spot) => spot.platformId === undefined) : spots;
}

/** ?at=office, ?at=sky, ?at=sky2, ?at=sky3, or ?at=roke starts in that scene (anything else starts outside); ?x= still picks the position there. */
export function startFromSearch(search: string): { scene: SceneId; x: number } {
  const params = new URLSearchParams(search);
  const at = params.get("at");
  if (at === "office") {
    const value = numberParam(search, "x");
    if (value === null) return { scene: "office", x: OFFICE_START_X };
    return { scene: "office", x: Math.min(OFFICE_PLAY_MAX, Math.max(OFFICE_PLAY_MIN, Math.round(value))) };
  }
  if (at && isSkyScene(at)) {
    const stage = SKY_STAGES[at];
    const value = numberParam(search, "x");
    if (value === null) return { scene: at, x: stage.startX };
    return { scene: at, x: Math.min(stage.playMax, Math.max(stage.playMin, Math.round(value))) };
  }
  if (at === "roke") {
    const value = numberParam(search, "x");
    if (value === null) return { scene: "roke", x: ROKE_START_X };
    return { scene: "roke", x: Math.min(ROKE_PLAY_MAX, Math.max(ROKE_PLAY_MIN, Math.round(value))) };
  }
  return { scene: "outside", x: startXFromSearch(search) };
}

// --- Switching scenes ------------------------------------------------------------------------

/** The whole transition: an ink iris that closes, swaps scenes while fully closed, then opens. */
export const TRANSITION_MS = 360;
/** The iris moves in this many whole-pixel steps per half. */
export const IRIS_STEPS = 6;

export type SceneState = {
  scene: SceneId;
  transition: { to: SceneId; elapsed: number } | null;
};

export const sceneAt = (scene: SceneId): SceneState => ({ scene, transition: null });

/** Starts going to `to`. With reduced motion the scene swaps at once. Ignored mid-transition or to the same scene. */
export function beginTransition(state: SceneState, to: SceneId, reducedMotion: boolean): SceneState {
  if (state.transition || to === state.scene) return state;
  if (reducedMotion) return sceneAt(to);
  return { ...state, transition: { to, elapsed: 0 } };
}

/** Advances the transition; the scene changes once the iris is fully closed (half way). */
export function stepTransition(state: SceneState, deltaMs: number): SceneState {
  const transition = state.transition;
  if (!transition) return state;
  const elapsed = transition.elapsed + Math.max(0, deltaMs);
  if (elapsed >= TRANSITION_MS) return sceneAt(transition.to);
  const scene = elapsed >= TRANSITION_MS / 2 ? transition.to : state.scene;
  return { scene, transition: { to: transition.to, elapsed } };
}

/** How open the iris is, 0 (all ink) to 1 (all scene), in steps. 1 when no transition is running. */
export function irisOpenness(state: SceneState): number {
  if (!state.transition) return 1;
  const p = Math.min(1, state.transition.elapsed / TRANSITION_MS);
  const half = p < 0.5 ? 1 - p * 2 : (p - 0.5) * 2;
  return Math.round(half * IRIS_STEPS) / IRIS_STEPS;
}
