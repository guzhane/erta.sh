// How a scene fits the screen: the whole-number scale, the canvas size in art pixels and where the world sits in it.
// Pure, so the guarantees (minimum view, ground line, the office fitting) are tested.

// Art pixels the screen should show at least, so the scene reads on phones and desktops alike.
export const MIN_VIEW_W = 160;
export const MIN_VIEW_H = 200;
// Where the ground line sits on a screen taller than the world, as a fraction of screen height.
export const GROUND_SCREEN_RATIO = 0.76;
// The same on portrait phones, where the sky above the world is otherwise a huge empty band.
export const GROUND_SCREEN_RATIO_TALL = 0.66;

/** What the layout needs to know about a scene (a `Level` fits). */
export type LayoutScene = { id: string; worldW: number; worldH: number; groundY: number };

export type Layout = {
  /** Device pixels per art pixel, a whole number. */
  scale: number;
  /** Canvas size in art pixels. */
  W: number;
  H: number;
  /** Screen y of world y = 0. */
  artY: number;
};

/**
 * `deviceW` and `deviceH` are the window's size in device pixels. The street is scaled so at least MIN_VIEW_W art
 * pixels show; the office is scaled down further on narrow screens so the whole room (door to plant) fits.
 */
export function layoutFor(scene: LayoutScene, deviceW: number, deviceH: number): Layout {
  let scale = Math.max(1, Math.floor(Math.min(deviceW / MIN_VIEW_W, deviceH / MIN_VIEW_H)));
  if (scene.id === "office") scale = Math.max(1, Math.min(scale, Math.floor(deviceW / scene.worldW)));
  const W = Math.ceil(deviceW / scale);
  const H = Math.ceil(deviceH / scale);
  // On tall screens (phones) lift the ground off the bottom so the scene isn't squashed under a huge sky.
  const ratio = H > W * 1.5 ? GROUND_SCREEN_RATIO_TALL : GROUND_SCREEN_RATIO;
  const artY = H > scene.worldH ? Math.min(H - scene.worldH, Math.round(H * ratio) - scene.groundY) : H - scene.worldH;
  return { scale, W, H, artY };
}

/** Screen y of the scene's ground line. */
export function groundLine(scene: LayoutScene, layout: Layout): number {
  return layout.artY + scene.groundY;
}
