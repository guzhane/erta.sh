import assert from "node:assert/strict";
import { test } from "node:test";
import { jobsNewestFirst, monthToIso, splitDates } from "./resume.ts";

test("jobsNewestFirst reverses without changing the input", () => {
  const jobs = ["old", "middle", "new"];
  assert.deepEqual(jobsNewestFirst(jobs), ["new", "middle", "old"]);
  assert.deepEqual(jobs, ["old", "middle", "new"]);
});

test("monthToIso turns a month and year into an ISO month", () => {
  assert.equal(monthToIso("Jun 2014"), "2014-06");
  assert.equal(monthToIso("Dec 2026"), "2026-12");
});

test("monthToIso gives null for text that is not a date", () => {
  assert.equal(monthToIso("Present"), null);
  assert.equal(monthToIso("Foo 2014"), null);
});

test("splitDates splits a range into its ends", () => {
  assert.deepEqual(splitDates("Jun 2014 – Feb 2021"), [
    { text: "Jun 2014", iso: "2014-06" },
    { text: "Feb 2021", iso: "2021-02" },
  ]);
  assert.deepEqual(splitDates("Oct 2026 – Present"), [
    { text: "Oct 2026", iso: "2026-10" },
    { text: "Present", iso: null },
  ]);
});
