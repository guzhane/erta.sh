// What a frame of the game loop has to do. With a panel or the desktop open the game is paused: once the hero has
// come to rest there is nothing to simulate and nothing new to draw, so the loop only keeps time.

export type FrameState = {
  panelOpen: boolean;
  desktopOpen: boolean;
  /** The zoom into or out of the computer is running. */
  zooming: boolean;
  /** A door's iris is running. */
  changingScene: boolean;
  /** The hero stands still on the ground or a platform. */
  atRest: boolean;
  /** The picture is out of date though nothing moved: the screen was resized, or a panel or the desktop just opened. */
  stale: boolean;
};

/**
 * "play": step the physics and draw. "redraw": no physics, draw this one frame. "idle": neither.
 * The zoom and the iris always play, and so does a hero still sliding or falling when the panel opened.
 */
export type FrameWork = "play" | "redraw" | "idle";

export function frameWork(state: FrameState): FrameWork {
  const covered = state.panelOpen || state.desktopOpen;
  if (!covered || state.zooming || state.changingScene || !state.atRest) return "play";
  return state.stale ? "redraw" : "idle";
}
