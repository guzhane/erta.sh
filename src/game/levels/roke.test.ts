import assert from "node:assert/strict";
import test from "node:test";
import { rokeMage } from "../../data/roke.ts";
import { radioMix } from "../audio/spatial.ts";
import { surfaceFor } from "../audio/surface.ts";
import { routeKey } from "../engine/keys.ts";
import { START_X, STOP_RANGE } from "./outside.ts";
import {
  LOOKFAR_BOAT_X,
  LOOKFAR_STOP_X,
  ROKE_MAGE_X,
  ROKE_PLAY_MAX,
  ROKE_PLAY_MIN,
  ROKE_SHORE_X,
  ROKE_START_X,
  ROKE_STOPS,
} from "./roke.ts";
import { arrivalX, LEVELS, startFromSearch } from "./scenes.ts";

test("Roke Knoll level geometry, arrival, and Lookfar return door are consistent", () => {
  assert.ok(ROKE_START_X >= ROKE_PLAY_MIN && ROKE_START_X <= ROKE_PLAY_MAX);
  assert.ok(ROKE_START_X - ROKE_MAGE_X > STOP_RANGE, "arrival on the right clears Sparrowhawk's bubble");
  assert.ok(LOOKFAR_STOP_X <= ROKE_SHORE_X && LOOKFAR_STOP_X >= ROKE_PLAY_MIN, "Lookfar stop stands on the left jetty");
  assert.ok(LOOKFAR_BOAT_X < LOOKFAR_STOP_X && LOOKFAR_BOAT_X > 16, "Lookfar sits inside the scene to the left");
  assert.ok(ROKE_MAGE_X - LOOKFAR_STOP_X >= STOP_RANGE, "Lookfar and Sparrowhawk do not overlap in range");

  const lookfar = ROKE_STOPS.find((stop) => stop.id === "lookfar");
  assert.ok(lookfar && lookfar.kind === "door");
  assert.equal(LEVELS.roke.doors[lookfar.id], "outside");
  assert.equal(arrivalX("roke", "outside"), START_X, "boarding Lookfar returns to the beginning signpost");
  assert.equal(arrivalX("outside", "roke"), ROKE_START_X);
});

test("startFromSearch supports ?at=roke and clamps ?x=", () => {
  assert.deepEqual(startFromSearch("?at=roke"), { scene: "roke", x: ROKE_START_X });
  assert.deepEqual(startFromSearch("?at=roke&x=150"), { scene: "roke", x: 150 });
  assert.deepEqual(startFromSearch("?at=roke&x=0"), { scene: "roke", x: ROKE_PLAY_MIN });
  assert.deepEqual(startFromSearch("?at=roke&x=999"), { scene: "roke", x: ROKE_PLAY_MAX });
});

test("Roke Knoll silences the street radio, swaps grass/wood footsteps, and allows Escape to leave", () => {
  assert.equal(radioMix("roke", ROKE_START_X, 258).gain, 0);
  assert.equal(surfaceFor("roke", "ground", ROKE_START_X), "forest");
  assert.equal(surfaceFor("roke", "ground", LOOKFAR_STOP_X), "wood");

  const esc = routeKey(
    {
      type: "down",
      key: "Escape",
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      defaultPrevented: false,
      interactiveTarget: false,
      textInput: false,
      held: false,
    },
    { desktopOpen: false, zooming: false, panelOpen: false, scene: "roke", transition: false },
  );
  assert.equal(esc.kind, "leave-office");
  assert.ok(rokeMage.lines.length >= 1);
});
