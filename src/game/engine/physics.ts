import type { Direction } from "./movement.ts";

export type Platform = {
  id: string;
  x1: number;
  x2: number;
  y: number;
};

export type PlayerState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  supportId: string | null;
  coyoteRemaining: number;
  jumpBufferRemaining: number;
  dropRemaining: number;
  jumpCutApplied: boolean;
};

export type PhysicsInput = {
  horizontal: Direction;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dropPressed: boolean;
};

export const DEFAULT_PHYSICS = {
  groundY: 214,
  maxSpeed: 90,
  groundAcceleration: 520,
  groundDeceleration: 700,
  airAcceleration: 300,
  gravity: 360,
  jumpVelocity: -165,
  maxFallSpeed: 220,
  coyoteTime: 0.1,
  jumpBufferTime: 0.12,
  dropTime: 0.16,
  footHalfWidth: 3,
} as const;

export function createPlayer(x: number, groundY: number): PlayerState {
  return {
    x,
    y: groundY,
    vx: 0,
    vy: 0,
    grounded: true,
    supportId: "ground",
    coyoteRemaining: DEFAULT_PHYSICS.coyoteTime,
    jumpBufferRemaining: 0,
    dropRemaining: 0,
    jumpCutApplied: false,
  };
}

function moveToward(value: number, target: number, amount: number): number {
  if (value < target) return Math.min(target, value + amount);
  if (value > target) return Math.max(target, value - amount);
  return value;
}

export function stepPlayer(
  state: PlayerState,
  input: PhysicsInput,
  deltaSeconds: number,
  _platforms: readonly Platform[],
  worldWidth: number,
): PlayerState {
  const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
  let grounded = state.grounded;
  let supportId = state.supportId;
  let coyoteRemaining = grounded ? DEFAULT_PHYSICS.coyoteTime : Math.max(0, state.coyoteRemaining - dt);
  let jumpBufferRemaining = input.jumpPressed ? DEFAULT_PHYSICS.jumpBufferTime : Math.max(0, state.jumpBufferRemaining - dt);
  let dropRemaining = Math.max(0, state.dropRemaining - dt);
  let jumpCutApplied = state.jumpCutApplied;
  let vy = state.vy;

  if (input.dropPressed && grounded && supportId && supportId !== "ground") {
    grounded = false;
    supportId = null;
    coyoteRemaining = 0;
    jumpBufferRemaining = 0;
    dropRemaining = DEFAULT_PHYSICS.dropTime;
    vy = Math.max(0, vy);
  }

  const acceleration = grounded ? DEFAULT_PHYSICS.groundAcceleration : DEFAULT_PHYSICS.airAcceleration;
  const vx = input.horizontal
    ? moveToward(state.vx, input.horizontal * DEFAULT_PHYSICS.maxSpeed, acceleration * dt)
    : grounded
      ? moveToward(state.vx, 0, DEFAULT_PHYSICS.groundDeceleration * dt)
      : state.vx;
  const x = Math.min(worldWidth - DEFAULT_PHYSICS.footHalfWidth, Math.max(DEFAULT_PHYSICS.footHalfWidth, state.x + vx * dt));

  if (grounded && supportId && supportId !== "ground") {
    const support = _platforms.find((platform) => platform.id === supportId);
    const overlaps = support && x + DEFAULT_PHYSICS.footHalfWidth > support.x1 && x - DEFAULT_PHYSICS.footHalfWidth < support.x2;
    if (!overlaps) {
      grounded = false;
      supportId = null;
      coyoteRemaining = DEFAULT_PHYSICS.coyoteTime;
    }
  }

  const canJump = grounded || coyoteRemaining > 0;
  let jumped = false;
  if (jumpBufferRemaining > 0 && canJump) {
    vy = DEFAULT_PHYSICS.jumpVelocity;
    grounded = false;
    supportId = null;
    coyoteRemaining = 0;
    jumpBufferRemaining = 0;
    jumpCutApplied = false;
    jumped = true;
  } else if (!grounded && vy < 0 && !input.jumpHeld && !jumpCutApplied) {
    vy *= 0.55;
    jumpCutApplied = true;
  }

  if (!grounded && !jumped) vy = Math.min(DEFAULT_PHYSICS.maxFallSpeed, vy + DEFAULT_PHYSICS.gravity * dt);
  const previousY = state.y + (dropRemaining === DEFAULT_PHYSICS.dropTime ? 1 : 0);
  let y = grounded ? state.y : previousY + vy * dt;

  if (!grounded && vy >= 0) {
    const crossed =
      dropRemaining > 0
        ? undefined
        : _platforms
            .filter(
              (platform) =>
                previousY <= platform.y &&
                y >= platform.y &&
                x + DEFAULT_PHYSICS.footHalfWidth > platform.x1 &&
                x - DEFAULT_PHYSICS.footHalfWidth < platform.x2,
            )
            .sort((a, b) => a.y - b.y)[0];
    const crossedGround = previousY <= DEFAULT_PHYSICS.groundY && y >= DEFAULT_PHYSICS.groundY;
    const landingY = crossed?.y ?? (crossedGround ? DEFAULT_PHYSICS.groundY : null);

    if (landingY !== null) {
      y = landingY;
      vy = 0;
      grounded = true;
      supportId = crossed?.id ?? "ground";
      coyoteRemaining = DEFAULT_PHYSICS.coyoteTime;
      jumpCutApplied = false;

      if (jumpBufferRemaining > 0) {
        vy = DEFAULT_PHYSICS.jumpVelocity;
        grounded = false;
        supportId = null;
        coyoteRemaining = 0;
        jumpBufferRemaining = 0;
        jumped = true;
      }
    }
  }

  if (!grounded && y > DEFAULT_PHYSICS.groundY) {
    y = DEFAULT_PHYSICS.groundY;
    vy = 0;
    grounded = true;
    supportId = "ground";
    coyoteRemaining = DEFAULT_PHYSICS.coyoteTime;
    jumpCutApplied = false;
  }

  return {
    ...state,
    x,
    y,
    vx,
    vy,
    grounded,
    supportId,
    coyoteRemaining,
    jumpBufferRemaining,
    dropRemaining,
    jumpCutApplied,
  };
}

export function shadowSurfaceY(state: PlayerState, platforms: readonly Platform[], groundY: number): number {
  return (
    platforms
      .filter(
        (platform) =>
          platform.y >= state.y &&
          state.x + DEFAULT_PHYSICS.footHalfWidth > platform.x1 &&
          state.x - DEFAULT_PHYSICS.footHalfWidth < platform.x2,
      )
      .sort((a, b) => a.y - b.y)[0]?.y ?? groundY
  );
}

export function clearControlIntent(keys: Set<string>, state: PlayerState): PlayerState {
  keys.clear();
  return { ...state, jumpBufferRemaining: 0 };
}
