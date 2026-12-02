// A 3x5 bitmap font for in-world signs. '#' is a lit pixel.

const glyphs: Record<string, string[]> = {
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: [".##", "#..", "#..", "#..", ".##"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."],
  G: [".##", "#..", "#.#", "#.#", ".##"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  K: ["#.#", "##.", "#..", "##.", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#.#", "###", "###", "#.#", "#.#"],
  N: ["##.", "#.#", "#.#", "#.#", "#.#"],
  O: [".#.", "#.#", "#.#", "#.#", ".#."],
  P: ["##.", "#.#", "##.", "#..", "#.."],
  Q: [".#.", "#.#", "#.#", "##.", ".##"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: [".##", "#..", ".#.", "..#", "##."],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
  W: ["#.#", "#.#", "###", "###", "#.#"],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
  " ": ["...", "...", "...", "...", "..."],
  "0": [".#.", "#.#", "#.#", "#.#", ".#."],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["##.", "..#", ".#.", "#..", "###"],
  "3": ["##.", "..#", ".#.", "..#", "##."],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "##.", "..#", "##."],
  "6": [".##", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", ".#.", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "##."],
};

// Turkish letters: a base glyph plus a mark in the row above or below it.
const marked: Record<string, { base: string; above?: string; below?: string }> = {
  Ö: { base: "O", above: "#.#" },
  Ü: { base: "U", above: "#.#" },
  İ: { base: "I", above: ".#." },
  Ş: { base: "S", below: ".#." },
  Ç: { base: "C", below: ".#." },
  Ğ: { base: "G", above: "###" },
};

export const GLYPH_H = 5;

// The width textRows and drawText give the text: 3 per letter and 1 between, counted after upper-casing ("ß" draws "SS").
export function textWidth(text: string): number {
  const letters = [...text.toUpperCase()].length;
  return letters ? letters * 4 - 1 : 0;
}

// Text as pixel rows (one row for marks above, five letter rows, one row for marks below),
// with `ink` for lit pixels. Usable anywhere a sprite grid is.
export function textRows(text: string, ink = "#"): string[] {
  const rows = Array.from({ length: GLYPH_H + 2 }, () => "");
  [...text.toUpperCase()].forEach((ch, i) => {
    const m = marked[ch];
    const glyph = glyphs[m ? m.base : ch] ?? glyphs[" "];
    const column = [m?.above ?? "...", ...glyph, m?.below ?? "..."];
    column.forEach((part, r) => {
      rows[r] += (i ? "." : "") + part.replaceAll("#", ink);
    });
  });
  return rows;
}

import { resolveColor } from "./palette.ts";

// Draws text with the top of its letters at y (marks like Ö's dots sit one row higher).
export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.fillStyle = resolveColor(color);
  textRows(text).forEach((row, r) => {
    [...row].forEach((px, gx) => {
      if (px === "#") ctx.fillRect(x + gx, y - 1 + r, 1, 1);
    });
  });
}

// Folds text to what the font can draw: Turkish letters stay, other accents lose their marks, and
// anything else becomes a space.
export function pixelLabel(text: string): string {
  return [...text.toUpperCase()]
    .map((ch) => {
      if (glyphs[ch] || marked[ch]) return ch;
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return glyphs[base] ? base : " ";
    })
    .join("");
}
