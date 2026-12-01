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

/** Blur, visibilitychange, a panel or the desktop opening, or the device no longer being touch. */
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

/** What the buttons ask of the game: the held pointers, a jump tap not yet used, and whether the game is paused. */
export type TouchIntent = { held: TouchState; jumpPressed: boolean; paused: boolean };

export const idleIntent: TouchIntent = { held: idleTouch, jumpPressed: false, paused: false };

export function intentDown(intent: TouchIntent, pointerId: number, button: TouchButton): TouchIntent {
  return { ...intent, held: touchDown(intent.held, pointerId, button), jumpPressed: intent.jumpPressed || button === "jump" };
}

export function intentUp(intent: TouchIntent, pointerId: number): TouchIntent {
  return { ...intent, held: touchUp(intent.held, pointerId) };
}

/** Releases everything (blur, a hidden tab, a panel opening). */
export function intentClear(intent: TouchIntent): TouchIntent {
  return { ...intent, held: touchClear(intent.held), jumpPressed: false };
}

/**
 * A pause (panel, scene change, zoom, desktop) silences the buttons but keeps what is held, like the keyboard keeps
 * held keys: a finger that stays down through a door's iris walks on after it.
 */
export function intentPause(intent: TouchIntent, paused: boolean): TouchIntent {
  return paused === intent.paused ? intent : { ...intent, paused };
}

export function intentDirection(intent: TouchIntent): Direction {
  return intent.paused ? 0 : touchDirection(intent.held);
}

export function intentJumpHeld(intent: TouchIntent): boolean {
  return !intent.paused && touchJumpHeld(intent.held);
}

/** Uses up the jump tap: true once per press, and a tap made while paused is dropped. */
export function intentConsumeJump(intent: TouchIntent): { jump: boolean; intent: TouchIntent } {
  const jump = intent.jumpPressed && !intent.paused;
  return { jump, intent: intent.jumpPressed ? { ...intent, jumpPressed: false } : intent };
}

// The action button. A second finger tapping it while another holds a direction gets pointer events but no `click`
// (browsers only make a click out of a one-finger tap), so the button acts on pointerup and treats the click as an echo.

export type TouchRect = { left: number; top: number; right: number; bottom: number };

/** Whether a pointer lifted over the button: sliding off it before lifting cancels the tap. */
export function releasedInside(x: number, y: number, rect: TouchRect): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

/** How long after a handled tap a click still counts as the same tap. */
export const TAP_ECHO_MS = 500;

/** A click right after a tap that was already handled on pointerup. A click alone (keyboard, assistive tech) is not one. */
export function isTapEcho(clickTime: number, handledTapTime: number): boolean {
  return clickTime - handledTapTime < TAP_ECHO_MS;
}
