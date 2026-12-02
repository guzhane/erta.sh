import assert from "node:assert/strict";
import test from "node:test";
import { cat } from "../../data/secrets.ts";
import { markerHeight } from "../art/markers.ts";
import { promptSprite } from "../art/prompt.ts";
import { catAwake, catBox, catSpot } from "../art/secrets.ts";
import { catInteractable, nearestInteractable } from "../engine/interaction.ts";
import {
  COMPUTER,
  COMPUTER_SCREEN,
  COMPUTER_STAND_X,
  DESK_TOP,
  EXIT,
  EXIT_X,
  LIGHT_SWITCH,
  OFFICE_CAT_X,
  OFFICE_GROUND_Y,
  OFFICE_MUG,
  OFFICE_PLAY_MAX,
  OFFICE_PLAY_MIN,
  OFFICE_ROOM_H,
  OFFICE_START_X,
  OFFICE_STOPS,
  OFFICE_TREATS,
  OFFICE_WALL,
} from "./office.ts";
import { STOP_RANGE } from "./outside.ts";

const stop = (id: string) => {
  const found = OFFICE_STOPS.find((s) => s.id === id);
  assert.ok(found, id);
  return found;
};

test("the office stops stand where their furniture is drawn", () => {
  assert.equal(stop("exit").centerX, EXIT_X);
  // You use the computer from beside the chair, left of the desk, so the monitor stays in sight next to the hero:
  // his sprite (9 px each side of x) ends before the computer's case (14 px left of the screen's middle).
  assert.equal(stop("computer").centerX, COMPUTER_STAND_X);
  assert.equal(COMPUTER_STAND_X, COMPUTER.x - 26);
  assert.ok(COMPUTER_STAND_X + 9 < COMPUTER.x - 14, "the hero stands clear of the computer");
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
  // It floats over the monitor, not over the hero by the chair (nor into the lamp hanging over the chair).
  assert.equal(stop("computer").promptX, COMPUTER.x);
  const height = markerHeight(stop("computer"));
  assert.equal(height, COMPUTER.top);
  assert.equal(height, 33);
  assert.ok(height < OFFICE_ROOM_H);
});

test("you walk in between the door and the desk, in range of neither's prompt by accident", () => {
  assert.ok(OFFICE_START_X > EXIT_X && OFFICE_START_X < COMPUTER_STAND_X);
  for (const s of OFFICE_STOPS) {
    const limit = s.range ?? STOP_RANGE;
    assert.ok(Math.abs(s.centerX - OFFICE_START_X) >= limit, `${s.id}'s prompt shows as you walk in`);
  }
  assert.ok(COMPUTER_STAND_X - EXIT_X > STOP_RANGE, "the door and computer prompts never compete");
});

test("the light switch sits cleanly between the exit door and bay window, with its own zone", () => {
  const sw = stop("light-switch");
  assert.equal(sw.centerX, LIGHT_SWITCH.x);
  assert.equal(sw.kind, "switch");
  // Exit door frame ends at x=42; bay window frame starts at x=52.
  const left = LIGHT_SWITCH.x - Math.floor(LIGHT_SWITCH.w / 2);
  const right = left + LIGHT_SWITCH.w;
  assert.ok(left > 42 && right < 52, `light switch [${left}, ${right}] must sit clear between door (42) and window (52)`);
  assert.equal(markerHeight(sw), LIGHT_SWITCH.top + 3);
  assert.equal(
    nearestInteractable(OFFICE_STOPS, LIGHT_SWITCH.x, STOP_RANGE, OFFICE_GROUND_Y, OFFICE_GROUND_Y)?.id,
    "light-switch",
  );
  assert.equal(nearestInteractable(OFFICE_STOPS, EXIT_X, STOP_RANGE, OFFICE_GROUND_Y, OFFICE_GROUND_Y)?.id, "exit");
  assert.equal(nearestInteractable(OFFICE_STOPS, OFFICE_START_X, STOP_RANGE, OFFICE_GROUND_Y, OFFICE_GROUND_Y), undefined);
});

test("the exit prompt clears the EXIT sign over the door, not just the door", () => {
  // The sign hangs above the door frame; its top is the exit's full height.
  assert.equal(EXIT.top, EXIT.door.h + EXIT.sign.gap + EXIT.sign.h);
  assert.ok(EXIT.top > EXIT.door.h + EXIT.sign.h);
  assert.equal(markerHeight(stop("exit")), EXIT.top);
  // main.ts puts the pointer's tip 6 rows over the marker; the cap bobs up a row and has a one-row cream halo. All of
  // that stays under the ceiling, with a row of wall showing.
  const capTop = EXIT.top + 6 + promptSprite.grids[0].length - 1 + 1 + 1;
  assert.ok(capTop < OFFICE_ROOM_H - OFFICE_WALL, `the prompt reaches row ${capTop}, into the ceiling`);
});

test("Miso rests on the office floor between the desk and olive tree, never overlapping the computer prompt", () => {
  assert.equal(OFFICE_CAT_X, 180);
  assert.ok(OFFICE_CAT_X >= OFFICE_PLAY_MIN && OFFICE_CAT_X <= OFFICE_PLAY_MAX);
  assert.deepEqual(OFFICE_TREATS, []);

  const spot = catSpot();
  assert.deepEqual(spot, { x: OFFICE_CAT_X, y: OFFICE_GROUND_Y, platformId: "ground" });
  const box = catBox();
  // Desk right edge in art/office-interior.ts is 166; olive tree pot left edge is 193.
  assert.ok(box.left > 166 && box.right < 193, `cat box [${box.left}, ${box.right}] must sit clear between 166 and 193`);

  // Asleep on entry and everywhere inside the computer zone.
  assert.equal(catAwake({ x: OFFICE_START_X, supportId: "ground" }, spot), false);
  assert.equal(catAwake({ x: COMPUTER_STAND_X, supportId: "ground" }, spot), false);

  for (let x = OFFICE_PLAY_MIN; x <= OFFICE_PLAY_MAX; x++) {
    const inComputerZone = Math.abs(x - COMPUTER_STAND_X) < STOP_RANGE;
    const misoAwake = catAwake({ x, supportId: "ground" }, spot);
    const catStop = catInteractable(cat, spot, misoAwake);
    const nearest = nearestInteractable(
      catStop ? [...OFFICE_STOPS, catStop] : OFFICE_STOPS,
      x,
      STOP_RANGE,
      OFFICE_GROUND_Y,
      OFFICE_GROUND_Y,
      "ground",
    );

    assert.equal(inComputerZone && misoAwake, false, `computer and Miso overlap at x=${x}`);
    if (inComputerZone) assert.equal(nearest?.id, "computer", `expected computer at x=${x}`);
    if (misoAwake) assert.equal(nearest?.id, cat.id, `expected Miso at x=${x}`);
  }
});

test("OFFICE_MUG sits on the desk beside the computer, clear of the stand spot and Miso", () => {
  assert.deepEqual(OFFICE_MUG, {
    x: COMPUTER.x + 22,
    y: OFFICE_GROUND_Y,
    deskTop: OFFICE_GROUND_Y - DESK_TOP,
  });
  assert.equal(OFFICE_MUG.x - COMPUTER_STAND_X, 48);
  assert.equal(OFFICE_CAT_X - OFFICE_MUG.x, 22);
});
