import assert from "node:assert/strict";
import test from "node:test";
import {
  createSnakeGame,
  queueDirection,
  SNAKE_COLS,
  SNAKE_ROWS,
  startSnake,
  stepSnake,
  tickIntervalMs,
  togglePauseSnake,
} from "./snake.ts";

test("initial state", () => {
  const game = createSnakeGame(() => 0);
  assert.equal(game.cols, SNAKE_COLS);
  assert.equal(game.rows, SNAKE_ROWS);
  assert.equal(game.snake.length, 3);
  assert.equal(game.dir, "right");
  assert.equal(game.score, 0);
  assert.equal(game.status, "idle");
  assert.notEqual(game.food, null);
});

test("direction queue and rapid turns", () => {
  let game = createSnakeGame();
  game = queueDirection(game, "up");
  assert.deepEqual(game.queue, ["up"]);
  assert.equal(game.status, "running");

  // Rapid second turn
  game = queueDirection(game, "left");
  assert.deepEqual(game.queue, ["up", "left"]);

  // Cap queue length at 2
  game = queueDirection(game, "down");
  assert.deepEqual(game.queue, ["up", "left"]);

  // 180 reversal rejection against last queued direction ("left")
  game = { ...game, queue: ["left"] };
  game = queueDirection(game, "right"); // right is opposite of left
  assert.deepEqual(game.queue, ["left"]);

  // Duplicate rejection
  game = queueDirection(game, "left");
  assert.deepEqual(game.queue, ["left"]);
});

test("pause and resume", () => {
  let game = createSnakeGame();
  game = startSnake(game);
  assert.equal(game.status, "running");

  game = togglePauseSnake(game);
  assert.equal(game.status, "paused");

  game = togglePauseSnake(game);
  assert.equal(game.status, "running");
});

test("eating food & growing", () => {
  let game = createSnakeGame();
  game = startSnake(game);
  // Place food directly in front of head
  const head = game.snake[0];
  game.food = { x: head.x + 1, y: head.y };

  const res = stepSnake(game);
  assert.equal(res.ate, true);
  assert.equal(res.died, false);
  assert.equal(res.state.score, 1);
  assert.equal(res.state.snake.length, 4);
});

test("vacating tail move allowed", () => {
  let game = createSnakeGame();
  game = startSnake(game);
  // Head at (5,5) moves left directly into tail at (4,5) as tail vacates.
  game.snake = [
    { x: 5, y: 5 },
    { x: 5, y: 6 },
    { x: 4, y: 6 },
    { x: 4, y: 5 },
  ];
  game.dir = "left";
  game.food = { x: 10, y: 10 };

  const res = stepSnake(game);
  assert.equal(res.died, false);
  assert.deepEqual(res.state.snake[0], { x: 4, y: 5 });
});

test("pressing current direction from idle starts the game", () => {
  const game = createSnakeGame(() => 0);
  const started = queueDirection(game, "right");
  assert.equal(started.status, "running");
  assert.deepEqual(started.queue, []);
});

test("wall collision", () => {
  let game = createSnakeGame();
  game = startSnake(game);
  // Place head at right wall
  game.snake[0] = { x: SNAKE_COLS - 1, y: 5 };
  game.dir = "right";
  game.food = { x: 0, y: 0 };

  const res = stepSnake(game);
  assert.equal(res.died, true);
  assert.equal(res.state.status, "over");
});

test("self collision", () => {
  let game = createSnakeGame();
  game = startSnake(game);
  // Make a compact configuration where head hits body
  game.snake = [
    { x: 5, y: 5 },
    { x: 5, y: 6 },
    { x: 4, y: 6 },
    { x: 4, y: 5 },
  ];
  game.dir = "down"; // moving down from (5,5) hits (5,6)
  game.food = { x: 0, y: 0 };

  const res = stepSnake(game);
  assert.equal(res.died, true);
  assert.equal(res.state.status, "over");
});

test("win state when board fills", () => {
  let game = createSnakeGame();
  game = startSnake(game);
  // Reduce board to 1x2 for quick fill testing
  game.cols = 1;
  game.rows = 2;
  game.snake = [{ x: 0, y: 1 }];
  game.dir = "up";
  game.food = { x: 0, y: 0 };

  const res = stepSnake(game);
  assert.equal(res.won, true);
  assert.equal(res.state.status, "won");
});

test("tick interval calculation", () => {
  assert.equal(tickIntervalMs(0), 140);
  assert.equal(tickIntervalMs(10), 120);
  assert.equal(tickIntervalMs(100), 70);
  assert.equal(tickIntervalMs(200), 70); // floored at 70
});
