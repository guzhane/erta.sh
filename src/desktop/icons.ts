// The four desktop icons as 32x32 pixel grids, drawn procedurally. "#" is ink, "." is cream, " " is see-through.
// iconRects() turns a grid into merged horizontal runs, which Desktop.astro renders as <rect>s.

export const ICON_SIZE = 32;

export type IconName = "blog" | "resume" | "cv" | "contact" | "snake" | "runner" | "minesweeper";
export type IconRect = { x: number; y: number; w: number; h: number; ink: boolean };

type Canvas = string[][];

const blank = (): Canvas => Array.from({ length: ICON_SIZE }, () => Array<string>(ICON_SIZE).fill(" "));

const fill = (c: Canvas, x: number, y: number, w: number, h: number, ch: string) => {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) c[j][i] = ch;
};

/** An ink frame 2px thick with a cream inside. */
const box = (c: Canvas, x: number, y: number, w: number, h: number) => {
  fill(c, x, y, w, h, "#");
  fill(c, x + 2, y + 2, w - 4, h - 4, ".");
};

/** A page with a folded top-right corner. */
const page = (c: Canvas, x = 6, y = 2, w = 20, h = 28) => {
  box(c, x, y, w, h);
  // Cut a 6px corner off the top right, then draw the diagonal edge and the fold.
  for (let k = 0; k < 6; k++) fill(c, x + w - 6 + k, y, 6 - k, k + 1, " ");
  for (let k = 0; k < 6; k++) {
    c[y + k][x + w - 6 + k] = "#";
    c[y + k][x + w - 5 + k] = "#";
  }
  fill(c, x + w - 6, y + 5, 2, 3, "#");
  fill(c, x + w - 6, y + 6, 6, 2, "#");
  fill(c, x + w - 4, y + 4, 2, 2, ".");
};

const lines = (c: Canvas, x: number, y: number, widths: number[]) => {
  widths.forEach((w, i) => {
    fill(c, x, y + i * 3, w, 1, "#");
  });
};

const blog = (): Canvas => {
  const c = blank();
  page(c);
  fill(c, 10, 11, 12, 3, "#");
  lines(c, 10, 17, [12, 12, 8, 12]);
  return c;
};

const resume = (): Canvas => {
  const c = blank();
  page(c);
  // Head and shoulders.
  fill(c, 11, 10, 5, 5, "#");
  fill(c, 12, 11, 3, 3, ".");
  fill(c, 9, 16, 9, 1, "#");
  fill(c, 9, 17, 2, 3, "#");
  fill(c, 16, 17, 2, 3, "#");
  lines(c, 10, 22, [12, 12]);
  return c;
};

const cv = (): Canvas => {
  const c = blank();
  page(c, 6, 2, 20, 22);
  lines(c, 10, 11, [8]);
  // A down arrow into a tray.
  fill(c, 14, 14, 4, 5, "#");
  fill(c, 11, 18, 10, 1, "#");
  fill(c, 12, 19, 8, 1, "#");
  fill(c, 13, 20, 6, 1, "#");
  fill(c, 14, 21, 4, 1, "#");
  box(c, 4, 26, 24, 5);
  return c;
};

const contact = (): Canvas => {
  const c = blank();
  box(c, 2, 7, 28, 19);
  // The envelope flap: a V.
  for (let k = 0; k < 12; k++) {
    fill(c, 4 + k, 9 + k, 2, 1, "#");
    fill(c, 26 - k, 9 + k, 2, 1, "#");
  }
  return c;
};

const snake = (): Canvas => {
  const c = blank();
  box(c, 3, 3, 26, 26);
  // Snake body: S-shape heading right toward the apple at top-right
  fill(c, 8, 21, 11, 2, "#");
  fill(c, 17, 15, 2, 6, "#");
  fill(c, 8, 15, 11, 2, "#");
  fill(c, 8, 9, 2, 6, "#");
  fill(c, 8, 9, 11, 2, "#");
  // Head (3x3) facing right with a 1px cream eye
  fill(c, 17, 8, 3, 3, "#");
  c[9][18] = ".";
  // Apple (2x2) ahead of the snake's head
  fill(c, 23, 9, 2, 2, "#");
  return c;
};

const runner = (): Canvas => {
  const c = blank();
  box(c, 3, 3, 26, 26);
  // Ground line
  fill(c, 5, 24, 22, 1, "#");
  // Obstacle block on the right sitting on the ground
  fill(c, 19, 19, 4, 5, "#");
  // Leaping pixel runner mid-air on the left/center-left
  // Head
  fill(c, 9, 13, 3, 3, "#");
  // Torso
  fill(c, 10, 16, 2, 4, "#");
  // Outstretched arms & legs jumping
  c[16][8] = "#";
  c[17][7] = "#";
  c[16][12] = "#";
  c[17][13] = "#";
  c[20][9] = "#";
  c[21][8] = "#";
  c[20][12] = "#";
  c[21][13] = "#";
  return c;
};

const minesweeper = (): Canvas => {
  const c = blank();
  box(c, 3, 3, 26, 26);
  // Centered classic pixel naval mine inside: round ink body (~10x10 centered at 16,16)
  // Let's draw a nice 10x10 circular-ish mine body from x=11 to 20, y=11 to 20
  fill(c, 12, 11, 8, 10, "#");
  fill(c, 11, 12, 10, 8, "#");
  // 4 cardinal spikes (N/S/E/W, 2px wide x 3px long)
  // North spike
  fill(c, 15, 8, 2, 3, "#");
  // South spike
  fill(c, 15, 21, 2, 3, "#");
  // West spike
  fill(c, 8, 15, 3, 2, "#");
  // East spike
  fill(c, 21, 15, 3, 2, "#");
  // 4 diagonal spikes (2x2 corner dots)
  fill(c, 10, 10, 2, 2, "#"); // NW
  fill(c, 20, 10, 2, 2, "#"); // NE
  fill(c, 10, 20, 2, 2, "#"); // SW
  fill(c, 20, 20, 2, 2, "#"); // SE
  // 2x2 cream glint dot in the upper-left of the mine body
  fill(c, 12, 12, 2, 2, ".");
  return c;
};

const draw: Record<IconName, () => Canvas> = { blog, resume, cv, contact, snake, runner, minesweeper };

export function iconGrid(name: IconName): string[] {
  return draw[name]().map((row) => row.join(""));
}

export function iconRects(name: IconName): IconRect[] {
  const rects: IconRect[] = [];
  iconGrid(name).forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let end = x;
      while (end < row.length && row[end] === ch) end++;
      if (ch !== " ") rects.push({ x, y, w: end - x, h: 1, ink: ch === "#" });
      x = end;
    }
  });
  return rects;
}
