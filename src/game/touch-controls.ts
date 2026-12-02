// On-screen buttons for touch devices: left, right and jump (held with pointer events) and an action button that
// does what E does. Generic on purpose: any scene can reuse them by calling setupTouchControls and reading the intent.

import {
  idleIntent,
  intentClear,
  intentConsumeJump,
  intentDirection,
  intentDown,
  intentJumpHeld,
  intentPause,
  intentUp,
  isTapEcho,
  releasedInside,
  type TouchButton,
  type TouchIntent,
  touchHeld,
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
  /** Hides and silences all buttons, for example during a scene change. What is held stays held. */
  setPaused(paused: boolean): void;
};

export function setupTouchControls(root: HTMLElement, onAction: () => void): TouchControls {
  let intent: TouchIntent = idleIntent;
  let actionVisible = false;
  const coarse = window.matchMedia("(pointer: coarse)");
  const action = root.querySelector<HTMLButtonElement>("[data-touch-action]");

  function clear() {
    intent = intentClear(intent);
    for (const button of root.querySelectorAll("[data-touch]")) button.classList.remove("is-down");
  }

  function sync() {
    root.classList.toggle("is-paused", intent.paused);
    if (action) action.hidden = !actionVisible;
  }

  for (const element of root.querySelectorAll<HTMLButtonElement>("[data-touch]")) {
    const button = element.dataset.touch as TouchButton;

    const release = (event: PointerEvent) => {
      intent = intentUp(intent, event.pointerId);
      element.classList.toggle("is-down", touchHeld(intent.held, button));
    };
    element.addEventListener("pointerdown", (event) => {
      // Stops the compatibility mouse events, so the tap never focuses the button (focus would pause the keyboard).
      event.preventDefault();
      try {
        element.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic or edge-case pointer events can reject capture.
      }
      intent = intentDown(intent, event.pointerId, button);
      element.classList.add("is-down");
    });
    element.addEventListener("pointerup", release);
    element.addEventListener("pointercancel", release);
    element.addEventListener("lostpointercapture", release);
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("contextmenu", (event) => event.preventDefault());
    // Assistive tech activates with a click and no pointer events: treat it as one tap of jump.
    if (button === "jump") {
      element.addEventListener("click", (event) => {
        if (event.detail === 0) intent = { ...intent, jumpPressed: true };
      });
    }
  }

  action?.addEventListener("mousedown", (event) => event.preventDefault());
  // A tap acts on pointerup: with another finger holding a direction, the browser sends no click for it.
  let tappedAt = Number.NEGATIVE_INFINITY;
  action?.addEventListener("pointerup", (event) => {
    if (!releasedInside(event.clientX, event.clientY, action.getBoundingClientRect())) return;
    tappedAt = event.timeStamp;
    onAction();
  });
  // A click alone is the keyboard or assistive tech; one right after a tap is that tap again.
  action?.addEventListener("click", (event) => {
    if (!isTapEcho(event.timeStamp, tappedAt)) onAction();
  });

  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clear();
  });
  coarse.addEventListener("change", clear);
  sync();

  return {
    direction: () => intentDirection(intent),
    jumpHeld: () => intentJumpHeld(intent),
    consumeJump() {
      const used = intentConsumeJump(intent);
      intent = used.intent;
      return used.jump;
    },
    clear,
    setAction(visible) {
      if (visible === actionVisible) return;
      actionVisible = visible;
      sync();
    },
    setPaused(next) {
      if (next === intent.paused) return;
      // Held buttons stay held (engine/touch-input.ts): only their output is silenced while paused.
      intent = intentPause(intent, next);
      sync();
    },
  };
}
