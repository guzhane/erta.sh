import assert from "node:assert/strict";
import test from "node:test";
import { numberParam } from "./params.ts";

test("numberParam reads a finite number and nothing else", () => {
  assert.equal(numberParam("?x=300", "x"), 300);
  assert.equal(numberParam("?a=1&x=-2.5", "x"), -2.5);
  assert.equal(numberParam("", "x"), null);
  assert.equal(numberParam("?x=", "x"), null);
  assert.equal(numberParam("?x=%20", "x"), null);
  assert.equal(numberParam("?x=abc", "x"), null);
  assert.equal(numberParam("?x=Infinity", "x"), null);
  assert.equal(numberParam("?y=3", "x"), null);
});
