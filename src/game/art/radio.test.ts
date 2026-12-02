import assert from "node:assert/strict";
import test from "node:test";
import { radioNotes } from "./radio.ts";

test("radioNotes returns nothing while the radio is off", () => {
  assert.deepEqual(radioNotes(0, false, false), []);
  assert.deepEqual(radioNotes(1.5, false, true), []);
});

test("radioNotes returns a single static whole-pixel note with reduced motion", () => {
  const a = radioNotes(0, true, true);
  const b = radioNotes(1.7, true, true);
  assert.equal(a.length, 1);
  assert.deepEqual(a, b);
  assert.ok(Number.isInteger(a[0].dx) && Number.isInteger(a[0].dy));
});

test("radioNotes animates two rising notes at whole-pixel positions", () => {
  const notes = radioNotes(0.6, true, false);
  assert.equal(notes.length, 2);
  for (const note of notes) {
    assert.ok(Number.isInteger(note.dx) && Number.isInteger(note.dy));
    assert.ok(note.dy <= -28 && note.dy >= -43, `dy ${note.dy} stays clear below prompt`);
  }
  assert.notDeepEqual(radioNotes(0, true, false), radioNotes(0.8, true, false));
});
