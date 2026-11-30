import assert from "node:assert/strict";
import test from "node:test";

import { closePanel, enterRange, idleInteraction, nearestInteractable, openPanel, promptVisible } from "./interaction.ts";

const stops = [
  { id: "intro", centerX: 300, kind: "bubble" },
  { id: "a", centerX: 450, kind: "building" },
  { id: "b", centerX: 500, kind: "object" },
];

test("nearestInteractable ignores bubbles and picks the closest stop in range", () => {
  assert.equal(nearestInteractable(stops, 300, 40), undefined);
  assert.equal(nearestInteractable(stops, 440, 40)?.id, "a");
  assert.equal(nearestInteractable(stops, 480, 40)?.id, "b");
  assert.equal(nearestInteractable(stops, 700, 40), undefined);
});

test("a prompt shows in range and opening needs one", () => {
  assert.equal(promptVisible(idleInteraction), false);
  assert.deepEqual(openPanel(idleInteraction), idleInteraction);
  const near = enterRange(idleInteraction, "a");
  assert.equal(promptVisible(near), true);
  const open = openPanel(near);
  assert.equal(open.open, "a");
  assert.equal(promptVisible(open), false);
});

test("opening twice or moving while open changes nothing", () => {
  const open = openPanel(enterRange(idleInteraction, "a"));
  assert.deepEqual(openPanel(open), open);
  assert.deepEqual(enterRange(open, null), open);
});

test("after closing the prompt returns and the same stop can be reopened", () => {
  const closed = closePanel(openPanel(enterRange(idleInteraction, "a")));
  assert.equal(closed.open, null);
  assert.equal(promptVisible(closed), true);
  assert.equal(openPanel(closed).open, "a");
  assert.equal(openPanel(enterRange(closed, "a")).open, "a");
});

test("leaving range after closing hides the prompt and blocks opening", () => {
  const closed = closePanel(openPanel(enterRange(idleInteraction, "a")));
  const away = enterRange(closed, null);
  assert.equal(promptVisible(away), false);
  assert.deepEqual(openPanel(away), away);
});

test("closing with nothing open does nothing", () => {
  const near = enterRange(idleInteraction, "a");
  assert.deepEqual(closePanel(near), near);
});
