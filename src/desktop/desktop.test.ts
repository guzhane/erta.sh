import assert from "node:assert/strict";
import { test } from "node:test";
import {
  blogPostUrl,
  closeBlogPost,
  closedState,
  closeWindow,
  copyText,
  escapeAction,
  focusKeyFor,
  formatClock,
  moveFocus,
  openBlogPost,
  openWindow,
  statusHint,
} from "./desktop.ts";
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

test("focusKeyFor maps WASD, arrows, and Home/End", () => {
  assert.equal(focusKeyFor("w"), "ArrowUp");
  assert.equal(focusKeyFor("W"), "ArrowUp");
  assert.equal(focusKeyFor("a"), "ArrowLeft");
  assert.equal(focusKeyFor("s"), "ArrowDown");
  assert.equal(focusKeyFor("d"), "ArrowRight");
  assert.equal(focusKeyFor("ArrowLeft"), "ArrowLeft");
  assert.equal(focusKeyFor("Home"), "Home");
  assert.equal(focusKeyFor("x"), null);
});

test("window state, blog post reader, Esc and status hints", () => {
  assert.equal(escapeAction(closedState), "shut-down");
  assert.equal(statusHint(closedState, false), "Esc: shut down");
  assert.equal(statusHint(closedState, true), "");

  const open = openWindow(closedState, "resume-window", "icon-resume");
  assert.deepEqual(open, { open: "resume-window", opener: "icon-resume", blogPost: null });
  assert.equal(escapeAction(open), "close-window");
  assert.equal(statusHint(open, false), "Esc: close window");

  const blog = openWindow(open, "blog-window", "icon-blog");
  assert.deepEqual(blog, { open: "blog-window", opener: "icon-blog", blogPost: null });
  assert.equal(escapeAction(blog), "close-window");

  const reading = openBlogPost(blog, "anniversary-trip-website");
  assert.deepEqual(reading, { open: "blog-window", opener: "icon-blog", blogPost: "anniversary-trip-website" });
  assert.equal(escapeAction(reading), "close-post");
  assert.equal(statusHint(reading, false), "Esc: all posts");

  const backToList = closeBlogPost(reading);
  assert.deepEqual(backToList, blog);
  assert.equal(escapeAction(backToList), "close-window");

  assert.deepEqual(closeWindow(reading), closedState);
  assert.deepEqual(openWindow(closedState, "privacy-window", "desktop-privacy"), {
    open: "privacy-window",
    opener: "desktop-privacy",
    blogPost: null,
  });
});

test("blogPostUrl allows only known slugs", () => {
  const allowed = new Set(["and-the-saga-continues", "anniversary-trip-website"]);
  assert.equal(blogPostUrl("and-the-saga-continues", allowed), "/blog/and-the-saga-continues/");
  assert.equal(blogPostUrl("../secret", allowed), null);
  assert.equal(blogPostUrl("unknown", allowed), null);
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
  for (const name of ["blog", "resume", "cv", "contact", "snake", "runner", "minesweeper"] as IconName[]) {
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
