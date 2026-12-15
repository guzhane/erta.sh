import assert from "node:assert/strict";
import test from "node:test";
import { questNpcs } from "../../data/quests.ts";
import { cat } from "../../data/secrets.ts";
import { talks } from "../../data/talks.ts";
import { FISHERMAN_X, PIG_NPC_X, STAGEHAND_X } from "../art/npcs.ts";
import { catAwake, catSpot } from "../art/secrets.ts";
import { COMPUTER_STAND_X, OFFICE_GROUND_Y, OFFICE_START_X, OFFICE_STOPS } from "../levels/office.ts";
import { GROUND_Y, PLATFORMS, PLAY_MAX, RADIO_X, STOP_RANGE, STOPS, WANDERER_X } from "../levels/outside.ts";
import {
  announcement,
  canOpen,
  catInteractable,
  closePanel,
  enterRange,
  idleInteraction,
  keepAnnounced,
  type NpcStop,
  nearestInteractable,
  openPanel,
  promptVisible,
} from "./interaction.ts";

test("announcement names the stop and what E does, and is empty with nothing near", () => {
  assert.equal(announcement(undefined), "");
  assert.equal(announcement({ kind: "building", label: "Reyz" }), "Reyz. Press E to open.");
  assert.equal(announcement({ kind: "door", label: "Office" }), "Office. Press E to go through.");
  assert.equal(announcement({ kind: "office", label: "Office" }), "Office. Press E to go through.");
  assert.equal(announcement({ kind: "cat", label: "Miso" }), "Miso. Press E to talk.");
  assert.equal(announcement({ kind: "npc", label: questNpcs.fisherman.heading }), "Akyaka Fisherman. Press E to talk.");
  assert.equal(announcement({ kind: "radio", label: "Radio" }, false), "Radio. Press E to turn on.");
  assert.equal(announcement({ kind: "radio", label: "Radio" }, true), "Radio. Press E to turn off.");
  assert.equal(announcement({ kind: "switch", label: "Light switch" }, false, false), "Light switch. Press E to turn off.");
  assert.equal(announcement({ kind: "switch", label: "Light switch" }, false, true), "Light switch. Press E to turn on.");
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

test("catInteractable exposes Miso only while awake on the office floor, never when asleep or airborne", () => {
  const spot = catSpot();
  assert.ok(spot);

  assert.equal(catInteractable(cat, undefined, true), undefined);
  assert.equal(catInteractable(cat, spot, false), undefined);

  const pickAt = (x: number, y: number | null, supportId: string | null) => {
    const catStop = catInteractable(cat, spot, catAwake({ x, supportId }, spot));
    const stops = catStop ? [...OFFICE_STOPS, catStop] : OFFICE_STOPS;
    return nearestInteractable(stops, x, STOP_RANGE, y, OFFICE_GROUND_Y, supportId);
  };

  // Standing beside awake Miso on the office floor selects Miso.
  const awake = pickAt(spot.x - 20, OFFICE_GROUND_Y, spot.platformId);
  assert.equal(awake?.id, cat.id);
  assert.equal(awake?.kind, "cat");
  assert.equal(awake?.label, cat.heading);
  assert.equal(announcement(awake), "Miso. Press E to talk.");

  // Too far away on the office floor (asleep): not selected.
  assert.equal(pickAt(OFFICE_START_X, OFFICE_GROUND_Y, spot.platformId), undefined);

  // At the computer: computer wins, never Miso.
  assert.equal(pickAt(COMPUTER_STAND_X, OFFICE_GROUND_Y, "ground")?.id, "computer");

  // Airborne above the office floor: not selected.
  assert.equal(pickAt(spot.x, null, null), undefined);
});

test("outside quest NPC stops resolve cleanly at fisherman, stagehand, pig on pinlet-board, and warrior at PLAY_MAX", () => {
  const pinletBoard = PLATFORMS.find((platform) => platform.id === "pinlet-board");
  assert.ok(pinletBoard);

  const npcStops: NpcStop[] = [
    { id: "fisherman", centerX: FISHERMAN_X, kind: "npc", label: questNpcs.fisherman.heading },
    { id: "stagehand", centerX: STAGEHAND_X, kind: "npc", label: questNpcs.stagehand.heading },
    {
      id: "pig",
      centerX: 900,
      kind: "npc",
      label: questNpcs.pig.heading,
      y: pinletBoard.y,
      platformId: pinletBoard.id,
    },
    { id: "warrior", centerX: WANDERER_X, kind: "npc", label: questNpcs.warrior.heading },
  ];
  const outsideStops = [...STOPS, ...npcStops];
  const pick = (x: number, y: number | null, supportId: string | null) =>
    nearestInteractable(outsideStops, x, STOP_RANGE, y, GROUND_Y, supportId);

  // Standing at FISHERMAN_X (182) selects fisherman (clear of office, radio, and intro).
  assert.equal(FISHERMAN_X, 182);
  assert.equal(pick(FISHERMAN_X, GROUND_Y, "ground")?.id, "fisherman");
  assert.equal(pick(RADIO_X, GROUND_Y, "ground")?.id, "radio");
  assert.equal(pick(70, GROUND_Y, "ground")?.id, "office");
  assert.equal(pick(300, GROUND_Y, "ground"), undefined);

  // Standing at STAGEHAND_X (1096) selects stagehand (clear of pergamon and talks).
  assert.equal(STAGEHAND_X, 1096);
  assert.equal(pick(STAGEHAND_X, GROUND_Y, "ground")?.id, "stagehand");
  assert.equal(pick(1020, GROUND_Y, "ground")?.id, "pergamon");
  assert.equal(pick(1160, GROUND_Y, "ground")?.id, talks[0].id);
  const stagePodium = PLATFORMS.find((platform) => platform.id === "stage-podium");
  assert.ok(stagePodium);
  assert.equal(pick(stagePodium.x1 + 2, stagePodium.y, stagePodium.id)?.id, talks[0].id);

  // Standing on pinlet-board selects pig (NOT ground pinlet stop), across the board.
  assert.equal(pick(900, pinletBoard.y, "pinlet-board")?.id, "pig");
  assert.equal(pick(pinletBoard.x1, pinletBoard.y, "pinlet-board")?.id, "pig");
  assert.equal(pick(PIG_NPC_X, pinletBoard.y, "pinlet-board")?.id, "pig");
  // Standing on the ground below selects pinlet, not pig.
  assert.equal(pick(900, GROUND_Y, "ground")?.id, "pinlet");

  // Standing at PLAY_MAX selects warrior (not the bubble wanderer stop).
  const atWarrior = pick(PLAY_MAX, GROUND_Y, "ground");
  assert.equal(atWarrior?.id, "warrior");
  assert.equal(atWarrior?.kind, "npc");
  assert.equal(announcement(atWarrior), "Old warrior. Press E to talk.");
});
