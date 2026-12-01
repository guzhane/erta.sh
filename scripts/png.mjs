// Reads the pixels of a PNG in Node, so shoot.mjs can count a screenshot's colors without asking the page
// (which cannot run scripts under --no-js). Handles what Chromium's screenshots are: 8-bit RGB or RGBA, not interlaced.
import { inflateSync } from "node:zlib";

const SIGNATURE = "89504e470d0a1a0a";

/** Decodes a PNG into `{ width, height, channels, data }`, where `data` holds `channels` bytes per pixel, row by row. */
export function decodePng(png) {
  if (png.subarray(0, 8).toString("hex") !== SIGNATURE) throw new Error("not a PNG");
  let header;
  const idat = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString("latin1", at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") header = body;
    else if (type === "IDAT") idat.push(body);
    else if (type === "IEND") break;
    at += 12 + length;
  }
  if (!header) throw new Error("PNG has no IHDR chunk");
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const [depth, colorType, , , interlace] = header.subarray(8);
  if (depth !== 8 || (colorType !== 2 && colorType !== 6) || interlace !== 0) {
    throw new Error(`unsupported PNG (bit depth ${depth}, color type ${colorType}, interlace ${interlace})`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length !== (stride + 1) * height) throw new Error("PNG pixel data has the wrong length");

  // Undo the per-row filters: each byte was stored relative to its left (a), upper (b) and upper-left (c) neighbors.
  const data = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const from = y * (stride + 1) + 1;
    const to = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? data[to + x - channels] : 0;
      const b = y > 0 ? data[to + x - stride] : 0;
      const c = x >= channels && y > 0 ? data[to + x - stride - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = a;
      else if (filter === 2) predicted = b;
      else if (filter === 3) predicted = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        predicted = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`unknown PNG filter ${filter}`);
      data[to + x] = (raw[from + x] + predicted) & 255;
    }
  }
  return { width, height, channels, data };
}

/** Counts a PNG's colors: `{ total, counts }`, with `counts` mapping "r,g,b,a" to a number of pixels. */
export function countColors(png) {
  const { width, height, channels, data } = decodePng(png);
  const byKey = new Map();
  for (let i = 0; i < data.length; i += channels) {
    const alpha = channels === 4 ? data[i + 3] : 255;
    const key = ((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | alpha) >>> 0;
    byKey.set(key, (byKey.get(key) ?? 0) + 1);
  }
  const counts = {};
  for (const [key, n] of byKey) counts[`${key >>> 24},${(key >> 16) & 255},${(key >> 8) & 255},${key & 255}`] = n;
  return { total: width * height, counts };
}
