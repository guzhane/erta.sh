export const SNAKE_COLS = 20;
export const SNAKE_ROWS = 16;

export type Point = { x: number; y: number };
export type Direction = "up" | "down" | "left" | "right";
export type SnakeStatus = "idle" | "running" | "paused" | "over" | "won";

export interface SnakeState {
  cols: number;
  rows: number;
  snake: Point[];
  dir: Direction;
  queue: Direction[];
  food: Point | null;
  score: number;
  status: SnakeStatus;
}

export interface SnakeStepResult {
  state: SnakeState;
  ate: boolean;
  died: boolean;
  won: boolean;
}

function getOppositeDirection(dir: Direction): Direction {
  switch (dir) {
    case "up":
      return "down";
    case "down":
      return "up";
    case "left":
      return "right";
    case "right":
      return "left";
  }
}

function isSamePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

function spawnFood(snake: Point[], cols: number, rows: number, rng: () => number = Math.random): Point | null {
  const freeCells: Point[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const pt = { x, y };
      if (!snake.some((s) => isSamePoint(s, pt))) {
        freeCells.push(pt);
      }
    }
  }
  if (freeCells.length === 0) return null;
  const index = Math.floor(rng() * freeCells.length);
  return freeCells[index];
}

export function createSnakeGame(rng: () => number = Math.random): SnakeState {
  const cols = SNAKE_COLS;
  const rows = SNAKE_ROWS;
  const centerY = Math.floor(rows / 2);
  const centerX = Math.floor(cols / 2);
  // 3-segment horizontal snake near center facing right (head at index 0)
  const snake: Point[] = [
    { x: centerX, y: centerY },
    { x: centerX - 1, y: centerY },
    { x: centerX - 2, y: centerY },
  ];
  const food = spawnFood(snake, cols, rows, rng);
  return {
    cols,
    rows,
    snake,
    dir: "right",
    queue: [],
    food,
    score: 0,
    status: "idle",
  };
}

export function startSnake(state: SnakeState): SnakeState {
  if (state.status === "idle" || state.status === "paused") {
    return { ...state, status: "running" };
  }
  return state;
}

export function togglePauseSnake(state: SnakeState): SnakeState {
  if (state.status === "running") {
    return { ...state, status: "paused" };
  }
  if (state.status === "paused") {
    return { ...state, status: "running" };
  }
  return state;
}

export function queueDirection(state: SnakeState, next: Direction): SnakeState {
  if (state.status === "over" || state.status === "won") {
    return state;
  }

  const lastDir = state.queue.length > 0 ? state.queue[state.queue.length - 1] : state.dir;

  if (next === lastDir) {
    return state.status === "idle" ? { ...state, status: "running" } : state;
  }

  if (next === getOppositeDirection(lastDir)) {
    if (state.status === "idle") {
      return {
        ...state,
        snake: [...state.snake].reverse(),
        dir: next,
        queue: [],
        status: "running",
      };
    }
    return state;
  }

  const newQueue = [...state.queue];
  if (newQueue.length >= 2) {
    return state;
  }
  newQueue.push(next);

  let newStatus = state.status;
  if (newStatus === "idle") {
    newStatus = "running";
  }

  return {
    ...state,
    queue: newQueue,
    status: newStatus,
  };
}

export function stepSnake(state: SnakeState, rng: () => number = Math.random): SnakeStepResult {
  if (state.status !== "running" || !state.food) {
    return { state, ate: false, died: false, won: false };
  }

  let currentDir = state.dir;
  let newQueue = state.queue;
  if (state.queue.length > 0) {
    currentDir = state.queue[0];
    newQueue = state.queue.slice(1);
  }

  const head = state.snake[0];
  const dx = currentDir === "left" ? -1 : currentDir === "right" ? 1 : 0;
  const dy = currentDir === "up" ? -1 : currentDir === "down" ? 1 : 0;
  const newHead: Point = { x: head.x + dx, y: head.y + dy };

  if (newHead.x < 0 || newHead.x >= state.cols || newHead.y < 0 || newHead.y >= state.rows) {
    const overState: SnakeState = {
      ...state,
      dir: currentDir,
      queue: newQueue,
      status: "over",
    };
    return { state: overState, ate: false, died: true, won: false };
  }

  const ate = isSamePoint(newHead, state.food);
  const bodyToCheck = ate ? state.snake : state.snake.slice(0, state.snake.length - 1);
  const selfCollision = bodyToCheck.some((segment) => isSamePoint(segment, newHead));

  if (selfCollision) {
    const overState: SnakeState = {
      ...state,
      dir: currentDir,
      queue: newQueue,
      status: "over",
    };
    return { state: overState, ate: false, died: true, won: false };
  }

  let newSnake: Point[];
  let newScore = state.score;
  let newFood: Point | null = state.food;
  let newStatus: SnakeStatus = state.status;

  if (ate) {
    newSnake = [newHead, ...state.snake];
    newScore += 1;
    newFood = spawnFood(newSnake, state.cols, state.rows, rng);
    if (!newFood) {
      newStatus = "won";
    }
  } else {
    newSnake = [newHead, ...state.snake.slice(0, state.snake.length - 1)];
  }

  const nextState: SnakeState = {
    ...state,
    snake: newSnake,
    dir: currentDir,
    queue: newQueue,
    food: newFood,
    score: newScore,
    status: newStatus,
  };

  return {
    state: nextState,
    ate,
    died: false,
    won: newStatus === "won",
  };
}

export function tickIntervalMs(score: number): number {
  return Math.max(70, 140 - score * 2);
}
