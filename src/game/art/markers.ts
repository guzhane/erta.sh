// Placeholder markers for stops: a post with a small board showing the stop's label. Real buildings and
// objects replace these one kind at a time (see MARKERS); the level only knows the stop's kind.

import type { Stop, StopKind } from "../levels/outside.ts";
import { CREAM, INK } from "../render/palette.ts";
import { drawText, pixelLabel, textWidth } from "../render/pixel-font.ts";
import { buildingSize, drawBuilding, isBuildingId } from "./buildings.ts";
import { drawObject, isObjectId, objectSize } from "./objects.ts";
import { drawOffice, OFFICE_BUILDING_H } from "./office.ts";
import { drawStage, STAGE_H } from "./stage.ts";

// Rows from the floor to the top of the office computer's monitor.
const OFFICE_COMPUTER_H = 33;

type Marker = (ctx: CanvasRenderingContext2D, x: number, groundY: number, label: string) => void;

function plaque(ctx: CanvasRenderingContext2D, cx: number, y: number, label: string) {
  const text = pixelLabel(label);
  const w = textWidth(text) + 6;
  const x = Math.round(cx - w / 2);
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, 9);
  ctx.fillStyle = CREAM;
  ctx.fillRect(x + 1, y + 1, w - 2, 7);
  drawText(ctx, text, x + 3, y + 2, INK);
}

function post(ctx: CanvasRenderingContext2D, x: number, groundY: number, height: number) {
  ctx.fillStyle = INK;
  ctx.fillRect(x - 1, groundY - height, 3, height);
  ctx.fillRect(x - 3, groundY - 2, 7, 2);
}

const signPost: Marker = (ctx, x, groundY, label) => {
  post(ctx, x, groundY, 26);
  plaque(ctx, x, groundY - 36, label);
};

// A building marker: two posts and a plank roof over the board.
const frame: Marker = (ctx, x, groundY, label) => {
  post(ctx, x - 14, groundY, 30);
  post(ctx, x + 14, groundY, 30);
  ctx.fillStyle = INK;
  ctx.fillRect(x - 18, groundY - 32, 37, 3);
  plaque(ctx, x, groundY - 24, label);
};

export const MARKERS: Record<Exclude<StopKind, "bubble">, Marker> = {
  building: frame,
  object: signPost,
  door: drawOffice,
};

/** Height of the stop's art above the ground, so the prompt can sit above it. */
export function markerHeight(stop: Stop): number {
  if (stop.kind === "building" && isBuildingId(stop.id)) return buildingSize(stop.id).h;
  if (stop.kind === "object" && isObjectId(stop.id)) return objectSize(stop.id).h;
  if (stop.content.type === "talk") return STAGE_H;
  if (stop.kind === "door" && stop.id === "office") return OFFICE_BUILDING_H;
  // The office computer: the top of its monitor (art/office-interior.ts), so the prompt floats above it.
  if (stop.id === "computer") return OFFICE_COMPUTER_H;
  return 0;
}

// x is the stop's screen x, groundY the screen y of the ground line. The intro stop has no marker (the signpost is it).
export function drawMarker(ctx: CanvasRenderingContext2D, stop: Stop, x: number, groundY: number) {
  // Bubbles have no marker (the signpost is the intro); stops on a platform are drawn by their own art.
  if (stop.kind === "bubble" || stop.y !== undefined) return;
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
  MARKERS[stop.kind](ctx, Math.round(x), Math.round(groundY), stop.label);
}
