import assert from "node:assert/strict";
import test from "node:test";
import { buildRhythmSchedule, DEFAULT_SYNTH_CONFIG, groupByStep, mergeSynthConfig, stepDurationSeconds } from "./synth-config.ts";

test("mergeSynthConfig preserves defaults and applies deep partial overrides without mutation", () => {
  const custom = mergeSynthConfig({
    lead: {
      glide: 0.08,
      drawbars: { octave: 0.5 },
    },
    fx: {
      reverbMix: 0.5,
    },
  });

  assert.equal(custom.lead.glide, 0.08);
  assert.equal(custom.lead.drawbars.octave, 0.5);
  assert.equal(custom.lead.drawbars.fundamental, DEFAULT_SYNTH_CONFIG.lead.drawbars.fundamental);
  assert.equal(custom.lead.filterHz, DEFAULT_SYNTH_CONFIG.lead.filterHz);
  assert.equal(custom.pad.gain, DEFAULT_SYNTH_CONFIG.pad.gain);
  assert.equal(custom.fx.reverbMix, 0.5);
  assert.equal(custom.fx.echoMix, DEFAULT_SYNTH_CONFIG.fx.echoMix);
  assert.equal(DEFAULT_SYNTH_CONFIG.lead.glide, 0.04);
});

test("stepDurationSeconds supports eighth, sixteenth and explicit beat subdivisions", () => {
  // 120 BPM, 8 steps/bar (eighth notes -> 2 steps/beat) => 0.25 s/step
  assert.equal(stepDurationSeconds(120, 8), 0.25);
  // 120 BPM, 16 steps/bar (sixteenth notes -> 4 steps/beat) => 0.125 s/step
  assert.equal(stepDurationSeconds(120, 16), 0.125);
  // Explicit triplet grid (3 steps/beat at 100 BPM) => 0.2 s/step
  assert.ok(Math.abs(stepDurationSeconds(100, 12, 3) - 0.2) < 1e-12);
});

test("buildRhythmSchedule switches cleanly between per-bar loops and song-wide offsets", () => {
  const barHits = [
    { offset: 0, kind: "brush" as const, gain: 0.5 },
    { offset: 4, kind: "rim" as const, gain: 0.4 },
    { offset: 4, kind: "brush" as const, gain: 0.3 },
  ];
  const barSched = buildRhythmSchedule(barHits, 8, 64);
  assert.equal(barSched.mode, "bar");
  assert.equal(barSched.byStep.get(0)?.length, 1);
  assert.equal(barSched.byStep.get(4)?.length, 2);

  const songHits = [
    { offset: 0, kind: "brush" as const, gain: 0.2 },
    { offset: 12, kind: "rim" as const, gain: 0.3 },
    { offset: 24, kind: "brush" as const, gain: 0.2 },
  ];
  const songSched = buildRhythmSchedule(songHits, 8, 64);
  assert.equal(songSched.mode, "song");
  assert.equal(songSched.byStep.get(0)?.length, 1);
  assert.equal(songSched.byStep.get(12)?.length, 1);
  assert.equal(songSched.byStep.get(24)?.length, 1);
});

test("groupByStep retains multiple simultaneous events on the same step", () => {
  const grouped = groupByStep([
    { step: 0, note: "E4" },
    { step: 0, note: "B4" },
    { step: 4, note: "G4" },
  ]);
  assert.deepEqual(
    grouped.get(0)?.map((e) => e.note),
    ["E4", "B4"],
  );
  assert.deepEqual(
    grouped.get(4)?.map((e) => e.note),
    ["G4"],
  );
});
