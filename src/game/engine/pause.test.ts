import assert from "node:assert/strict";
import test from "node:test";
import { type FrameState, frameWork } from "./pause.ts";

const playing: FrameState = {
  panelOpen: false,
  desktopOpen: false,
  zooming: false,
  changingScene: false,
  atRest: true,
  stale: false,
};

test("with nothing open the game plays, moving or not", () => {
  assert.equal(frameWork(playing), "play");
  assert.equal(frameWork({ ...playing, atRest: false }), "play");
  assert.equal(frameWork({ ...playing, stale: true }), "play");
});

test("an open panel or the desktop idles the loop once the hero is at rest", () => {
  assert.equal(frameWork({ ...playing, panelOpen: true }), "idle");
  assert.equal(frameWork({ ...playing, desktopOpen: true }), "idle");
});

test("a hero still sliding or falling when the panel opened is played out first", () => {
  assert.equal(frameWork({ ...playing, panelOpen: true, atRest: false }), "play");
  assert.equal(frameWork({ ...playing, desktopOpen: true, atRest: false }), "play");
});

test("a stale picture is drawn once while paused, without physics", () => {
  assert.equal(frameWork({ ...playing, panelOpen: true, stale: true }), "redraw");
  assert.equal(frameWork({ ...playing, desktopOpen: true, stale: true }), "redraw");
});

test("the zoom and the iris always play", () => {
  assert.equal(frameWork({ ...playing, zooming: true }), "play");
  assert.equal(frameWork({ ...playing, desktopOpen: true, zooming: true }), "play");
  assert.equal(frameWork({ ...playing, changingScene: true }), "play");
  assert.equal(frameWork({ ...playing, panelOpen: true, changingScene: true }), "play");
});
