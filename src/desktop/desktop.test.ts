import assert from "node:assert/strict";
import { test } from "node:test";
import { closedState, closeWindow, copyText, escapeAction, formatClock, moveFocus, openWindow } from "./desktop.ts";
import { ICON_SIZE, type IconName, iconGrid, iconRects } from "./icons.ts";

test("moveFocus steps along rows and columns and stops at the edges", () => {
  assert.equal(moveFocus(0, 4, 2, "ArrowRight"), 1);
  assert.equal(moveFocus(1, 4, 2, "ArrowRight"), 2);
  assert.equal(moveFocus(0, 4, 2, "ArrowLeft"), 0);
  assert.equal(moveFocus(0, 4, 2, "ArrowDown"), 2);
  assert.equal(moveFocus(3, 4, 2, "ArrowDown"), 3);
  assert.equal(moveFocus(3, 4, 2, "ArrowUp"), 1);
  assert.equal(moveFocus(1, 4, 2, "ArrowUp"), 1);
  assert.equal(moveFocus(2, 4, 2, "Home"), 0);
  assert.equal(moveFocus(1, 4, 2, "End"), 3);
});

test("moveFocus works in a single column and with odd counts", () => {
  assert.equal(moveFocus(0, 4, 1, "ArrowDown"), 1);
  assert.equal(moveFocus(2, 3, 2, "ArrowDown"), 2);
  assert.equal(moveFocus(0, 0, 2, "ArrowDown"), 0);
});

test("window state and Esc", () => {
  assert.equal(escapeAction(closedState), "shut-down");
  const open = openWindow(closedState, "resume-window", "icon-resume");
  assert.deepEqual(open, { open: "resume-window", opener: "icon-resume" });
  assert.equal(escapeAction(open), "close-window");
  assert.deepEqual(closeWindow(open), closedState);
  assert.equal(openWindow(open, "contact-window", "icon-contact").open, "contact-window");
  assert.deepEqual(openWindow(closedState, "privacy-window", "desktop-privacy"), {
    open: "privacy-window",
    opener: "desktop-privacy",
  });
});

test("formatClock pads to HH:MM", () => {
  assert.equal(formatClock(new Date(2026, 0, 1, 7, 5)), "07:05");
  assert.equal(formatClock(new Date(2026, 0, 1, 23, 59)), "23:59");
});

test("copyText uses the clipboard, then the fallback, then reports failure", async () => {
  const seen: string[] = [];
  const ok = { writeText: async (t: string) => void seen.push(t) };
  const bad = {
    writeText: async () => {
      throw new Error("denied");
    },
  };
  assert.equal(await copyText("a@b.c", ok, () => false), "copied");
  assert.deepEqual(seen, ["a@b.c"]);
  assert.equal(await copyText("a@b.c", bad, () => true), "copied");
  assert.equal(await copyText("a@b.c", undefined, () => false), "failed");
  assert.equal(
    await copyText("a@b.c", bad, () => {
      throw new Error("no");
    }),
    "failed",
  );
});

test("icons are 32x32 two-color grids and their rects rebuild them", () => {
  for (const name of ["blog", "resume", "cv", "contact"] as IconName[]) {
    const grid = iconGrid(name);
    assert.equal(grid.length, ICON_SIZE);
    for (const row of grid) {
      assert.equal(row.length, ICON_SIZE);
      assert.match(row, /^[#. ]+$/);
    }
    const rebuilt = grid.map(() => Array<string>(ICON_SIZE).fill(" "));
    for (const r of iconRects(name)) for (let i = r.x; i < r.x + r.w; i++) rebuilt[r.y][i] = r.ink ? "#" : ".";
    assert.deepEqual(
      rebuilt.map((row) => row.join("")),
      grid,
    );
    assert.ok(grid.join("").includes("#"), `${name} has ink`);
  }
});
