// Company logos redrawn by hand for tiny sign boards (about 7px tall).
// Real logos turn to mush when shrunk that far, so these follow each brand's shapes instead. The game is two colors,
// so every key in a logo is drawn in ink.

import { INK } from "../render/palette.ts";
import { textRows } from "../render/pixel-font.ts";

export type Logo = { rows: string[]; palette: Record<string, string> };

// Places parts side by side, vertically centered, with a gap between them.
function hcat(parts: string[][], gap = 2): string[] {
  const height = Math.max(...parts.map((p) => p.length));
  const padded = parts.map((p) => {
    const w = p[0].length;
    const top = Math.floor((height - p.length) / 2);
    return Array.from({ length: height }, (_, y) => p[y - top] ?? ".".repeat(w));
  });
  return Array.from({ length: height }, (_, y) => padded.map((p) => p[y]).join(".".repeat(gap)));
}

const reyzLetters = {
  R: ["#####.", "##..##", "##..##", "#####.", "##.##.", "##..##", "##..##"],
  e: [".....", ".....", ".###.", "##.##", "#####", "##...", ".####"],
  y: [".....", ".....", "##.##", "##.##", ".####", "...##", "####."],
  z: [".....", ".....", "#####", "..##.", ".##..", "##...", "#####"],
};

const atolyeIcon = ["...#...", ".#.#.#.", "#..#..#", "#.....#", "#.....#", ".#...#.", "..###.."];

const yonelisChevrons = [".......", "##.##..", ".##.##.", "..##.##", ".##.##.", "##.##..", "......."];

const ink = (rows: string[], key: string) => rows.map((r) => r.replaceAll("#", key));

export const logos = {
  reyz: {
    rows: ink(hcat([reyzLetters.R, reyzLetters.e, reyzLetters.y, reyzLetters.z], 1), "k"),
    palette: { k: INK },
  },
  atolye15: {
    rows: hcat([ink(atolyeIcon, "p"), textRows("ATÖLYE15", "t")]),
    palette: { p: INK, t: INK },
  },
  yonelis: {
    rows: hcat([ink(yonelisChevrons, "n"), textRows("YÖNELİŞ", "t")]),
    palette: { n: INK, t: INK },
  },
} satisfies Record<string, Logo>;
