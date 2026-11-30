// The opening scene: a plain by the bay, where the walk starts.
// World pixels; x grows to the right, y grows down. The physics floor is DEFAULT_PHYSICS.groundY.

import { DEFAULT_PHYSICS, type Platform } from "../engine/physics.ts";

export const WORLD_W = 560;
export const WORLD_H = 235;
export const GROUND_Y = DEFAULT_PHYSICS.groundY;
// Start in the middle: content lies both ways.
export const START_X = 260;
export const SIGNPOST_X = 330;

export const PLATFORMS: readonly Platform[] = [];

// Draft labels for the signpost, to agree with Oguzhan.
export const SIGN_RIGHT = "WORK";
export const SIGN_LEFT = "BLOG";

// Places where a speech bubble opens. centerX is where the character has to stand.
export const STOPS = [{ id: "intro", centerX: START_X }];
export const STOP_RANGE = 40;
