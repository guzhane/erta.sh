// Picks the art for a street stop (a building, an object, the stage or the office front) and says how tall it is,
// so the level only has to know the stop.

import { COMPUTER, EXIT, LIGHT_SWITCH } from "../levels/office.ts";
import type { Stop } from "../levels/outside.ts";
import { buildingSize, drawBuilding, isBuildingId } from "./buildings.ts";
import { drawObject, isObjectId, objectSize } from "./objects.ts";
import { drawOffice, OFFICE_BUILDING_H } from "./office.ts";
import { RADIO_H } from "./radio.ts";
import { LOOKFAR_PROMPT_H } from "./roke.ts";
import { drawStage, STAGE_H } from "./stage.ts";

/** Height of the stop's art above the ground, so the prompt can sit above it. */
export function markerHeight(stop: Stop): number {
  if (stop.kind === "building" && isBuildingId(stop.id)) return buildingSize(stop.id).h;
  if (stop.kind === "object" && isObjectId(stop.id)) return objectSize(stop.id).h;
  if (stop.content.type === "talk") return STAGE_H;
  if (stop.kind === "door" && stop.id === "office") return OFFICE_BUILDING_H;
  if (stop.kind === "door" && stop.id === "lookfar") return LOOKFAR_PROMPT_H;
  if (stop.kind === "radio") return RADIO_H;
  // The office computer: the top of its monitor, so the prompt floats above it.
  if (stop.id === "computer") return COMPUTER.top;
  // The office exit: the top of the EXIT sign over the door.
  if (stop.id === "exit") return EXIT.top;
  // The office light switch: just above the switch plate and the 31-row hero's head.
  if (stop.id === "light-switch") return LIGHT_SWITCH.top + 3;
  return 0;
}

// x is the stop's screen x, groundY the screen y of the ground line. A stop with no art of its own draws nothing
// (markers.test.ts checks that every street stop has some).
export function drawMarker(ctx: CanvasRenderingContext2D, stop: Stop, x: number, groundY: number) {
  // Bubbles have no marker (the signpost is the intro), radio is drawn per-frame so notes animate,
  // and stops on a platform are drawn by their own art.
  if (stop.kind === "bubble" || stop.kind === "radio" || stop.y !== undefined) return;
  if (stop.kind === "building" && isBuildingId(stop.id)) {
    drawBuilding(ctx, stop.id, Math.round(x), Math.round(groundY));
    return;
  }
  if (stop.content.type === "talk") {
    drawStage(ctx, Math.round(x), Math.round(groundY), stop.label);
    return;
  }
  if (stop.kind === "object" && isObjectId(stop.id)) {
    drawObject(ctx, stop.id, Math.round(x), Math.round(groundY));
    return;
  }
  if (stop.kind === "door") drawOffice(ctx, Math.round(x), Math.round(groundY), stop.label);
}
