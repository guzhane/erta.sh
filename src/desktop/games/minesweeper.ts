export const MINES_COLS = 9;
export const MINES_ROWS = 9;
export const MINES_COUNT = 10;
export const MINES_MIN_SUBMIT_MS = 1_000;
export const MINES_MAX_SUBMIT_MS = 3_600_000;

export type MinesStatus = "idle" | "playing" | "won" | "lost";

export interface MineCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

export interface MinesState {
  cols: number;
  rows: number;
  mineCount: number;
  cells: MineCell[];
  minesPlaced: boolean;
  status: MinesStatus;
  revealedSafe: number;
  flagCount: number;
  detonatedIndex: number | null;
}

export interface MinesActionResult {
  state: MinesState;
  changed: boolean;
  hitMine: boolean;
  won: boolean;
}

function getNeighbors(index: number, cols: number, rows: number): number[] {
  const x = index % cols;
  const y = Math.floor(index / cols);
  const neighbors: number[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) {
        neighbors.push(ny * cols + nx);
      }
    }
  }
  return neighbors;
}

export function createMinesGame(cols = MINES_COLS, rows = MINES_ROWS, mineCount = MINES_COUNT): MinesState {
  const total = cols * rows;
  const cells: MineCell[] = Array.from({ length: total }, () => ({
    mine: false,
    revealed: false,
    flagged: false,
    adjacent: 0,
  }));
  return {
    cols,
    rows,
    mineCount,
    cells,
    minesPlaced: false,
    status: "idle",
    revealedSafe: 0,
    flagCount: 0,
    detonatedIndex: null,
  };
}

function placeMinesAndCompute(state: MinesState, firstIndex: number, rng: () => number = Math.random): MinesState {
  const { cols, rows, mineCount } = state;
  const total = cols * rows;
  const firstNeighbors = getNeighbors(firstIndex, cols, rows);

  // Exclude firstIndex and its 8 neighbors if possible
  const excluded = new Set<number>([firstIndex, ...firstNeighbors]);
  let candidates: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!excluded.has(i)) {
      candidates.push(i);
    }
  }

  // Fallback if not enough candidates (e.g. tiny boards)
  if (candidates.length < mineCount) {
    candidates = [];
    for (let i = 0; i < total; i++) {
      if (i !== firstIndex) {
        candidates.push(i);
      }
    }
  }

  // Fisher-Yates shuffle / random selection of mines
  const mineIndices = new Set<number>();
  while (mineIndices.size < mineCount && candidates.length > 0) {
    const rIndex = Math.floor(rng() * candidates.length);
    mineIndices.add(candidates[rIndex]);
    candidates.splice(rIndex, 1);
  }

  const newCells: MineCell[] = state.cells.map((cell, idx) => ({
    ...cell,
    mine: mineIndices.has(idx),
  }));

  // Compute adjacent
  for (let i = 0; i < total; i++) {
    if (newCells[i].mine) {
      newCells[i].adjacent = 0;
      continue;
    }
    const neighbors = getNeighbors(i, cols, rows);
    let count = 0;
    for (const n of neighbors) {
      if (newCells[n].mine) count++;
    }
    newCells[i].adjacent = count;
  }

  return {
    ...state,
    cells: newCells,
    minesPlaced: true,
    status: "playing",
  };
}

