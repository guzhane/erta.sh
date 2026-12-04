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

const WASD_FOCUS_MAP: Readonly<Record<string, FocusKey>> = {
  w: "ArrowUp",
  W: "ArrowUp",
  a: "ArrowLeft",
  A: "ArrowLeft",
  s: "ArrowDown",
  S: "ArrowDown",
  d: "ArrowRight",
  D: "ArrowRight",
};

export function isFocusKey(key: string): key is FocusKey {
  return FOCUS_KEYS.includes(key);
}

/** Maps arrow keys, Home/End, and WASD to a desktop `FocusKey`, or `null` for any other key. */
export function focusKeyFor(key: string): FocusKey | null {
  if (isFocusKey(key)) return key;
  return WASD_FOCUS_MAP[key] ?? null;
}

/** One window open at a time; `opener` is the id of the control that gets focus back when it closes. */
export type WindowState = { open: string | null; opener: string | null; blogPost: string | null };

export const closedState: WindowState = { open: null, opener: null, blogPost: null };

export function openWindow(_state: WindowState, id: string, opener: string | null): WindowState {
  return { open: id, opener, blogPost: null };
}

export function closeWindow(_state: WindowState): WindowState {
  return closedState;
}

export function openBlogPost(state: WindowState, slug: string): WindowState {
  return { open: "blog-window", opener: state.opener, blogPost: slug };
}

export function closeBlogPost(state: WindowState): WindowState {
  return { ...state, blogPost: null };
}

/** Esc backs out of a blog post first, then closes the open window, then shuts down the desktop. */
export function escapeAction(state: WindowState): "close-post" | "close-window" | "shut-down" {
  if (state.open === "blog-window" && state.blogPost) return "close-post";
  return state.open ? "close-window" : "shut-down";
}

/** Short status-bar hint matching the current desktop state. */
export function statusHint(state: WindowState, coarsePointer: boolean): string {
  if (coarsePointer) return "";
  if (state.open === "blog-window" && state.blogPost) return "Esc: all posts";
  if (state.open) return "Esc: close window";
  return "Esc: shut down";
}

/** Returns the same-origin path for an allowlisted blog post slug, or null if unknown. */
export function blogPostUrl(slug: string, allowedSlugs: ReadonlySet<string>): string | null {
  return allowedSlugs.has(slug) ? `/blog/${slug}/` : null;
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
