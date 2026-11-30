// Writes public/apple-touch-icon.png (180x180): the character's head from the front sprite grid
// (src/game/art/character.ts), in ink and cream, each sprite pixel drawn as a 10x10 block. No dependencies.
//
//   node scripts/apple-touch-icon.mjs
import { writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import { front, palette } from "../src/game/art/character.ts";

const SIZE = 180;
const CELLS = 18; // the sprite is 18 wide; 180 / 18 = 10 px per sprite pixel
const SCALE = SIZE / CELLS;
const CREAM = [0xf2, 0xea, 0xd8];
const INK = [0x1b, 0x1b, 0x1b];

// Rows 0-15 are the head and chin; one blank row above and below centers it in the 18x18 grid.
const head = ["..................", ...front.slice(0, 16), ".................."];

const rgbOf = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const raw = Buffer.alloc((SIZE * 3 + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  const row = y * (SIZE * 3 + 1);
  raw[row] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    const key = head[Math.floor(y / SCALE)][Math.floor(x / SCALE)];
    const color = key === "." ? CREAM : rgbOf(palette[key]);
    raw.set(color, row + 1 + x * 3);
  }
}

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
const header = Buffer.alloc(13);
header.writeUInt32BE(SIZE, 0);
header.writeUInt32BE(SIZE, 4);
header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB, no interlace

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", header),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
writeFileSync(new URL("../public/apple-touch-icon.png", import.meta.url), png);

const colors = new Set();
for (let i = 0; i < SIZE; i++)
  for (let x = 0; x < SIZE; x++)
    colors.add(raw.subarray(i * (SIZE * 3 + 1) + 1 + x * 3, i * (SIZE * 3 + 1) + 4 + x * 3).join(","));
console.log(`public/apple-touch-icon.png written, colors: ${[...colors].join(" | ")} (ink ${INK}, cream ${CREAM})`);
