// The site stays two-color (ink and cream) across all UI and scenery; Miso and her fish biscuits in the game world
// are the deliberate spot-color exception using the four named accents below (checked by sprites.test.ts and shoot.mjs).

export const INK = "#1b1b1b";
export const CREAM = "#f2ead8";

export const MISO_GREY = "#8c8a86";
export const MISO_SHADE = "#636260";
export const MISO_ORANGE = "#e07a24";
export const TREAT_GOLD = "#f0a944";

export const ACCENT_COLORS = [MISO_GREY, MISO_SHADE, MISO_ORANGE, TREAT_GOLD] as const;

// Active theme inversion flag for canvas drawing. Swapping at draw time (instead of getImageData/putImageData)
// avoids GPU readbacks and is completely immune to privacy browsers' canvas anti-fingerprinting noise.
let paletteInverted = false;

export function setPaletteInverted(inverted: boolean): void {
  paletteInverted = inverted;
}

export function isPaletteInverted(): boolean {
  return paletteInverted;
}

/** Active ink color (cream when inverted). */
export function ink(): string {
  return paletteInverted ? CREAM : INK;
}

/** Active cream color (ink when inverted). */
export function cream(): string {
  return paletteInverted ? INK : CREAM;
}

/** Swaps INK and CREAM when inverted, leaving Miso's and treats' spot-color accents untouched. */
export function resolveColor(color: string): string {
  if (!paletteInverted) return color;
  if (color === INK) return CREAM;
  if (color === CREAM) return INK;
  return color;
}
