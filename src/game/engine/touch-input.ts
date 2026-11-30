// Touch input state: which on-screen buttons are held by which pointers. Pure logic (no DOM) so it can be tested.
// Several pointers can be down at once (hold right with one thumb, tap jump with the other).

import type { Direction } from "./movement.ts";

export type TouchButton = "left" | "right" | "jump";

export type TouchState = ReadonlyMap<number, TouchButton>;

export const idleTouch: TouchState = new Map();

/** A pointer went down on a button. A pointer that is already down keeps the button it started on. */
export function touchDown(state: TouchState, pointerId: number, button: TouchButton): TouchState {
  if (state.has(pointerId)) return state;
  return new Map(state).set(pointerId, button);
}

/** pointerup, pointercancel or lostpointercapture. Unknown pointers change nothing. */
export function touchUp(state: TouchState, pointerId: number): TouchState {
  if (!state.has(pointerId)) return state;
  const next = new Map(state);
  next.delete(pointerId);
  return next;
}

/** Blur, visibilitychange, a panel opening, or the device no longer being touch. */
export function touchClear(state: TouchState): TouchState {
  return state.size === 0 ? state : idleTouch;
}

/** Whether any pointer is holding this button. */
export function touchHeld(state: TouchState, button: TouchButton): boolean {
  return [...state.values()].includes(button);
}

/** Left and right held together cancel out, like the keyboard. */
export function touchDirection(state: TouchState): Direction {
  return (Number(touchHeld(state, "right")) - Number(touchHeld(state, "left"))) as Direction;
}

export function touchJumpHeld(state: TouchState): boolean {
  return touchHeld(state, "jump");
}
