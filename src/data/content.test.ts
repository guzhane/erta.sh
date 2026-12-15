import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { OFFICE_TREATS } from "../game/levels/office.ts";
import { TREATS } from "../game/levels/outside.ts";
import { SKY_TREATS } from "../game/levels/sky.ts";
import { TREAT_COUNT } from "../game/treats.ts";
import { contactNote, privacyNote } from "./desk.ts";
import { wanderer } from "./forest.ts";
import { intro } from "./intro.ts";
import { currentJob, jobs } from "./jobs.ts";
import { treatCounterLabel, treatCounterText, treatFoundAnnouncement } from "./labels.ts";
import { profile } from "./profile.ts";
import { projects } from "./projects.ts";
import { QUEST_TREAT_IDS, questAnnouncements, questNpcs, RECRUITER_QUESTIONS } from "./quests.ts";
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
  assert.match(profile.descriptions.plain, /^Oguzhan Ertas, AI Engineer in Istanbul\./);
});

test("projects are Pinlet and Pergamon, and both link to their sites", () => {
  assert.deepEqual(
    projects.map((project) => project.id),
    ["pinlet", "pergamon"],
  );
  assert.equal(projects.find((project) => project.id === "pergamon")?.url, "https://github.com/guzhane/pergamon");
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

test("robots.txt points to the sitemap index on the site's own origin and disallows /api/", () => {
  const lines = readFileSync(new URL("../../public/robots.txt", import.meta.url), "utf8").split("\n");
  assert.ok(lines.includes(`Sitemap: ${profile.site}/sitemap-index.xml`));
  assert.ok(lines.includes("Disallow: /api/"));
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
  assert.equal(privacyNote.lines.length, 4);
  for (const line of privacyNote.lines) assert.ok(line.trim().length > 0);
});

test("Miso copy includes Show me button label and non-empty starter suggestions within maxLength", () => {
  assert.equal(miso.showMe, "Show me");
  assert.ok(miso.suggestionsLabel.trim().length > 0);
  assert.ok(miso.suggestions.length >= 2);
  for (const prompt of miso.suggestions) {
    assert.ok(prompt.trim().length > 0);
    assert.ok(prompt.length <= miso.maxLength);
  }
});

test("quest NPCs, recruiter questions, announcements, and forest warrior copy are complete and non-empty", () => {
  assert.equal(wanderer.heading, "Old warrior");
  assert.ok(wanderer.lines.length >= 2);
  for (const line of wanderer.lines) {
    assert.ok(line.trim().length > 0);
    assert.doesNotMatch(line, /\bpress e\b/i);
  }

  assert.ok(RECRUITER_QUESTIONS.length >= 3);
  for (const question of RECRUITER_QUESTIONS) {
    assert.ok(question.prompt.trim().length > 0);
    assert.equal(question.choices.length, 3);
    assert.ok(question.wrongHint.trim().length > 0);
    for (const choice of question.choices) assert.ok(choice.trim().length > 0);
  }

  assert.ok(questAnnouncements.warriorShortcut.trim().length > 0);
  const singleReward = questAnnouncements.treatReward("Flying Pig", 1);
  const multiReward = questAnnouncements.treatReward("Stagehand", 3);
  assert.match(singleReward, /Flying Pig/);
  assert.match(singleReward, /\b1 treat\b/);
  assert.match(multiReward, /Stagehand/);
  assert.match(multiReward, /\b3 treats\b/);

  const npcList = Object.values(questNpcs);
  assert.equal(npcList.length, 5);
  const treatIds = npcList.flatMap((npc) => ("treatId" in npc ? [npc.treatId] : []));
  assert.deepEqual([...treatIds].sort(), [...QUEST_TREAT_IDS].sort());
  for (const npc of npcList) {
    assert.ok(npc.heading.trim().length > 0);
    for (const [key, value] of Object.entries(npc)) {
      if (Array.isArray(value)) {
        assert.ok(value.length > 0, `${npc.id}.${key} must not be empty`);
        for (const line of value) {
          assert.equal(typeof line, "string");
          assert.ok(line.trim().length > 0, `${npc.id}.${key} contains a blank line`);
        }
      }
    }
  }
});

test("world treats and quest treat IDs combine to TREAT_COUNT unique entries with zero overlap", () => {
  const worldIds = [...TREATS.map((t) => t.id), ...OFFICE_TREATS.map((t) => t.id), ...SKY_TREATS.map((t) => t.id)];
  const combined = [...worldIds, ...QUEST_TREAT_IDS];
  assert.equal(QUEST_TREAT_IDS.length, 3);
  assert.equal(combined.length, TREAT_COUNT);
  assert.equal(new Set(combined).size, TREAT_COUNT);
  for (const id of QUEST_TREAT_IDS) {
    assert.equal(worldIds.includes(id), false, `${id} must not overlap world treats`);
  }
});
