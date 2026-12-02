// Interaction state: which stop the player can use, whether its prompt shows, and whether its panel is open.
// Pure logic (no DOM) so it can be tested. The intro bubble (kind "bubble") opens by itself and never comes here.

import { type StopAction, stopAnnouncement } from "../../data/labels.ts";
import type { QuestNpcId } from "../../data/quests.ts";
import { activeStop } from "./movement.ts";

export type InteractionState = {
  /** The interactable stop in range, if any. */
  near: string | null;
  /** The stop whose panel is open. */
  open: string | null;
};

export type CatStop = {
  id: string;
  centerX: number;
  kind: "cat";
  label: string;
  y: number;
  platformId: string;
};

export type NpcStop = {
  id: QuestNpcId;
  centerX: number;
  kind: "npc";
  label: string;
  y?: number;
  platformId?: string;
};

export const idleInteraction: InteractionState = { near: null, open: null };

/**
 * Whether E or the action button may open anything right now. The keyboard is already kept out by routeKey and the
 * touch button hides on the next frame, but two taps can land inside one frame.
 */
export function canOpen(busy: { transition: boolean; zooming: boolean; desktopOpen: boolean }): boolean {
  return !busy.transition && !busy.zooming && !busy.desktopOpen;
}

/** Interactable stop for Miso while she is awake on the office floor, or undefined when sleeping or missing. */
export function catInteractable(
  meta: { id: string; heading: string },
  spot: { x: number; y: number; platformId: string } | undefined,
  awake: boolean,
): CatStop | undefined {
  if (!spot || !awake) return undefined;
  return {
    id: meta.id,
    centerX: spot.x,
    kind: "cat",
    label: meta.heading,
    y: spot.y,
    platformId: spot.platformId,
  };
}

const STOP_ACTION: Record<string, StopAction> = {
  door: "go through",
  office: "go through",
  cat: "talk",
  npc: "talk",
};

/** What a screen reader hears when the prompt for a stop appears. Empty when nothing is near. */
export function announcement(stop: { kind: string; label: string } | undefined, radioPlaying = false, darkMode = false): string {
  if (!stop) return "";
  if (stop.kind === "radio") return stopAnnouncement(stop.label, radioPlaying ? "turn off" : "turn on");
  if (stop.kind === "switch") return stopAnnouncement(stop.label, darkMode ? "turn on" : "turn off");
  return stopAnnouncement(stop.label, STOP_ACTION[stop.kind] ?? "open");
}

/**
 * The stop to keep announced. A stop in reach is announced; once announced it stays so while the player is in the air
 * (a jump drops it from reach, but nothing has changed for a listener) and until they walk out of its range.
 */
export function keepAnnounced<T extends { centerX: number; range?: number }>(
  previous: T | undefined,
  reachable: T | undefined,
  grounded: boolean,
  playerX: number,
  range: number,
): T | undefined {
  if (reachable) return reachable;
  return previous && !grounded && Math.abs(previous.centerX - playerX) < (previous.range ?? range) ? previous : undefined;
}

/**
 * The nearest stop in range that needs a key press (everything except bubbles). `playerY` is the height the player
 * stands at, or null in the air. A stop with a `y` is on a platform: it counts only while the player stands at exactly
 * that height, and, when it names its `platformId`, only on that platform (`supportId`, the platform underfoot), not on
 * a neighbour at the same height (the Atölye15 roof teeth). A stop without one is on the ground: when `groundY` is given it counts only while the player stands on
 * the ground (not on a roof, not in the air). Omit `groundY` to skip that check.
 */
export function nearestInteractable<
  T extends { centerX: number; range?: number; kind: string; y?: number; platformId?: string; alsoAt?: readonly number[] },
>(
  stops: readonly T[],
  playerX: number,
  range: number,
  playerY: number | null = null,
  groundY?: number,
  supportId: string | null = null,
): T | undefined {
  const usable = stops.filter((stop) => stop.kind !== "bubble");
  const here = usable.filter(
    (stop) =>
      stop.y !== undefined &&
      playerY !== null &&
      stop.y === playerY &&
      (stop.platformId === undefined || stop.platformId === supportId),
  );
  const onGround = groundY === undefined || playerY === groundY;
  // A ground stop also counts from the heights it lists in `alsoAt` (the talks stage's deck and podium).
  const reachable = usable.filter(
    (stop) => stop.y === undefined && (onGround || (playerY !== null && stop.alsoAt?.includes(playerY))),
  );
  return activeStop(here, playerX, range) ?? activeStop(reachable, playerX, range);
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
