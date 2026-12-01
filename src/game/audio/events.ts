// Pure audio timing and intensity helpers derived from movement and landing physics.

import { DEFAULT_PHYSICS } from "../engine/physics.ts";

/** Art pixels walked between alternating footsteps (~6 gentle steps/s at max speed 90). */
export const STEP_DISTANCE = 15;

/** Returns a left/right footstep event when crossing a STEP_DISTANCE boundary while walking on a surface. */
export function footstepEvent(prevWalked: number, nextWalked: number, grounded: boolean, vx: number): { foot: 0 | 1 } | null {
  if (!grounded || Math.abs(vx) <= 2) return null;
  const prevStep = Math.floor(prevWalked / STEP_DISTANCE);
  const nextStep = Math.floor(nextWalked / STEP_DISTANCE);
  if (nextStep <= prevStep) return null;
  return { foot: (nextStep % 2) as 0 | 1 };
}

/** Maps downward landing speed (px/s) into a clamped [0.25, 1] gain scale. */
export function landingIntensity(fallSpeed: number): number {
  const ratio = Math.max(0, fallSpeed) / DEFAULT_PHYSICS.maxFallSpeed;
  return Math.min(1, Math.max(0.25, 0.25 + 0.75 * ratio));
}
