// Maps the player's current scene, standing support and x position to a ground/platform material for footsteps and landings.
// Pure (no DOM or Web Audio), so unit tests run directly under node --test.

import { FOREST_START } from "../levels/outside.ts";
import { ROKE_SHORE_X } from "../levels/roke.ts";
import type { SceneId } from "../levels/scenes.ts";

import { isSkyScene } from "../levels/sky.ts";

export type Surface = "street" | "forest" | "wood" | "roof" | "office";

/** Resolves the surface underfoot for sound synthesis. */
export function surfaceFor(
  scene: SceneId,
  supportId: string | null,
  playerX: number,
  forestStart: number = FOREST_START,
): Surface {
  if (scene === "office") return "office";
  if (isSkyScene(scene)) return "forest";
  if (scene === "roke") return playerX <= ROKE_SHORE_X ? "wood" : "forest";
  if (supportId === null || supportId === "ground") return playerX >= forestStart ? "forest" : "street";
  if (
    supportId.startsWith("pile-") ||
    supportId.startsWith("stage-") ||
    supportId === "pinlet-board" ||
    supportId === "pergamon-archive"
  ) {
    return "wood";
  }
  return "roof";
}
