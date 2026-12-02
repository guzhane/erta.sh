// What a scene's art looks like to the game loop: it is told the screen size when it changes, and draws everything
// except the character, the prompt and the transition each frame.

import type { SkyRuntime } from "../levels/sky.ts";

export type View = {
  /** Screen size in art pixels. */
  W: number;
  H: number;
  /** Screen y of world y = 0. */
  artY: number;
  /** Screen x of world x = 0. */
  offsetX: number;
  /** Seconds since the page loaded. */
  time: number;
  reducedMotion: boolean;
  /** Where the character is, for art that reacts to them. */
  player: { x: number; supportId: string | null };
  /** Treat ids already found today (skipped when drawing). */
  foundTreats: ReadonlySet<string>;
  /** Office desk coffee mug visibility and steam state. */
  officeMug?: { visible: boolean; warm: boolean };
  /** Whether the street radio is currently playing. */
  radioPlaying: boolean;
  /** Whether the dark (inverted) theme is active (used by the office light switch). */
  darkMode?: boolean;
  /** Dynamic runtime state for the secret sky stage (moving/wispy clouds and storm-puff hazards). */
  sky?: SkyRuntime | null;
  /** Whether the hidden stepping block beside the office has been revealed. */
  hiddenBoxRevealed?: boolean;
};

export type SceneArt = {
  /**
   * Called before the scene is drawn at a new screen size, and every time the scene is entered. `groundBand` is the
   * number of rows below the ground line on screen. Rebuild only what these arguments change.
   */
  resize(W: number, H: number, groundBand: number): void;
  draw(ctx: CanvasRenderingContext2D, view: View): void;
};
