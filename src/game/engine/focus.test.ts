import assert from "node:assert/strict";
import test from "node:test";
import { tabWrap } from "./focus.ts";

test("Tab wraps from the last item to the first, and is left alone in between", () => {
  assert.equal(tabWrap(3, 2, false, true), 0);
  assert.equal(tabWrap(3, 0, false, true), null);
  assert.equal(tabWrap(3, 1, false, true), null);
});

test("Shift+Tab wraps from the first item to the last, and is left alone after it", () => {
  assert.equal(tabWrap(3, 0, true, true), 2);
  assert.equal(tabWrap(3, 1, true, true), null);
  assert.equal(tabWrap(3, 2, true, true), null);
});

test("from the dialog's heading (inside, but not an item) Tab goes on by itself and Shift+Tab goes to the last item", () => {
  assert.equal(tabWrap(3, -1, false, true), null);
  assert.equal(tabWrap(3, -1, true, true), 2);
});

test("with focus outside the dialog, Tab enters at the first item and Shift+Tab at the last", () => {
  assert.equal(tabWrap(3, -1, false, false), 0);
  assert.equal(tabWrap(3, -1, true, false), 2);
});

test("a dialog with one item or none keeps Tab where it is", () => {
  assert.equal(tabWrap(1, 0, false, true), 0);
  assert.equal(tabWrap(1, 0, true, true), 0);
  // Nothing to focus: the key is still taken, so focus cannot leave.
  assert.equal(tabWrap(0, -1, false, true), 0);
  assert.equal(tabWrap(0, -1, true, true), 0);
});
