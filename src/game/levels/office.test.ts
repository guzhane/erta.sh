import assert from "node:assert/strict";
import test from "node:test";
import { markerHeight } from "../art/markers.ts";
import {
  COMPUTER,
  COMPUTER_SCREEN,
  DESK_TOP,
  EXIT_X,
  OFFICE_PLAY_MAX,
  OFFICE_PLAY_MIN,
  OFFICE_ROOM_H,
  OFFICE_START_X,
  OFFICE_STOPS,
} from "./office.ts";
import { STOP_RANGE } from "./outside.ts";

const stop = (id: string) => {
  const found = OFFICE_STOPS.find((s) => s.id === id);
  assert.ok(found, id);
  return found;
};

test("the office stops stand where their furniture is drawn", () => {
  assert.equal(stop("exit").centerX, EXIT_X);
  assert.equal(stop("computer").centerX, COMPUTER.x);
  for (const s of OFFICE_STOPS) assert.ok(s.centerX >= OFFICE_PLAY_MIN && s.centerX <= OFFICE_PLAY_MAX, `${s.id} is walkable`);
});

test("the zoom goes into the middle of the computer's glass", () => {
  // The numbers the room was drawn with: the glass is 12 wide and 8 tall, centred on x 136, 26 rows above the floor.
  assert.deepEqual(COMPUTER_SCREEN, { x: 136, above: 26, size: 12 });
  const { glass } = COMPUTER;
  assert.equal(COMPUTER_SCREEN.above, glass.top - glass.h / 2);
  assert.ok(Number.isInteger(COMPUTER_SCREEN.above) && Number.isInteger(COMPUTER.x - glass.w / 2), "whole pixels");
  assert.ok(glass.top < COMPUTER.top && glass.top - glass.h > DESK_TOP, "the glass is inside the monitor, above the desk");
});

test("the prompt clears the monitor and stays under the ceiling", () => {
  const height = markerHeight(stop("computer"));
  assert.equal(height, COMPUTER.top);
  assert.equal(height, 33);
  assert.ok(height < OFFICE_ROOM_H);
});

test("you walk in between the door and the desk, in range of neither's prompt by accident", () => {
  assert.ok(OFFICE_START_X > EXIT_X && OFFICE_START_X < COMPUTER.x);
  assert.ok(COMPUTER.x - EXIT_X > STOP_RANGE, "the two prompts never compete");
});
