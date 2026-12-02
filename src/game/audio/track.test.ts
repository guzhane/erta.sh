import assert from "node:assert/strict";
import test from "node:test";
import { ELECTONE_TRACK, midiToHz, noteToHz } from "./track.ts";

test("midiToHz and noteToHz convert concert pitch, sharps and flats accurately", () => {
  assert.equal(midiToHz(69), 440);
  assert.equal(noteToHz("A4"), 440);
  assert.equal(noteToHz("a4"), 440);
  assert.equal(noteToHz("A5"), 880);
  assert.equal(noteToHz("A3"), 220);
  assert.ok(Math.abs(noteToHz("F#4") - noteToHz("Gb4")) < 1e-9);
  assert.ok(Math.abs(noteToHz("Bb3") - noteToHz("A#3")) < 1e-9);
  assert.throws(() => noteToHz("H4"));
  assert.throws(() => noteToHz("bad"));
});

test("ELECTONE_TRACK has valid bounds, durations and parseable pitches", () => {
  const { bpm, stepsPerBar, totalSteps, chords, bass, lead, rhythm } = ELECTONE_TRACK;
  assert.ok(bpm > 0 && stepsPerBar > 0);
  assert.equal(totalSteps % stepsPerBar, 0);
  assert.ok(chords.length > 0 && bass.length > 0 && lead.length > 0 && rhythm.length > 0);

  for (const chord of chords) {
    assert.ok(chord.step >= 0 && chord.step < totalSteps);
    assert.ok(chord.dur > 0);
    assert.ok(chord.notes.length >= 3);
    for (const note of chord.notes) assert.ok(noteToHz(note) > 20);
  }
  for (const b of bass) {
    assert.ok(b.step >= 0 && b.step < totalSteps);
    assert.ok(b.dur > 0);
    assert.ok(noteToHz(b.note) > 20);
  }
  for (const l of lead) {
    assert.ok(l.step >= 0 && l.step < totalSteps);
    assert.ok(l.dur > 0);
    assert.ok(noteToHz(l.note) > 20);
  }
  for (const r of rhythm) {
    assert.ok(r.offset >= 0 && r.offset < totalSteps);
    assert.ok(r.gain > 0 && r.gain <= 1);
  }
});
