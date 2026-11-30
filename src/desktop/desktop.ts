// Behaviour of the retro desktop that doesn't need a browser: moving focus between icons, which window is open,
// what Esc does, the clock text and copying the email. Desktop.astro wires these to the DOM.

export type FocusKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

/** Where focus goes from `index` in a grid of `count` icons laid out `cols` per row. Stays put at the edges. */
export function moveFocus(index: number, count: number, cols: number, key: FocusKey): number {
  if (count <= 0) return 0;
  const last = count - 1;
  const width = Math.max(1, cols);
  let next = index;
  switch (key) {
    case "ArrowLeft":
      next = index - 1;
      break;
    case "ArrowRight":
      next = index + 1;
      break;
    case "ArrowUp":
      next = index - width;
      break;
    case "ArrowDown":
      next = index + width;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = last;
      break;
  }
  return next < 0 || next > last ? index : next;
}

const FOCUS_KEYS: readonly string[] = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];

export function isFocusKey(key: string): key is FocusKey {
  return FOCUS_KEYS.includes(key);
}

/** One window open at a time; `opener` is the id of the icon that gets focus back when it closes. */
export type WindowState = { open: string | null; opener: string | null };

export const closedState: WindowState = { open: null, opener: null };

export function openWindow(_state: WindowState, id: string, opener: string | null): WindowState {
  return { open: id, opener };
}

export function closeWindow(_state: WindowState): WindowState {
  return closedState;
}

/** Esc closes the open window first. With none open, it is the "shut down" action. */
export function escapeAction(state: WindowState): "close-window" | "shut-down" {
  return state.open ? "close-window" : "shut-down";
}

/** The menu bar clock: the visitor's local time as HH:MM (24 h). */
export function formatClock(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export type CopyResult = "copied" | "failed";

/** Copies with the clipboard API; if it is missing or refuses, tries `fallback` (select and execCommand). */
export async function copyText(
  text: string,
  clipboard: { writeText(text: string): Promise<void> } | undefined,
  fallback: () => boolean,
): Promise<CopyResult> {
  if (clipboard) {
    try {
      await clipboard.writeText(text);
      return "copied";
    } catch {
      // Fall through to the fallback.
    }
  }
  try {
    return fallback() ? "copied" : "failed";
  } catch {
    return "failed";
  }
}
