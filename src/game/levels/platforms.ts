// Platforms for the street, built from the art's own geometry: every ledge comes from the function that sits next to
// the drawing code (buildingLedges, objectLedge, stageLedges, pileLedges), so moving the art moves the platforms.
// Pure (no DOM), so it can be tested; src/game/levels/outside.ts feeds it the stops' positions.

import { type BuildingId, buildingLedges, isBuildingId, type Ledge } from "../art/buildings.ts";
import { type Pile, pileLedges } from "../art/crates.ts";
import { isObjectId, type ObjectId, objectLedge } from "../art/objects.ts";
import { hiddenBoxLedge, officeLedges } from "../art/office.ts";
import { stageLedges } from "../art/stage.ts";
import type { Platform } from "../engine/physics.ts";

export type PlatformLayout = {
  officeX?: number;
  buildings: readonly { id: BuildingId; centerX: number }[];
  objects: readonly { id: ObjectId; centerX: number }[];
  stageX: number;
  piles: readonly Pile[];
};

const platform = (owner: string, ledge: Ledge): Platform => ({
  id: `${owner}-${ledge.name}`,
  x1: ledge.x1,
  x2: ledge.x2,
  y: ledge.y,
});

export function buildPlatforms(layout: PlatformLayout, groundY: number): Platform[] {
  return [
    ...(layout.officeX !== undefined
      ? [...officeLedges(layout.officeX, groundY).map((l) => platform("office", l)), platform("hidden", hiddenBoxLedge(groundY))]
      : []),
    ...layout.buildings.flatMap(({ id, centerX }) => buildingLedges(id, centerX, groundY).map((l) => platform(id, l))),
    ...layout.objects.map(({ id, centerX }) => platform(id, objectLedge(id, centerX, groundY))),
    ...stageLedges(layout.stageX, groundY).map((l) => platform("stage", l)),
    ...layout.piles.flatMap((pile) => pileLedges(pile, groundY).map((l) => platform(pile.id, l))),
  ];
}

/** Picks the buildings and objects out of a stop list by id. */
export function layoutFromStops(
  stops: readonly { id: string; centerX: number }[],
  stageX: number,
  piles: readonly Pile[],
): PlatformLayout {
  const office = stops.find((s) => s.id === "office");
  return {
    ...(office ? { officeX: office.centerX } : {}),
    buildings: stops.flatMap((s) => (isBuildingId(s.id) ? [{ id: s.id, centerX: s.centerX }] : [])),
    objects: stops.flatMap((s) => (isObjectId(s.id) ? [{ id: s.id, centerX: s.centerX }] : [])),
    stageX,
    piles,
  };
}
