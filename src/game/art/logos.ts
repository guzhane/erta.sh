// Company logos redrawn by hand for tiny sign boards (8–9px tall).
// Real logos turn to mush when shrunk that far, so these follow each brand's shapes instead. The game is two colors,
// so every key in a logo is drawn in ink.

import { INK } from "../render/palette.ts";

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

// Places parts side by side, top-aligned, with a gap between them.
function hcatTop(parts: string[][], gap = 1): string[] {
  const height = Math.max(...parts.map((p) => p.length));
  const padded = parts.map((p) => {
    const w = p[0].length;
    return Array.from({ length: height }, (_, y) => p[y] ?? ".".repeat(w));
  });
  return Array.from({ length: height }, (_, y) => padded.map((p) => p[y]).join(".".repeat(gap)));
}

// ---------- Yöneliş: two forward-slanted chevrons nested into bold title-case "Yöneliş" ----------
const yonelisChevrons = ["##.##...", ".##.##..", "..##.##.", "..##.##.", "...##.##", "..##.##.", ".##.##..", "........"];

const yonelisLetters = {
  Y: ["##..##", ".##.##", ".##.##", "..###.", "..##..", ".##...", ".##...", "......"],
  oe: [".#.#.", ".....", ".###.", "##.##", "##.##", "##.##", ".###.", "....."],
  n: [".....", ".....", "####.", "##.##", "##.##", "##.##", "##.##", "....."],
  e: [".....", ".....", ".###.", "##.##", "#####", "##...", ".####", "....."],
  l: ["##", "##", "##", "##", "##", "##", "##", ".."],
  i: ["##", "..", "##", "##", "##", "##", "##", ".."],
  s: [".....", ".....", ".####", "##...", ".###.", "...##", "####.", "..#.."],
};

// ---------- Atolye15: circular "15" emblem + thin "ATOLYE" + extra-bold "15" ----------
const atolyeIcon = [
  "..##.##..",
  "...#.#...",
  "#..#.##.#",
  "#..#..#.#",
  "#..#..#.#",
  "#.#...#.#",
  "#..###..#",
  ".#.....#.",
  "..#####..",
];

const atolyeLetters = {
  A: ["..#..", ".#.#.", ".#.#.", "#...#", "#####", "#...#", "#...#"],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  L: ["#...", "#...", "#...", "#...", "#...", "#...", "####"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  E: ["####", "#...", "#...", "###.", "#...", "#...", "####"],
  one: [".##", "###", ".##", ".##", ".##", ".##", ".##"],
  five: ["#####", "#####", "##...", "####.", "...##", "##.##", ".###."],
};

// ---------- Reyz: notched geometric "R" monogram + heavy lowercase "eyz" ----------
const reyzLetters = {
  R: ["#####..", "######.", "....###", "..#####", "..##...", "#####..", "##.###.", "##..###", "......."],
  e: ["......", "......", ".####.", "##..##", "######", "##....", "##..##", ".####.", "......"],
  y: ["......", "......", "##..##", "##..##", ".##.##", "..###.", "..##..", ".##...", "###..."],
  z: ["......", "......", "######", "...###", "..###.", ".###..", "###...", "######", "......"],
};

const ink = (rows: string[], key: string) => rows.map((r) => r.replaceAll("#", key));

export const logos = {
  reyz: {
    rows: ink(hcatTop([reyzLetters.R, reyzLetters.e, reyzLetters.y, reyzLetters.z], 1), "k"),
    palette: { k: INK },
  },
  atolye15: {
    rows: hcat(
      [
        ink(atolyeIcon, "p"),
        ink(
          hcat(
            [
              atolyeLetters.A,
              atolyeLetters.T,
              atolyeLetters.O,
              atolyeLetters.L,
              atolyeLetters.Y,
              atolyeLetters.E,
              atolyeLetters.one,
              atolyeLetters.five,
            ],
            1,
          ),
          "t",
        ),
      ],
      3,
    ),
    palette: { p: INK, t: INK },
  },
  yonelis: {
    rows: hcatTop(
      [
        hcatTop([ink(yonelisChevrons, "n"), ink(yonelisLetters.Y, "t")], 0),
        ink(yonelisLetters.oe, "t"),
        ink(yonelisLetters.n, "t"),
        ink(yonelisLetters.e, "t"),
        ink(yonelisLetters.l, "t"),
        ink(yonelisLetters.i, "t"),
        ink(yonelisLetters.s, "t"),
      ],
      1,
    ),
    palette: { n: INK, t: INK },
  },
} satisfies Record<string, Logo>;
