// Pixel data for the character. Each string is one row; each char maps to a palette color.
// '.' is transparent.

import { CREAM, INK } from "../render/palette.ts";

// Every sprite key maps to ink or cream: dark shirt with cream flowers, cream jeans and sneakers,
// ink hair and outline.
export const palette: Record<string, string> = {
  K: INK, // outline
  H: INK, // hair
  h: INK, // hair highlight
  S: CREAM, // skin
  s: CREAM, // skin shadow
  c: CREAM, // under the chin
  E: INK, // eyes
  M: INK, // mustache
  W: CREAM, // teeth
  O: CREAM, // earring
  D: INK, // shirt
  d: INK, // shirt shadow
  L: INK, // leaf
  F: CREAM, // flower
  T: INK, // tattoo
  J: CREAM, // jeans
  j: INK, // jeans seam
  u: INK, // far leg, in shade
  k: INK, // far sleeve
  z: CREAM, // far arm skin
  G: CREAM, // sneakers
  g: INK, // soles
};

export const front: string[] = [
  ".....KKK.KKK......",
  "....KHHhKHHhKK....",
  "...KHhHHHHHHHhK...",
  "..KHHHHhHHHHHHHK..",
  "..KHHHHHHHhHHHHHK.",
  "..KHHhHHHHHHHHHK..",
  "..KHHHHSSHHHHSHK..",
  "..KHSSSSSSSSSSSK..",
  "..KHSKKSSSSKKSSK..",
  ".KSsSSESSSSESSsSK.",
  ".KOsSSSSSsSSSSsSK.",
  "..KsSSMMMMMMSSsK..",
  "..KsSSSWWWWSSSsK..",
  "...KsSSSSSSSSsK...",
  "....KKSSSSSSKK....",
  "......KccccK......",
  ".KKDDDDsSSsDDDDKK.",
  "KDDdDFDDsSDDLDdDDK",
  "KDLdDDLDDsDDFDdLDK",
  "KDDdDLDDFDDLDDdDFK",
  "KKKKDDFDDLDDFDKKKK",
  "KTTKDLDDFDDLDDKSSK",
  "KSSKDDDLDDDFDDKSSK",
  "KTTKDFDDDLDDLDKSSK",
  "KSSKdDDDDDDDDdKSSK",
  ".KK.KJJJJJJJJK.KK.",
  "....KJJJjjJJJK....",
  "....KJJJKKJJJK....",
  "....KJjJKKJjJK....",
  "....KJJJKKJJJK....",
  "....KJjJKKJjJK....",
  "...KGGGGKKGGGGK...",
  "...KggggKKggggK...",
];

// --- Side view (facing right). Frames are composed from parts so the walk cycle stays consistent.

const W = 18;
const H = 33;

const sideHead: string[] = [
  "......KKKK........",
  "....KKHHhHKK......",
  "...KHhHHHHhHK.....",
  "..KHHHHhHHHHHK....",
  "..KHHHHHHHhHHHK...",
  "..KHHhHHHHHHHHK...",
  "..KHHHHHHHSSSK....",
  "..KHHHHHSSSSSK....",
  "..KHHHsSSSSKKSK...",
  "..KHHsOsSSSSESK...",
  "...KHsSSSSSSSSs...",
  "...KSSSSSSSSSK....",
  "...KSSSSSSSMMK....",
  "...KSSSSSSSSWK....",
  "....KKSSSSSSK.....",
  "......KccccK......",
];

const sideBody: string[] = [
  "......KDDDDsSK....",
  "....KDLDDFDDDK....",
  "....KDDFDDLDDK....",
  "....KDLDDDDFDK....",
  "....KDDDLDDDDK....",
  "....KDFDDDLDDK....",
  "....KDDLDFDDDK....",
  "....KdDDDDDDdK....",
  "....KJJJJJJJJK....",
];

// Arms hang from the shoulder (row 17, near col 7). Swing: forward = toward facing direction.
const armDown: string[] = ["KDDK", "KDLK", "KDDK", "KSSK", "KSSK", "KSSK", ".KK."];
const armForward: string[] = ["KDDK....", "KDLDK...", ".KDDK...", ".KKSSK..", "...KSSKK", "....KSSK", "....KKK."];
const armBack: string[] = ["....KDDK", "...KDLDK", "...KDDK.", "..KSSK..", "KKSSK...", "KSSK....", ".KKK...."];