export function revealCell(state: MinesState, index: number, rng: () => number = Math.random): MinesActionResult {
  const total = state.cols * state.rows;
  if (index < 0 || index >= total || state.status === "won" || state.status === "lost") {
    return { state, changed: false, hitMine: false, won: false };
  }

  const cell = state.cells[index];
  if (cell.revealed || cell.flagged) {
    return { state, changed: false, hitMine: false, won: false };
  }

  let currentState = state;
  if (!currentState.minesPlaced) {
    currentState = placeMinesAndCompute(currentState, index, rng);
  }

  const targetCell = currentState.cells[index];
  if (targetCell.mine) {
    // Reveal all mines, set lost
    const newCells = currentState.cells.map((c) => ({
      ...c,
      revealed: c.revealed || c.mine,
    }));
    const lostState: MinesState = {
      ...currentState,
      cells: newCells,
      status: "lost",
      detonatedIndex: index,
    };
    return { state: lostState, changed: true, hitMine: true, won: false };
  }

  // Otherwise flood-fill BFS starting at index
  const newCells = currentState.cells.map((c) => ({ ...c }));
  const queue: number[] = [index];
  const visited = new Uint8Array(total);
  visited[index] = 1;

  let newlyRevealedSafe = 0;

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    if (!newCells[curr].revealed && !newCells[curr].flagged) {
      newCells[curr].revealed = true;
      if (!newCells[curr].mine) {
        newlyRevealedSafe++;
      }
    }

    if (newCells[curr].adjacent === 0) {
      const neighbors = getNeighbors(curr, currentState.cols, currentState.rows);
      for (const n of neighbors) {
        if (!visited[n] && !newCells[n].revealed && !newCells[n].flagged) {
          visited[n] = 1;
          queue.push(n);
        }
      }
    }
  }

  const newRevealedSafe = currentState.revealedSafe + newlyRevealedSafe;
  const totalSafe = currentState.cols * currentState.rows - currentState.mineCount;
  const won = newRevealedSafe === totalSafe;

  const finalStatus: MinesStatus = won ? "won" : currentState.status;
  let finalCells = newCells;
  let finalFlagCount = currentState.flagCount;

  if (won) {
    // Flag all unflagged mine cells
    finalCells = newCells.map((c) => ({
      ...c,
      flagged: c.mine ? true : c.flagged,
    }));
    finalFlagCount = currentState.mineCount;
  }

  const nextState: MinesState = {
    ...currentState,
    cells: finalCells,
    revealedSafe: newRevealedSafe,
    flagCount: finalFlagCount,
    status: finalStatus,
  };

  return {
    state: nextState,
    changed: true,
    hitMine: false,
    won,
  };
}

export function toggleFlag(state: MinesState, index: number): MinesActionResult {
  const total = state.cols * state.rows;
  if (index < 0 || index >= total || (state.status !== "idle" && state.status !== "playing")) {
    return { state, changed: false, hitMine: false, won: false };
  }

  const cell = state.cells[index];
  if (cell.revealed) {
    return { state, changed: false, hitMine: false, won: false };
  }

  const newFlagged = !cell.flagged;
  const newCells = state.cells.map((c, i) => (i === index ? { ...c, flagged: newFlagged } : c));
  const newFlagCount = state.flagCount + (newFlagged ? 1 : -1);

  const nextState: MinesState = {
    ...state,
    cells: newCells,
    flagCount: newFlagCount,
  };

  return {
    state: nextState,
    changed: true,
    hitMine: false,
    won: false,
  };
}

export function chordCell(state: MinesState, index: number, rng: () => number = Math.random): MinesActionResult {
  const total = state.cols * state.rows;
  if (index < 0 || index >= total || state.status !== "playing") {
    return { state, changed: false, hitMine: false, won: false };
  }

  const cell = state.cells[index];
  if (!cell.revealed || cell.adjacent <= 0) {
    return { state, changed: false, hitMine: false, won: false };
  }

  const neighbors = getNeighbors(index, state.cols, state.rows);
  let flaggedCount = 0;
  for (const n of neighbors) {
    if (state.cells[n].flagged) {
      flaggedCount++;
    }
  }

  if (flaggedCount !== cell.adjacent) {
    return { state, changed: false, hitMine: false, won: false };
  }

  // Reveal all unflagged unrevealed neighbors
  let currentState = state;
  let anyChanged = false;
  let hitMine = false;
  let won = false;

  for (const n of neighbors) {
    if (currentState.status !== "playing") break;
    const nc = currentState.cells[n];
    if (!nc.revealed && !nc.flagged) {
      const res = revealCell(currentState, n, rng);
      currentState = res.state;
      if (res.changed) anyChanged = true;
      if (res.hitMine) hitMine = true;
      if (res.won) won = true;
    }
  }

  return {
    state: currentState,
    changed: anyChanged,
    hitMine,
    won,
  };
}

export function clampMinesScoreMs(elapsedMs: number): number {
  return Math.min(MINES_MAX_SUBMIT_MS, Math.max(MINES_MIN_SUBMIT_MS, Math.round(elapsedMs)));
}

export function formatMinesTime(ms: number): string {
  const tenths = Math.round(Math.max(0, ms) / 100);
  if (tenths < 600) {
    return `${(tenths / 10).toFixed(1)}s`;
  }
  const mins = Math.floor(tenths / 600);
  const remSec = (tenths % 600) / 10;
  return `${mins}:${remSec.toFixed(1).padStart(4, "0")}`;
}
