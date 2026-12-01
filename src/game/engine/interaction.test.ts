import assert from "node:assert/strict";
import test from "node:test";

import {
  announcement,
  canOpen,
  closePanel,
  enterRange,
  idleInteraction,
  keepAnnounced,
  nearestInteractable,
  openPanel,
  promptVisible,
} from "./interaction.ts";

test("announcement names the stop and what E does, and is empty with nothing near", () => {
  assert.equal(announcement(undefined), "");
  assert.equal(announcement({ kind: "building", label: "Reyz" }), "Reyz. Press E to open.");
  assert.equal(announcement({ kind: "door", label: "Office" }), "Office. Press E to go through.");
  assert.equal(announcement({ kind: "radio", label: "Radio" }, false), "Radio. Press E to turn on.");
  assert.equal(announcement({ kind: "radio", label: "Radio" }, true), "Radio. Press E to turn off.");
});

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

test("a stop with a y is only in range while the player stands at that height, and wins over ground stops", () => {
  const roof = { id: "roof", centerX: 490, kind: "object", y: 150 };
  const withRoof = [...stops, roof];
  assert.equal(nearestInteractable(withRoof, 490, 40)?.id, "b");
  assert.equal(nearestInteractable(withRoof, 490, 40, 214)?.id, "b");
  assert.equal(nearestInteractable(withRoof, 490, 40, 150)?.id, "roof");
  assert.equal(nearestInteractable(withRoof, 470, 40, 150)?.id, "roof");
  // The roof stop alone is never found from the ground or the air.
  assert.equal(nearestInteractable([roof], 490, 40, 214), undefined);
  assert.equal(nearestInteractable([roof], 490, 40, null), undefined);
});

test("with a ground height, ground stops are only usable while standing on the ground", () => {
  const roof = { id: "roof", centerX: 490, kind: "object", y: 150 };
  const withRoof = [...stops, roof];
  assert.equal(nearestInteractable(withRoof, 450, 40, 214, 214)?.id, "a");
  // On the roof, out of range of the roof stop: nothing, not the ground stop below.
  assert.equal(nearestInteractable(withRoof, 440, 40, 150, 214), undefined);
  assert.equal(nearestInteractable(withRoof, 490, 40, 150, 214)?.id, "roof");
  // In the air: nothing.
  assert.equal(nearestInteractable(withRoof, 450, 40, null, 214), undefined);
});

test("keepAnnounced holds a stop through a jump and drops it when the player leaves its range", () => {
  const stop = { id: "reyz", centerX: 100 };
  const other = { id: "pile", centerX: 130 };
  // Reachable: announce it.
  assert.equal(keepAnnounced(undefined, stop, true, 100, 40), stop);
  // Airborne and nothing reachable: keep the last one while still in range.
  assert.equal(keepAnnounced(stop, undefined, false, 120, 40), stop);
  // Walked out of range in the air: cleared.
  assert.equal(keepAnnounced(stop, undefined, false, 150, 40), undefined);
  // Grounded and nothing reachable (stepped away, or a panel is open): cleared.
  assert.equal(keepAnnounced(stop, undefined, true, 100, 40), undefined);
  // A new reachable stop replaces the old one.
  assert.equal(keepAnnounced(stop, other, false, 120, 40), other);
});

test("E opens nothing while a scene change or the zoom runs, or behind the open desktop", () => {
  const idle = { transition: false, zooming: false, desktopOpen: false };
  assert.equal(canOpen(idle), true);
  assert.equal(canOpen({ ...idle, transition: true }), false);
  // A second tap in the frame the first one started the zoom must not start it again.
  assert.equal(canOpen({ ...idle, zooming: true }), false);
  // With reduced motion there is no zoom: the desktop is open at once, and must not be shown twice.
  assert.equal(canOpen({ ...idle, desktopOpen: true }), false);
});

test("a ground stop that lists other heights can also be used from them (the stage's deck and podium)", () => {
  const stage = [{ id: "talk", centerX: 500, kind: "object", alsoAt: [205, 184] }];
  assert.equal(nearestInteractable(stage, 510, 40, 214, 214)?.id, "talk");
  assert.equal(nearestInteractable(stage, 510, 40, 205, 214)?.id, "talk");
  assert.equal(nearestInteractable(stage, 510, 40, 184, 214)?.id, "talk");
  // Not from any other platform, and not in the air.
  assert.equal(nearestInteractable(stage, 510, 40, 150, 214), undefined);
  assert.equal(nearestInteractable(stage, 510, 40, null, 214), undefined);
});

test("a stop on a named platform counts only while the player stands on that platform, not a neighbour as high", () => {
  // Three roof teeth at one height, 26 px apart: a stop lies on the third.
  const note = { id: "note", centerX: 520, kind: "object", y: 150, platformId: "tooth-3" };
  assert.equal(nearestInteractable([note], 520, 40, 150, 214, "tooth-3")?.id, "note");
  assert.equal(nearestInteractable([note], 494, 40, 150, 214, "tooth-2"), undefined);
  assert.equal(nearestInteractable([note], 520, 40, null, 214, null), undefined);
  assert.equal(nearestInteractable([note], 520, 40, 214, 214, "ground"), undefined);
});
