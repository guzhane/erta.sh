import assert from "node:assert/strict";
import test from "node:test";

import { formatDate, isoDate, newestFirst } from "./posts.ts";

const post = (id: string, date: string) => ({ id, data: { publishedAt: new Date(date) } });

test("newestFirst sorts by publishedAt, newest first, without mutating the input", () => {
  const posts = [post("old", "2025-01-01"), post("new", "2026-06-20"), post("mid", "2025-07-15")];
  assert.deepEqual(
    newestFirst(posts).map((p) => p.id),
    ["new", "mid", "old"],
  );
  assert.equal(posts[0]?.id, "old");
});

test("formatDate writes the day, month name and year in UTC", () => {
  assert.equal(formatDate(new Date("2026-06-20")), "20 June 2026");
  assert.equal(formatDate(new Date("2025-01-01")), "1 January 2025");
});

test("isoDate gives the date part for <time datetime>", () => {
  assert.equal(isoDate(new Date("2025-01-01")), "2025-01-01");
});
