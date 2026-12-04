// Keyboard routing as a pure decision: what a key press or release means right now. main.ts turns the answer into
// effects (preventDefault, opening a panel, changing scene); nothing here touches the DOM.

import type { SceneId } from "../levels/scenes.ts";
import { isSkyScene } from "../levels/sky.ts";
import { isDropKey, isGameKey, isJumpKey } from "./movement.ts";

export type KeyInput = {
  type: "down" | "up";
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  /** Something earlier (the desktop, a widget) already handled this event. */
  defaultPrevented: boolean;
  /** The target is a link, button, field or other control that wants its own keys. */
  interactiveTarget: boolean;
  /** The target is a text input or editable element where typing keys like M must pass through. */
  textInput?: boolean;
  /** The game already counts this key as held (only matters for releases and repeats). */
  held: boolean;
};

export type KeyState = {
  desktopOpen: boolean;
  /** The zoom into or out of the computer is running. */
  zooming: boolean;
  panelOpen: boolean;
  scene: SceneId;
  /** A scene change is running. */
  transition: boolean;
};

export type KeyAction =
  | { kind: "none" }
  /** A panel is open: it handles Esc and Tab itself. */
  | { kind: "panel" }
  | { kind: "leave-office" }
  | { kind: "interact" }
  | { kind: "mute" }
  /** Every held game key is let go (see the Meta note in routeKey). */
  | { kind: "release-all" }
  /** A game key goes down or up (the page's default is prevented). `jump` and `drop` are fresh presses. */
  | { kind: "move"; jump: boolean; drop: boolean };

const NONE: KeyAction = { kind: "none" };

export function routeKey(input: KeyInput, state: KeyState): KeyAction {
  if (
    input.type === "down" &&
    input.key.toLowerCase() === "m" &&
    !input.repeat &&
    !input.ctrlKey &&
    !input.metaKey &&
    !input.altKey &&
    !input.defaultPrevented &&
    !input.textInput
  ) {
    return { kind: "mute" };
  }

  // The desktop handles its own keys, and the zoom ignores input.
  if (state.desktopOpen || state.zooming) return NONE;

  // macOS sends no keyup for a key released while Cmd is down, so a key held when Cmd joins in could stay held until
  // blur. Cmd going down or up lets go of everything; a key that is really still down returns with its next repeat.
  if (input.key === "Meta") return { kind: "release-all" };

  if (input.type === "up") {
    // Only a key the game saw go down is released (so Space on a button keeps its default), and never behind a panel.
    if (state.panelOpen || !isGameKey(input.key) || input.interactiveTarget || !input.held) return NONE;
    return { kind: "move", jump: false, drop: false };
  }

  if (input.defaultPrevented) return NONE;
  if (state.panelOpen) return { kind: "panel" };
  // Browser and system shortcuts (Ctrl+D, Cmd+E, Alt+Left) are not the game's.
  if (input.ctrlKey || input.metaKey || input.altKey) return NONE;

  if (input.key === "Escape") {
    return (state.scene === "office" || state.scene === "roke" || isSkyScene(state.scene)) && !input.repeat && !state.transition
      ? { kind: "leave-office" }
      : NONE;
  }

  const interact = input.key === "Enter" || input.key.toLowerCase() === "e";
  if (interact && !input.interactiveTarget) return !input.repeat && !state.transition ? { kind: "interact" } : NONE;

  if (!isGameKey(input.key) || input.interactiveTarget) return NONE;
  // During a scene change the player stands still: the key still counts as held, but a jump or drop is not queued.
  const fresh = !input.repeat && !input.held && !state.transition;
  return { kind: "move", jump: fresh && isJumpKey(input.key), drop: fresh && isDropKey(input.key) };
}
