// The fixed timestep: the simulation always advances in steps of the same length, however often the screen redraws,
// so a jump is the same height at 30, 60, 120 and 240 Hz. Each frame hands in the real time that passed and gets
// back how many steps to run; time that does not fill a step is carried over to the next frame.

/** Seconds per simulation step. 120 a second divides evenly into 30, 60 and 120 Hz screens. */
export const FIXED_STEP = 1 / 120;

/** The longest frame that is simulated. Longer gaps (a hidden tab, a stall) move the game on by this much only. */
export const MAX_FRAME = 0.05;

/**
 * The remainder to start with: half a step. A 60 Hz frame then always holds two whole steps and a 120 Hz frame one,
 * even when frame times wobble by a few milliseconds. Starting at zero, the same wobble would run one step in one
 * frame and three in the next.
 */
export const START_REMAINDER = FIXED_STEP / 2;

/** How many steps the frame runs, and the time left over for the next one. */
export function fixedSteps(remainder: number, deltaSeconds: number): { steps: number; remainder: number } {
  if (!(deltaSeconds > 0)) return { steps: 0, remainder };
  // After a long gap the old phase means nothing, so start over.
  if (deltaSeconds > MAX_FRAME) return { steps: Math.floor(MAX_FRAME / FIXED_STEP + 1e-9), remainder: START_REMAINDER };
  const time = remainder + deltaSeconds;
  const steps = Math.floor(time / FIXED_STEP);
  return { steps, remainder: Math.max(0, time - steps * FIXED_STEP) };
}

/**
 * The frame time the timed animations (the door's iris, the computer zoom) may advance by: at most MAX_FRAME. A slow
 * frame, such as the one that builds a scene behind the closed iris, then moves them one step on instead of to the end.
 */
export function clampFrame(deltaSeconds: number): number {
  return Math.min(MAX_FRAME, Math.max(0, deltaSeconds));
}
