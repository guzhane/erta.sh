// Interaction state: which stop the player can use, whether its prompt shows, and whether its panel is open.
// Pure logic (no DOM) so it can be tested. The intro bubble (kind "bubble") opens by itself and never comes here.

import { activeStop } from "./movement.ts";

export type InteractionState = {
  /** The interactable stop in range, if any. */
  near: string | null;
  /** The stop whose panel is open. */
  open: string | null;
};

export const idleInteraction: InteractionState = { near: null, open: null };

/** The nearest stop in range that needs a key press (everything except bubbles). */
export function nearestInteractable<T extends { centerX: number; kind: string }>(
  stops: readonly T[],
  playerX: number,
  range: number,
): T | undefined {
  return activeStop(
    stops.filter((stop) => stop.kind !== "bubble"),
    playerX,
    range,
  );
}

/** Feed in the stop currently in range (or null) every frame. */
export function enterRange(state: InteractionState, nearId: string | null): InteractionState {
  // While a panel is open the player is paused, so range can't change under it.
  if (state.open !== null) return state;
  return { near: nearId, open: null };
}

/** Whether the "E" prompt should show. */
export function promptVisible(state: InteractionState): boolean {
  return state.open === null && state.near !== null;
}

/** E or Enter. Does nothing unless a prompt is showing. */
export function openPanel(state: InteractionState): InteractionState {
  if (!promptVisible(state)) return state;
  return { ...state, open: state.near };
}

/** Esc or the close button. */
export function closePanel(state: InteractionState): InteractionState {
  if (state.open === null) return state;
  return { near: state.near, open: null };
}
