// The site stays two-color (ink and cream) across all UI and scenery; Miso and her fish biscuits in the game world
// are the deliberate spot-color exception using the four named accents below (checked by sprites.test.ts and shoot.mjs).

export const INK = "#1b1b1b";
export const CREAM = "#f2ead8";

export const MISO_GREY = "#8c8a86";
export const MISO_SHADE = "#636260";
export const MISO_ORANGE = "#e07a24";
export const TREAT_GOLD = "#f0a944";

export const ACCENT_COLORS = [MISO_GREY, MISO_SHADE, MISO_ORANGE, TREAT_GOLD] as const;
