// The site stays two-color (ink and cream) across all UI and scenery, with two deliberate in-world exceptions:
// 1) Miso and her fish biscuits (four named spot accents below, checked by sprites.test.ts and shoot.mjs).
// 2) Roke Knoll (the secret Earthsea scene past the left edge of the office roof), which uses the curated
//    Miyazaki-inspired ROKE_PALETTE below while keeping the hero strictly ink and cream.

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

export const ROKE_PALETTE = {
  // Sky
  skyZenith: "#3578b8",
  skyMid: "#59a2d6",
  skyLow: "#9cd3e8",
  skyHorizon: "#f5e2bc",
  // Miyazaki cumulus clouds
  cloudLit: "#fff9ea",
  cloudMid: "#d9e7f2",
  cloudShade: "#9cb4d1",
  // Distant archipelago islands
  isleFar: "#7d99ba",
  isleNear: "#4c748c",
  // Sea
  seaDeep: "#25588a",
  seaMid: "#2f7da3",
  seaShallow: "#4ba9b0",
  seaFoam: "#e8f6f2",
  // Meadow, foliage & wildflowers
  grassLit: "#b8cf5c",
  grassMid: "#6ea64b",
  grassDeep: "#3b7340",
  grassShade: "#244a38",
  flowerRed: "#d95b43",
  flowerGold: "#f2c14e",
  // Earth, wood, stone & Lookfar
  woodLit: "#c9935b",
  woodMid: "#8f5634",
  woodDark: "#543022",
  stoneLit: "#c7c2b4",
  stoneShade: "#7a7d7a",
  // Sparrowhawk's traveler cloak
  cloakMid: "#374463",
  cloakLit: "#5a6c91",
} as const;

export const ROKE_COLORS = Object.values(ROKE_PALETTE);
