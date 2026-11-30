// The four desktop icons as 32x32 pixel grids, drawn procedurally. "#" is ink, "." is cream, " " is see-through.
// iconRects() turns a grid into merged horizontal runs, which Desktop.astro renders as <rect>s.

export const ICON_SIZE = 32;

export type IconName = "blog" | "resume" | "cv" | "contact";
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

const draw: Record<IconName, () => Canvas> = { blog, resume, cv, contact };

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
