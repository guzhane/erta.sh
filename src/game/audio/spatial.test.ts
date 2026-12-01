import assert from "node:assert/strict";
import test from "node:test";
import { RADIO_SPATIAL, radioMix } from "./spatial.ts";

test("standing near the radio outdoors gives full volume, full brightness and centered pan", () => {
  const mix = radioMix("outside", 258, 258);
  assert.equal(mix.gain, 1);
  assert.equal(mix.filterHz, RADIO_SPATIAL.nearFilterHz);
  assert.equal(mix.pan, 0);

  const withinNear = radioMix("outside", 258 + RADIO_SPATIAL.nearRadius, 258);
  assert.equal(withinNear.gain, 1);
  assert.equal(withinNear.filterHz, RADIO_SPATIAL.nearFilterHz);
});

test("walking away outdoors rolls off gain and brightness monotonically down to the distant floor", () => {
  const close = radioMix("outside", 320, 258);
  const mid = radioMix("outside", 700, 258);
  const far = radioMix("outside", 1500, 258);

  assert.ok(close.gain > mid.gain && mid.gain > far.gain);
  assert.ok(close.filterHz > mid.filterHz && mid.filterHz > far.filterHz);
  assert.equal(far.gain, RADIO_SPATIAL.minOutdoorGain);
  assert.equal(far.filterHz, RADIO_SPATIAL.farFilterHz);
});

test("outdoor stereo pan points toward the radio and clamps symmetrically", () => {
  // Player left of radio -> radio is to the right (positive pan).
  const leftOfRadio = radioMix("outside", 100, 258);
  assert.ok(leftOfRadio.pan > 0 && leftOfRadio.pan < RADIO_SPATIAL.maxOutdoorPan);

  // Player far right of radio -> radio is far left (negative clamped pan).
  const farRight = radioMix("outside", 1000, 258);
  assert.equal(farRight.pan, -RADIO_SPATIAL.maxOutdoorPan);
});

test("inside the office the radio is softly attenuated and muffled, panning subtly toward the window", () => {
  const byDoor = radioMix("office", 30, 258);
  const atDesk = radioMix("office", 140, 258);
  assert.equal(byDoor.gain, RADIO_SPATIAL.officeGain);
  assert.equal(byDoor.filterHz, RADIO_SPATIAL.officeFilterHz);
  assert.ok(byDoor.filterHz < RADIO_SPATIAL.farFilterHz);
  assert.ok(byDoor.pan > 0);
  assert.ok(atDesk.pan < 0);
  assert.ok(Math.abs(atDesk.pan) <= RADIO_SPATIAL.maxOfficePan);
});
