export const RUNNER_W = 320;
export const RUNNER_H = 128;
export const GROUND_Y = 104;
export const PLAYER_X = 36;
export const PLAYER_W = 14;
export const PLAYER_H = 18;
export const GRAVITY = 1200;
export const JUMP_VELOCITY = -370;
export const BASE_SPEED = 175;
export const MAX_SPEED = 460;
export const SPEED_PER_POINT = 0.65;
export const JUMP_BUFFER_MS = 120;
export const MAX_RUNNER_SCORE = 99_999;

export type RunnerStatus = "idle" | "running" | "paused" | "over";
export type ObstacleKind = "crate" | "tall" | "bird";

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RunnerState {
  status: RunnerStatus;
  playerY: number;
  playerVy: number;
  onGround: boolean;
  jumpBufferMs: number;
  speed: number;
  distance: number;
  score: number;
  nextSpawnPx: number;
  nextObstacleId: number;
  obstacles: Obstacle[];
  animTime: number;
}

export interface RunnerStepResult {
  state: RunnerState;
  jumped: boolean;
  died: boolean;
  milestone: boolean;
}

export function createRunnerGame(): RunnerState {
  return {
    status: "idle",
    playerY: GROUND_Y - PLAYER_H,
    playerVy: 0,
    onGround: true,
    jumpBufferMs: 0,
    speed: BASE_SPEED,
    distance: 0,
    score: 0,
    nextSpawnPx: 140,
    nextObstacleId: 1,
    obstacles: [],
    animTime: 0,
  };
}

export function startRunner(state: RunnerState): RunnerState {
  if (state.status === "idle" || state.status === "paused") {
    return { ...state, status: "running" };
  }
  return state;
}

export function togglePauseRunner(state: RunnerState): RunnerState {
  if (state.status === "running") {
    return { ...state, status: "paused" };
  }
  if (state.status === "paused") {
    return { ...state, status: "running" };
  }
  return state;
}

export function triggerJump(state: RunnerState): RunnerState {
  if (state.status === "idle") {
    return {
      ...state,
      status: "running",
      playerVy: JUMP_VELOCITY,
      onGround: false,
      jumpBufferMs: 0,
    };
  }
  if (state.status === "running") {
    if (state.onGround) {
      return {
        ...state,
        playerVy: JUMP_VELOCITY,
        onGround: false,
        jumpBufferMs: 0,
      };
    } else {
      return {
        ...state,
        jumpBufferMs: JUMP_BUFFER_MS,
      };
    }
  }
  return state;
}

export function runnerSpeed(score: number): number {
  return Math.min(MAX_SPEED, BASE_SPEED + score * SPEED_PER_POINT);
}

export function stepRunner(state: RunnerState, dtMs: number, rng: () => number = Math.random): RunnerStepResult {
  if (state.status !== "running" || dtMs <= 0) {
    return { state, jumped: false, died: false, milestone: false };
  }

  const clampedMs = Math.min(50, dtMs);
  const dt = clampedMs / 1000;

  const animTime = state.animTime + clampedMs;
  const speed = runnerSpeed(state.score);
  const movePx = speed * dt;
  const distance = state.distance + movePx;
  const score = Math.min(MAX_RUNNER_SCORE, Math.floor(distance / 8));
  const milestone = score > 0 && Math.floor(score / 100) > Math.floor(state.score / 100);

  let jumpBufferMs = Math.max(0, state.jumpBufferMs - clampedMs);

  let playerVy = state.playerVy + GRAVITY * dt;
  let playerY = state.playerY + playerVy * dt;
  let onGround = state.onGround;
  let jumped = false;

  if (playerY >= GROUND_Y - PLAYER_H) {
    playerY = GROUND_Y - PLAYER_H;
    playerVy = 0;
    onGround = true;
    if (jumpBufferMs > 0) {
      playerVy = JUMP_VELOCITY;
      onGround = false;
      jumpBufferMs = 0;
      jumped = true;
    }
  }

  // Scroll obstacles and filter
  let nextSpawnPx = state.nextSpawnPx - movePx;
  const obstacles: Obstacle[] = [];
  for (const obs of state.obstacles) {
    const newX = obs.x - movePx;
    if (newX + obs.w >= -4) {
      obstacles.push({ ...obs, x: newX });
    }
  }

  let nextObstacleId = state.nextObstacleId;
  if (nextSpawnPx <= 0) {
    let kind: ObstacleKind = "crate";
    let w = 14;
    let h = 14;
    let y = GROUND_Y - 14;

    const r = rng();
    if (score >= 150 && r < 0.25) {
      kind = "bird";
      w = 16;
      h = 10;
      y = GROUND_Y - 26;
    } else if (rng() < 0.45) {
      kind = "tall";
      w = 12;
      h = 24;
      y = GROUND_Y - 24;
    }

    const x = RUNNER_W + 8;
    obstacles.push({
      id: nextObstacleId++,
      kind,
      x,
      y,
      w,
      h,
    });

    const minGap = Math.round(105 + speed * 0.42);
    const extra = Math.round(rng() * 85);
    nextSpawnPx = minGap + extra;
  }

  // AABB collision check (inset player by 2px, obstacle by 2px)
  const pLeft = PLAYER_X + 2;
  const pRight = PLAYER_X + PLAYER_W - 2;
  const pTop = playerY + 2;
  const pBottom = playerY + PLAYER_H - 2;

  let died = false;
  for (const obs of obstacles) {
    const oLeft = obs.x + 2;
    const oRight = obs.x + obs.w - 2;
    const oTop = obs.y + 2;
    const oBottom = obs.y + obs.h - 2;

    if (pRight > oLeft && pLeft < oRight && pBottom > oTop && pTop < oBottom) {
      died = true;
      break;
    }
  }

  const newStatus: RunnerStatus = died ? "over" : "running";

  const newState: RunnerState = {
    status: newStatus,
    playerY,
    playerVy,
    onGround,
    jumpBufferMs,
    speed,
    distance,
    score,
    nextSpawnPx,
    nextObstacleId,
    obstacles,
    animTime,
  };

  return {
    state: newState,
    jumped,
    died,
    milestone,
  };
}
