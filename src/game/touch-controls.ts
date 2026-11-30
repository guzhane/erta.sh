// On-screen buttons for touch devices: left, right and jump (held with pointer events) and an action button that
// does what E does. Generic on purpose: any scene can reuse them by calling setupTouchControls and reading the intent.

import {
  idleTouch,
  type TouchButton,
  type TouchState,
  touchClear,
  touchDirection,
  touchDown,
  touchHeld,
  touchJumpHeld,
  touchUp,
} from "./engine/touch-input.ts";

export type TouchControls = {
  direction(): -1 | 0 | 1;
  jumpHeld(): boolean;
  /** True once per jump press. */
  consumeJump(): boolean;
  /** Releases every held button. */
  clear(): void;
  /** Shows or hides the action button (only shown while something is in range). */
  setAction(visible: boolean): void;
  /** Hides all buttons, for example while a panel is open. */
  setPaused(paused: boolean): void;
};

export function setupTouchControls(root: HTMLElement, onAction: () => void): TouchControls {
  let state: TouchState = idleTouch;
  let jumpPressed = false;
  let paused = false;
  let actionVisible = false;
  const coarse = window.matchMedia("(pointer: coarse)");
  const action = root.querySelector<HTMLButtonElement>("[data-touch-action]");

  function clear() {
    state = touchClear(state);
    jumpPressed = false;
    for (const button of root.querySelectorAll("[data-touch]")) button.classList.remove("is-down");
  }

  function sync() {
    root.classList.toggle("is-paused", paused);
    if (action) action.hidden = !actionVisible;
  }

  for (const element of root.querySelectorAll<HTMLButtonElement>("[data-touch]")) {
    const button = element.dataset.touch as TouchButton;

    const release = (event: PointerEvent) => {
      state = touchUp(state, event.pointerId);
      element.classList.toggle("is-down", touchHeld(state, button));
    };
    element.addEventListener("pointerdown", (event) => {
      // Stops the compatibility mouse events, so the tap never focuses the button (focus would pause the keyboard).
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      state = touchDown(state, event.pointerId, button);
      element.classList.add("is-down");
      if (button === "jump") jumpPressed = true;
    });
    element.addEventListener("pointerup", release);
    element.addEventListener("pointercancel", release);
    element.addEventListener("lostpointercapture", release);
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("contextmenu", (event) => event.preventDefault());
    // Assistive tech activates with a click and no pointer events: treat it as one tap of jump.
    if (button === "jump") {
      element.addEventListener("click", (event) => {
        if (event.detail === 0) jumpPressed = true;
      });
    }
  }

  action?.addEventListener("mousedown", (event) => event.preventDefault());
  action?.addEventListener("click", onAction);

  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clear();
  });
  coarse.addEventListener("change", clear);
  sync();

  return {
    direction: () => (paused ? 0 : touchDirection(state)),
    jumpHeld: () => !paused && touchJumpHeld(state),
    consumeJump() {
      const pressed = jumpPressed && !paused;
      jumpPressed = false;
      return pressed;
    },
    clear,
    setAction(visible) {
      if (visible === actionVisible) return;
      actionVisible = visible;
      sync();
    },
    setPaused(next) {
      if (next === paused) return;
      paused = next;
      if (paused) clear();
      sync();
    },
  };
}
