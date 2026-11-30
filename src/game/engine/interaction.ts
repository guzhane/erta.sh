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

/** What a screen reader hears when the prompt for a stop appears: its name and what E does. Empty when nothing is near. */
export function announcement(stop: { kind: string; label: string } | undefined): string {
  if (!stop) return "";
  return `${stop.label}. Press E to ${stop.kind === "door" ? "go through" : "open"}.`;
}

/**
 * The nearest stop in range that needs a key press (everything except bubbles). `playerY` is the height the player
 * stands at, or null in the air. A stop with a `y` is on a platform: it counts only while the player stands at exactly
 * that height. A stop without one is on the ground: when `groundY` is given it counts only while the player stands on
 * the ground (not on a roof, not in the air). Omit `groundY` to skip that check.
 */
export function nearestInteractable<T extends { centerX: number; kind: string; y?: number }>(
  stops: readonly T[],
  playerX: number,
  range: number,
  playerY: number | null = null,
  groundY?: number,
): T | undefined {
  const usable = stops.filter((stop) => stop.kind !== "bubble");
  const here = usable.filter((stop) => stop.y !== undefined && playerY !== null && stop.y === playerY);
  const onGround = groundY === undefined || playerY === groundY;
  return (
    activeStop(here, playerX, range) ??
    (onGround
      ? activeStop(
          usable.filter((stop) => stop.y === undefined),
          playerX,
          range,
        )
      : undefined)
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
