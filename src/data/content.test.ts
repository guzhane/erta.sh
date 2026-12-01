import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { contactNote, privacyNote } from "./desk.ts";
import { intro } from "./intro.ts";
import { currentJob, jobs } from "./jobs.ts";
import { treatCounterLabel, treatCounterText, treatFoundAnnouncement } from "./labels.ts";
import { profile } from "./profile.ts";
import { projects } from "./projects.ts";
import { education } from "./resume.ts";
import { miso } from "./secrets.ts";
import { talks } from "./talks.ts";

test("work stops follow the walk: Yonelis, Atolye15, Reyz", () => {
  assert.deepEqual(
    jobs.map((job) => job.id),
    ["yonelis", "atolye15", "reyz"],
  );
});

test("the current job is the one still running, and the title, intro and descriptions follow it", () => {
  assert.equal(currentJob.id, "reyz");
  assert.equal(profile.title, currentJob.role);
  assert.equal(intro.lines[0], "I'm an AI Engineer at Reyz. I build web interfaces, design systems and AI tools.");
  assert.match(profile.descriptions.home, /^Oguzhan Ertas, AI Engineer in Istanbul\./);
  assert.match(
    profile.descriptions.resume,
    /^Resume of Oguzhan Ertas, AI Engineer at Reyz in Istanbul: experience at Reyz, Atölye15 and Yöneliş,/,
  );
});

test("projects are only Pinlet and Ember, and Ember has no link yet", () => {
  assert.deepEqual(
    projects.map((project) => project.id),
    ["pinlet", "ember"],
  );
  assert.equal(projects.find((project) => project.id === "ember")?.url, undefined);
  assert.equal(projects.find((project) => project.id === "pinlet")?.url, "https://pinlet.dev");
});

test("contact details use the erta.sh address and the guzhane handles", () => {
  assert.equal(profile.email, "oguzhan@erta.sh");
  assert.deepEqual(
    profile.links.map((link) => link.url),
    ["https://www.linkedin.com/in/guzhane", "https://github.com/guzhane"],
  );
});

test("every link is https", () => {
  const urls = [
    ...jobs.map((job) => job.url),
    ...projects.map((project) => project.url),
    ...talks.flatMap((talk) => talk.links.map((link) => link.url)),
  ].filter(Boolean);
  for (const url of urls) assert.match(url as string, /^https:\/\//);
});

test("the resume has education, and the CV file it links to exists in public/", () => {
  assert.ok(education.length > 0);
  const file = new URL(`../../public${profile.cv.href}`, import.meta.url);
  assert.ok(existsSync(file), `${profile.cv.href} is missing from public/`);
});

test("each page has its own meta description, short enough not to be cut off in search results", () => {
  const descriptions = Object.values(profile.descriptions);
  assert.equal(new Set(descriptions).size, descriptions.length);
  for (const description of descriptions) {
    assert.ok(description.length <= 155, `${description.length} characters: ${description}`);
    assert.notEqual(description, profile.summary);
  }
});

test("robots.txt points to the sitemap index on the site's own origin", () => {
  const robots = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8");
  assert.ok(robots.split("\n").includes(`Sitemap: ${profile.site}/sitemap-index.xml`));
});

test("treat counter text and screen-reader announcement format counts cleanly", () => {
  assert.equal(treatCounterLabel, "TREATS");
  assert.equal(treatCounterText(0), "TREATS 0");
  assert.equal(treatCounterText(1), "TREATS 1");
  assert.equal(treatCounterText(6), "TREATS 6");
  assert.equal(treatFoundAnnouncement(1, 6), "Found a cat treat. 1 of 6.");
  assert.equal(treatFoundAnnouncement(6, 6), "Found a cat treat. 6 of 6.");
});

test("desktop Contact and Privacy notes have headings and non-empty lines", () => {
  assert.ok(contactNote.heading.length > 0);
  assert.ok(contactNote.lines.length > 0);
  assert.equal(privacyNote.linkLabel, "Privacy");
  assert.equal(privacyNote.heading, "Privacy");
  assert.equal(privacyNote.lines.length, 3);
  for (const line of privacyNote.lines) assert.ok(line.trim().length > 0);
});

test("Miso copy includes Show me button label", () => {
  assert.equal(miso.showMe, "Show me");
});
