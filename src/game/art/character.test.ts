import assert from "node:assert/strict";
import test from "node:test";

import { jumpFall, jumpRise, palette } from "./character.ts";

test("jump poses stay on the eighteen by thirty three character grid", () => {
  for (const pose of [jumpRise, jumpFall]) {
    assert.equal(pose.length, 33);
    assert.equal(
      pose.every((row) => row.length === 18),
      true,
    );
  }
});

test("jump poses use only defined palette characters", () => {
  for (const pose of [jumpRise, jumpFall]) {
    for (const character of pose.join("")) {
      if (character !== ".") assert.ok(character in palette, `missing palette color for ${character}`);
    }
  }
});
