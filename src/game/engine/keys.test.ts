import assert from "node:assert/strict";
import { test } from "node:test";
import { type KeyInput, type KeyState, routeKey } from "./keys.ts";

const down = (key: string, extra: Partial<KeyInput> = {}): KeyInput => ({
  type: "down",
  key,
  repeat: false,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  defaultPrevented: false,
  interactiveTarget: false,
  held: false,
  ...extra,
});
const up = (key: string, extra: Partial<KeyInput> = {}) => down(key, { type: "up", held: true, ...extra });
const state = (extra: Partial<KeyState> = {}): KeyState => ({
  desktopOpen: false,
  zooming: false,
  panelOpen: false,
  scene: "outside",
  transition: false,
  ...extra,
});

test("E and Enter interact; a repeat or an interactive target does not", () => {
  assert.equal(routeKey(down("e"), state()).kind, "interact");
  assert.equal(routeKey(down("E"), state()).kind, "interact");
  assert.equal(routeKey(down("Enter"), state()).kind, "interact");
  assert.equal(routeKey(down("e", { repeat: true }), state()).kind, "none");
  assert.equal(routeKey(down("Enter", { interactiveTarget: true }), state()).kind, "none");
});

test("Esc leaves the office, but does nothing on the street or while repeating", () => {
  assert.equal(routeKey(down("Escape"), state({ scene: "office" })).kind, "leave-office");
  assert.equal(routeKey(down("Escape"), state({ scene: "outside" })).kind, "none");
  assert.equal(routeKey(down("Escape", { repeat: true }), state({ scene: "office" })).kind, "none");
});

test("finding 1: an Esc the desktop already handled does not also leave the office", () => {
  assert.equal(routeKey(down("Escape", { defaultPrevented: true }), state({ scene: "office" })).kind, "none");
});

test("Esc goes to the panel while one is open, and the office is not left", () => {
  assert.equal(routeKey(down("Escape"), state({ scene: "office", panelOpen: true })).kind, "panel");
  assert.equal(routeKey(down("Tab"), state({ panelOpen: true })).kind, "panel");
});

test("game keys move; jump and drop are fresh presses only", () => {
  assert.deepEqual(routeKey(down("d"), state()), { kind: "move", down: true, jump: false, drop: false });
  assert.deepEqual(routeKey(down(" "), state()), { kind: "move", down: true, jump: true, drop: false });
  assert.deepEqual(routeKey(down("ArrowDown"), state()), { kind: "move", down: true, jump: false, drop: true });
  assert.deepEqual(routeKey(down("w", { repeat: true }), state()), { kind: "move", down: true, jump: false, drop: false });
  assert.deepEqual(routeKey(down("w", { held: true }), state()), { kind: "move", down: true, jump: false, drop: false });
  assert.equal(routeKey(down("x"), state()).kind, "none");
  assert.equal(routeKey(down("d", { interactiveTarget: true }), state()).kind, "none");
});

test("finding 3: nothing is taken while ctrl, meta or alt is held", () => {
  for (const mod of ["ctrlKey", "metaKey", "altKey"] as const) {
    for (const key of ["d", "a", "w", " ", "s", "e", "Enter", "ArrowLeft"]) {
      assert.equal(routeKey(down(key, { [mod]: true }), state()).kind, "none", `${mod}+${key}`);
    }
    assert.equal(routeKey(down("Escape", { [mod]: true }), state({ scene: "office" })).kind, "none");
  }
});

test("keys are ignored while the desktop is open or the zoom runs", () => {
  for (const s of [state({ desktopOpen: true, scene: "office" }), state({ zooming: true, scene: "office" })]) {
    for (const key of ["e", "Enter", "Escape", "d", " ", "w"]) {
      assert.equal(routeKey(down(key), s).kind, "none", key);
      assert.equal(routeKey(up(key), s).kind, "none", `up ${key}`);
    }
  }
});

test("finding 2: Space released on a desktop button is left to the browser", () => {
  assert.equal(routeKey(up(" "), state({ desktopOpen: true })).kind, "none");
  assert.equal(routeKey(up(" ", { held: false }), state()).kind, "none");
  assert.equal(routeKey(up(" ", { interactiveTarget: true }), state()).kind, "none");
});

test("releasing a held game key moves; behind a panel it does not", () => {
  assert.deepEqual(routeKey(up("d"), state()), { kind: "move", down: false, jump: false, drop: false });
  assert.equal(routeKey(up("d"), state({ panelOpen: true })).kind, "none");
  assert.equal(routeKey(up("x"), state()).kind, "none");
  // A key held when ctrl joined in can still be released.
  assert.equal(routeKey(up("d", { ctrlKey: true }), state()).kind, "move");
});

test("finding 5: during a scene change E, Esc, jump and drop do nothing, but keys still count as held", () => {
  const busy = state({ transition: true, scene: "office" });
  assert.equal(routeKey(down("e"), busy).kind, "none");
  assert.equal(routeKey(down("Enter"), busy).kind, "none");
  assert.equal(routeKey(down("Escape"), busy).kind, "none");
  assert.deepEqual(routeKey(down(" "), busy), { kind: "move", down: true, jump: false, drop: false });
  assert.deepEqual(routeKey(down("s"), busy), { kind: "move", down: true, jump: false, drop: false });
  assert.deepEqual(routeKey(down("d"), busy), { kind: "move", down: true, jump: false, drop: false });
});
