import assert from "node:assert/strict";
import { test } from "node:test";
import { formatRoleHistory, formatRoleLine, jobsNewestFirst, monthToIso, splitDates } from "./resume.ts";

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

test("formatRoleLine shows a plain role, a single promotion, or a full arrow journey", () => {
  assert.equal(formatRoleLine("AI Engineer"), "AI Engineer");
  assert.equal(formatRoleLine("AI Engineer", []), "AI Engineer");
  assert.equal(formatRoleLine("Frontend Team Lead", ["UI Developer"]), "Frontend Team Lead (promoted from UI Developer)");
  assert.equal(formatRoleLine("Software Developer", ["Intern", "Product Owner"]), "Intern → Product Owner → Software Developer");
});

test("formatRoleHistory returns null with no prior roles, a promotion phrase for one, or a full journey for several", () => {
  assert.equal(formatRoleHistory("AI Engineer"), null);
  assert.equal(formatRoleHistory("AI Engineer", []), null);
  assert.equal(formatRoleHistory("Frontend Team Lead", ["UI Developer"]), "promoted from UI Developer");
  assert.equal(
    formatRoleHistory("Software Developer", ["Intern", "Product Owner"]),
    "Intern → Product Owner → Software Developer",
  );
});