const legsPassing: string[] = [
  "......KJJjJK......",
  "......KJJjJK......",
  "......KJjJJK......",
  "......KJjJJK......",
  "......KJjJJK......",
  "......KJJJJK......",
  "......KGGGGGK.....",
  "......KgggggK.....",
];
// Stride with the near leg in front (N = near, F = far; mapped to colors below).
const legsStride: string[] = [
  ".....KFFFKNNNK....",
  "....KFFFK.KNNNK...",
  "...KFFK....KNNNK..",
  "..KFFK......KNNK..",
  "..KFFK......KNNK..",
  ".KGGGK......KGGGGK",
  ".KgggK......KggggK",
];
const legsTucked: string[] = [
  "......KJJJJK......",
  ".....KJJJJJK......",
  "....KJJJKJJJK.....",
  "....KJJJK.KJJK....",
  ".....KGGK.KGGK....",
  ".....KggK.KggK....",
  "..................",
  "..................",
];
const legsExtended: string[] = [
  "......KJJJJK......",
  "......KJJJJK......",
  ".....KJJ.KJJK.....",
  "....KJJ...KJJK....",
  "...KJJ.....KJJK...",
  "..KGGK.....KGGGK..",
  "..KggK.....KgggK..",
  "..................",
];

type Grid = string[][];

const blank = (): Grid => Array.from({ length: H }, () => Array(W).fill("."));

function stamp(grid: Grid, part: string[], x: number, y: number, recolor: Record<string, string> = {}) {
  part.forEach((row, dy) => {
    [...row].forEach((ch, dx) => {
      if (ch === ".") return;
      const gy = y + dy;
      const gx = x + dx;
      if (gy < 0 || gy >= H || gx < 0 || gx >= W) return;
      grid[gy][gx] = recolor[ch] ?? ch;
    });
  });
}

// The far arm is the same shape, drawn behind the body in shade.
const farArm = { D: "k", L: "k", S: "z" };

function sideFrame(pose: "stride-near" | "pass" | "stride-far" | "stand"): string[] {
  const g = blank();
  const bob = pose === "stride-near" || pose === "stride-far" ? 1 : 0;
  const near = pose === "stride-near" ? armBack : pose === "stride-far" ? armForward : armDown;
  const far = pose === "stride-near" ? armForward : pose === "stride-far" ? armBack : armDown;
  const armX = (a: string[]) => (a === armBack ? 2 : 7);

  stamp(g, far, armX(far) + 1, 17 + bob, farArm);
  stamp(g, sideHead, 0, bob);
  stamp(g, sideBody, 0, 16 + bob);

  if (pose === "stride-near") stamp(g, legsStride, 0, 26, { N: "J", F: "u" });
  else if (pose === "stride-far") stamp(g, legsStride, 0, 26, { N: "u", F: "J" });
  else stamp(g, legsPassing, 0, 25);

  stamp(g, near, armX(near), 17 + bob);
  return g.map((r) => r.join(""));
}

function airFrame(pose: "rise" | "fall"): string[] {
  const g = blank();
  const near = pose === "rise" ? armForward : armDown;
  const far = pose === "rise" ? armBack : armDown;
  const armX = (arm: string[]) => (arm === armBack ? 2 : 7);

  stamp(g, far, armX(far) + 1, 17, farArm);
  stamp(g, sideHead, 0, 0);
  stamp(g, sideBody, 0, 16);
  stamp(g, pose === "rise" ? legsTucked : legsExtended, 0, 25);
  stamp(g, near, armX(near), 17);
  return g.map((row) => row.join(""));
}

export const side: string[] = sideFrame("stand");
export const walk: string[][] = [sideFrame("stride-near"), sideFrame("pass"), sideFrame("stride-far"), sideFrame("pass")];
export const jumpRise: string[] = airFrame("rise");
export const jumpFall: string[] = airFrame("fall");
