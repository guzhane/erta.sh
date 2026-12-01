import assert from "node:assert/strict";
import test from "node:test";
import { OFFICE_STOPS } from "../levels/office.ts";
import { GROUND_Y, PLATFORMS, STOPS } from "../levels/outside.ts";
import { buildingSize, isBuildingId } from "./buildings.ts";
import { markerHeight } from "./markers.ts";
import { isObjectId, objectSize } from "./objects.ts";
import { OFFICE_BUILDING_H } from "./office.ts";
import { STAGE_H } from "./stage.ts";

const stop = (id: string) => {
  const found = [...STOPS, ...OFFICE_STOPS].find((s) => s.id === id);
  assert.ok(found, id);
  return found;
};

test("every street stop you open from the ground has art, so the prompt has a height to clear", () => {
  const ground = STOPS.filter((s) => s.kind !== "bubble" && s.y === undefined);
  assert.ok(ground.length >= 7);
  for (const s of ground) assert.ok(markerHeight(s) > 0, `${s.id} has no art`);
});

test("markerHeight is the height of the art drawn for the stop", () => {
  for (const s of STOPS) {
    if (isBuildingId(s.id)) assert.equal(markerHeight(s), buildingSize(s.id).h, s.id);
    if (isObjectId(s.id)) assert.equal(markerHeight(s), objectSize(s.id).h, s.id);
    if (s.content.type === "talk") assert.equal(markerHeight(s), STAGE_H, s.id);
  }
  assert.equal(markerHeight(stop("office")), OFFICE_BUILDING_H);
});

test("bubbles and the roof note have no marker of their own", () => {
  assert.equal(markerHeight(stop("intro")), 0);
  assert.equal(markerHeight(stop("roof-note")), 0);
  assert.equal(markerHeight(stop("exit")), 0);
});

test("nothing you can stand on reaches above its stop's height", () => {
  // The office front has no platforms; every other stop's are named after it (the stage's after "stage").
  for (const s of STOPS.filter((item) => item.kind === "building" || (item.kind === "object" && item.y === undefined))) {
    const owned = PLATFORMS.filter((p) => p.id.startsWith(`${isBuildingId(s.id) || isObjectId(s.id) ? s.id : "stage"}-`));
    assert.ok(owned.length > 0, `${s.id} has platforms`);
    for (const p of owned) assert.ok(GROUND_Y - p.y <= markerHeight(s), `${p.id} is above ${s.id}'s art`);
  }
});
