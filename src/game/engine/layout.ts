// How a scene fits the screen: the whole-number scale, the canvas size in art pixels and where the world sits in it.
// Pure, so the guarantees (minimum view, ground line, the office fitting) are tested.

// Art pixels the screen should show at least, so the scene reads on phones and desktops alike. Picked by screenshots
// as the largest scale that still shows the hero standing on the Reyz roof with Miso's speech bubble above him on a
// desktop (one step more cuts it off at 1920x1080); the tallest building, the stage, the warrior and the pig all fit.
export const MIN_VIEW_W = 140;
export const MIN_VIEW_H = 140;
// Where the ground line sits on a screen taller than the world, as a fraction of screen height.
export const GROUND_SCREEN_RATIO = 0.76;
// The same on portrait phones, where the sky above the world is otherwise a huge empty band.
export const GROUND_SCREEN_RATIO_TALL = 0.66;

// The ratio goes from one to the other between these height / width shapes, so it has no step either.
const TALL_FROM = 1.4;
const TALL_TO = 1.6;

/** Where the ground line sits on a W by H screen, as a fraction of its height: lower on wide screens, lifted on tall ones. */
export function groundRatio(W: number, H: number): number {
  const tall = Math.min(1, Math.max(0, (H / W - TALL_FROM) / (TALL_TO - TALL_FROM)));
  return GROUND_SCREEN_RATIO + (GROUND_SCREEN_RATIO_TALL - GROUND_SCREEN_RATIO) * tall;
}

/** What the layout needs to know about a scene (a `Level` fits). */
export type LayoutScene = {
  id: string;
  worldW: number;
  worldH: number;
  groundY: number;
  /** For a room (the office): its height from the floor line to the top of its ceiling. The room is centred on the screen. */
  roomH?: number;
  /** With roomH: the rows of floor and wall under the floor line, which are part of the centred box. */
  roomFloor?: number;
};

// A centred room keeps at least this many rows of floor under its floor line, on a screen too short for all of it.
const MIN_ROOM_FLOOR = 8;

export type Layout = {
  /** Device pixels per art pixel, a whole number. */
  scale: number;
  /** Canvas size in art pixels. */
  W: number;
  H: number;
  /** Screen y of world y = 0. */
  artY: number;
};

// The touch buttons' band below the ground line must be at least this tall (CSS pixels) to hold them clear of the
// street: the smallest button (44) plus 12 above and below, the minimum height of `.touch` in pages/index.astro.
export const TOUCH_BAND_MIN = 68;

/**
 * `deviceW` and `deviceH` are the window's size in device pixels. The street is scaled so at least MIN_VIEW_W art
 * pixels show; the office is scaled down further on narrow screens so the whole room (door to plant) fits.
 * `minBand` (device pixels) is the least ground band under a street's ground line: with touch buttons on a short
 * landscape screen the ground is lifted (cutting the top of the sky) so they sit in it. A room ignores it, since the
 * buttons sit beside its centred box.
 */
export function layoutFor(scene: LayoutScene, deviceW: number, deviceH: number, minBand = 0): Layout {
  let scale = Math.max(1, Math.floor(Math.min(deviceW / MIN_VIEW_W, deviceH / MIN_VIEW_H)));
  if (scene.id === "office") scale = Math.max(1, Math.min(scale, Math.floor(deviceW / scene.worldW)));
  const W = Math.ceil(deviceW / scale);
  const H = Math.ceil(deviceH / scale);
  const ratio = groundRatio(W, H);
  // The ground line sits at `ratio` of the height, but that may cut off only as many rows of the world's top as the
  // screen is taller or shorter than the world. So a screen shorter than the world keeps the world's bottom at its own
  // bottom, and as the height grows past the world's the ground rises to the ratio line a row at a time: it never jumps.
  const fitted = Math.max(Math.round(H * ratio) - scene.groundY, Math.min(H - scene.worldH, scene.worldH - H));
  const artY = Math.min(fitted, H - Math.ceil(minBand / scale) - scene.groundY);
  if (scene.roomH !== undefined) {
    // A room sits in the middle of the screen instead: as much backdrop above its ceiling as below its bottom wall.
    const ground = Math.min(Math.round((H + scene.roomH - (scene.roomFloor ?? 0)) / 2), H - MIN_ROOM_FLOOR);
    return { scale, W, H, artY: ground - scene.groundY };
  }
  return { scale, W, H, artY };
}

/** Screen y of the scene's ground line. */
export function groundLine(scene: LayoutScene, layout: Layout): number {
  return layout.artY + scene.groundY;
}

/** Whether a window now `w` by `h` CSS pixels shows more than the canvas, sized for `sized`, covers. */
export function outgrows(sized: { w: number; h: number }, w: number, h: number): boolean {
  return w > sized.w || h > sized.h;
}

/** A window's size in CSS pixels and its device pixel ratio. */
export type Viewport = { w: number; h: number; dpr: number };

export type ResizeSizes = {
  /** The window the layout, the scenes' layers and `--ground-band` were last built for. */
  baked: Viewport;
  /** The window the canvas is sized for now: `baked`, or larger after a resize event covered a window that grew. */
  canvas: Viewport;
};

export type ResizeWork = {
  /** Size the canvas (and the layout it draws with) for the window now. */
  canvas: boolean;
  /** Rebuild everything for the window now: the layout, the canvas, the scenes' layers and the ground band. */
  bake: boolean;
  /** Draw a frame even while paused: sizing a canvas clears it. */
  redraw: boolean;
};

/**
 * What a resize needs. On each resize `"event"` only a window that grew past the canvas is worth work, and only the
 * canvas: it must cover the window at once, while the layers wait. Once the resizes have `"settled"`, everything is
 * rebuilt if the window or the canvas differs from what was baked: a window that grew and came back inside the wait
 * matches the bakes, but its canvas is still the grown one.
 */
export function resizeWork(sizes: ResizeSizes, now: Viewport, when: "event" | "settled"): ResizeWork {
  if (when === "event") {
    const grew = outgrows(sizes.canvas, now.w, now.h);
    return { canvas: grew, bake: false, redraw: grew };
  }
  const same = (a: Viewport, b: Viewport) => a.w === b.w && a.h === b.h && a.dpr === b.dpr;
  const changed = !same(now, sizes.baked) || !same(sizes.canvas, sizes.baked);
  return { canvas: changed, bake: changed, redraw: changed };
}

/**
 * A media query that stops matching when the device pixel ratio changes (the window moved to another monitor, or the
 * page was zoomed): neither fires `resize` when the window's CSS size stays the same.
 */
export function resolutionQuery(dpr: number): string {
  return `(resolution: ${dpr}dppx)`;
}
