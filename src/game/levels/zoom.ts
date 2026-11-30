// The zoom into the office computer's screen and back out. Pure logic (no DOM) so it can be tested; main.ts draws it.
// The picture is scaled by whole numbers only (nearest neighbor), in a few steps, so pixels stay crisp.

export const ZOOM_MS = 420;
export const ZOOM_STEPS = 7;

export type Zoom = { dir: "in" | "out"; elapsed: number };

/** The scale of each step, from 1 up to `max`: roughly geometric, whole numbers, strictly rising. */
export function zoomFactors(max: number, steps = ZOOM_STEPS): number[] {
  const top = Math.max(2, Math.round(max));
  const out: number[] = [1];
  for (let i = 1; i < steps; i++) {
    const k = Math.max(out[out.length - 1] + 1, Math.round(top ** (i / (steps - 1))));
    out.push(Math.min(k, top));
  }
  out[out.length - 1] = top;
  return [...new Set(out)];
}

export const startZoom = (dir: Zoom["dir"]): Zoom => ({ dir, elapsed: 0 });

/** Advances the zoom; null once it has finished. */
export function stepZoom(zoom: Zoom, deltaMs: number): Zoom | null {
  const elapsed = zoom.elapsed + Math.max(0, deltaMs);
  return elapsed >= ZOOM_MS ? null : { dir: zoom.dir, elapsed };
}

/** The whole-number scale to draw at right now. */
export function zoomFactor(zoom: Zoom, factors: readonly number[]): number {
  const index = Math.min(factors.length - 1, Math.floor((zoom.elapsed / ZOOM_MS) * factors.length));
  return factors[zoom.dir === "in" ? index : factors.length - 1 - index] ?? 1;
}

/**
 * Where the top-left of the scaled picture goes. The point (px, py) stays put at scale 1 and slides to the middle of
 * the screen by the top scale, so the computer's screen ends up filling the view.
 */
export function zoomOrigin(px: number, py: number, W: number, H: number, k: number, max: number): { x: number; y: number } {
  const f = max <= 1 ? 1 : Math.min(1, (k - 1) / (max - 1));
  return {
    x: Math.round(px + (W / 2 - px) * f - px * k),
    y: Math.round(py + (H / 2 - py) * f - py * k),
  };
}
