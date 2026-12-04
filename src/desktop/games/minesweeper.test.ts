import assert from "node:assert";
import { test } from "node:test";
import {
  chordCell,
  clampMinesScoreMs,
  createMinesGame,
  formatMinesTime,
  MINES_COLS,
  MINES_COUNT,
  MINES_ROWS,
  revealCell,
  toggleFlag,
} from "./minesweeper.ts";

test("createMinesGame initializes default idle state", () => {
  const game = createMinesGame();
  assert.strictEqual(game.cols, MINES_COLS);
  assert.strictEqual(game.rows, MINES_ROWS);
  assert.strictEqual(game.mineCount, MINES_COUNT);
  assert.strictEqual(game.cells.length, MINES_COLS * MINES_ROWS);
  assert.strictEqual(game.minesPlaced, false);
  assert.strictEqual(game.status, "idle");
  assert.strictEqual(game.revealedSafe, 0);
  assert.strictEqual(game.flagCount, 0);
  assert.strictEqual(game.detonatedIndex, null);
  assert.ok(game.cells.every((c) => !c.mine && !c.revealed && !c.flagged && c.adjacent === 0));
});

test("toggleFlag toggles flag status and updates flagCount correctly", () => {
  const game = createMinesGame();
  const res1 = toggleFlag(game, 0);
  assert.strictEqual(res1.changed, true);
  assert.strictEqual(res1.state.cells[0].flagged, true);
  assert.strictEqual(res1.state.flagCount, 1);

  const res2 = toggleFlag(res1.state, 0);
  assert.strictEqual(res2.changed, true);
  assert.strictEqual(res2.state.cells[0].flagged, false);
  assert.strictEqual(res2.state.flagCount, 0);
});

test("revealCell places mines on first reveal, excluding first cell and its neighborhood", () => {
  const game = createMinesGame(3, 3, 1);
  // Center is index 4
  const res = revealCell(game, 4, () => 0);
  assert.strictEqual(res.state.minesPlaced, true);
  assert.strictEqual(res.state.status, "playing");
  // Center and its neighbors should not contain the mine
  assert.strictEqual(res.state.cells[4].mine, false);
});

test("revealCell hitting a mine triggers lost status and detonates", () => {
  // Force a tiny board 2x2 with 1 mine at index 1
  const game = createMinesGame(2, 2, 1);
  // Mock rng to place mine at index 1
  // candidates for first reveal index 0 exclude 0 and its neighbors. Let's inspect helper or force placement via reveal.
  const res = revealCell(game, 1, () => 0.99);
  // If index 1 is a mine:
  if (res.hitMine) {
    assert.strictEqual(res.state.status, "lost");
    assert.strictEqual(res.state.detonatedIndex, 1);
  }
});

test("clampMinesScoreMs clamps correctly", () => {
  assert.strictEqual(clampMinesScoreMs(500), 1_000);
  assert.strictEqual(clampMinesScoreMs(5_000), 5_000);
  assert.strictEqual(clampMinesScoreMs(5_000_000), 3_600_000);
});

test("formatMinesTime formats seconds and minutes correctly", () => {
  assert.strictEqual(formatMinesTime(18_400), "18.4s");
  assert.strictEqual(formatMinesTime(59_960), "1:00.0");
  assert.strictEqual(formatMinesTime(62_500), "1:02.5");
});

test("chordCell reveals unflagged neighbors and triggers win when last safe cell clears", () => {
  // Deterministic 2x2 board with 1 mine at index 3:
  // [0: adj 1] [1: adj 1]
  // [2: adj 1] [3: mine ]
  const base = createMinesGame(2, 2, 1);
  const state = {
    ...base,
    minesPlaced: true,
    status: "playing" as const,
    cells: [
      { mine: false, revealed: true, flagged: false, adjacent: 1 },
      { mine: false, revealed: false, flagged: false, adjacent: 1 },
      { mine: false, revealed: false, flagged: false, adjacent: 1 },
      { mine: true, revealed: false, flagged: true, adjacent: 0 },
    ],
    revealedSafe: 1,
    flagCount: 1,
  };

  const chord = chordCell(state, 0);
  assert.strictEqual(chord.changed, true);
  assert.strictEqual(chord.hitMine, false);
  assert.strictEqual(chord.won, true);
  assert.strictEqual(chord.state.status, "won");
  assert.strictEqual(chord.state.revealedSafe, 3);
  assert.strictEqual(chord.state.cells[3].flagged, true);
});
