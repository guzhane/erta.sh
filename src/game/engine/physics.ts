import { FIXED_STEP, fixedSteps } from "./fixed-step.ts";
import type { Direction } from "./movement.ts";

export type Platform = {
  id: string;
  x1: number;
  x2: number;
  y: number;
  /** Previous-frame y for vertically moving platforms so falling feet never tunnel through a rising ledge. */
  prevY?: number;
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
  /** While dropping, platforms at or above this row are fallen through (the dropped-from platform's stair stack). */
  dropThroughY: number | null;
};

export type PhysicsInput = {
  horizontal: Direction;
  jumpPressed: boolean;
  jumpHeld: boolean;
  dropPressed: boolean;
};

export type PhysicsEvents = {
  jumped: boolean;
  dropped: boolean;
  landedSpeed: number;
};

export const DEFAULT_PHYSICS = {
  groundY: 214,
  maxSpeed: 100,
  groundAcceleration: 900,
  groundDeceleration: 1200,
  groundTurnAcceleration: 1800,
  airAcceleration: 700,
  airDeceleration: 420,
  airTurnAcceleration: 950,
  gravity: 820,
  fallGravityMultiplier: 1.5,
  jumpReleaseGravityMultiplier: 2.4,
  apexThreshold: 38,
  apexGravityMultiplier: 0.55,
  apexAirControlMultiplier: 1.2,
  // Tuned for FIXED_STEP (120 Hz): a full held jump peaks at ~41.3 px and a quick tap at ~16.5 px.
  jumpVelocity: -258,
  maxFallSpeed: 310,
  coyoteTime: 0.12,
  jumpBufferTime: 0.14,
  dropTime: 0.1,
  dropVelocity: 35,
  footHalfWidth: 4,
} as const;

/** A platform this many rows higher or lower than the one underfoot is walked onto, like a stair (the Yöneliş roof). */
export const STEP_HEIGHT = 3;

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
    dropThroughY: null,
  };
}

/**
 * The lowest row of the stair stack a platform belongs to: the platforms joined to it by steps of at most STEP_HEIGHT
 * rows that overlap it, and so on (the nested Yöneliş roof). A platform on its own is its own stack.
 */
export function stairStackBottom(platform: Platform, platforms: readonly Platform[]): number {
  const stack = [platform];
  for (let i = 0; i < stack.length; i++) {
    const p = stack[i];
    for (const q of platforms)
      if (!stack.includes(q) && Math.abs(q.y - p.y) <= STEP_HEIGHT && q.x1 < p.x2 && p.x1 < q.x2) stack.push(q);
  }
  return Math.max(...stack.map((p) => p.y));
}

function moveToward(value: number, target: number, amount: number): number {
  if (value < target) return Math.min(target, value + amount);
  if (value > target) return Math.max(target, value - amount);
  return value;
}

function stepWithEvents(
  state: PlayerState,
  input: PhysicsInput,
  deltaSeconds: number,
  platforms: readonly Platform[],
  bounds: { minX: number; maxX: number },
  groundY: number = DEFAULT_PHYSICS.groundY,
): { player: PlayerState; events: PhysicsEvents } {
  const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
  let grounded = state.grounded;
  let supportId = state.supportId;
  let coyoteRemaining = grounded ? DEFAULT_PHYSICS.coyoteTime : Math.max(0, state.coyoteRemaining - dt);
  let jumpBufferRemaining = input.jumpPressed ? DEFAULT_PHYSICS.jumpBufferTime : Math.max(0, state.jumpBufferRemaining - dt);
  let dropRemaining = Math.max(0, state.dropRemaining - dt);
  let dropThroughY = state.dropThroughY;
  let vy = state.vy;
  let dropped = false;
  let landedSpeed = 0;

  if (input.dropPressed && grounded && supportId && supportId !== "ground") {
    // A drop falls through the whole stair stack, else it lands on a lower step and is walked straight back up.
    const support = platforms.find((platform) => platform.id === supportId);
    dropThroughY = support ? stairStackBottom(support, platforms) : null;
    grounded = false;
    supportId = null;
    coyoteRemaining = 0;
    jumpBufferRemaining = 0;
    dropRemaining = DEFAULT_PHYSICS.dropTime;
    vy = Math.max(DEFAULT_PHYSICS.dropVelocity, vy);
    dropped = true;
  }

  const nearApex = !grounded && Math.abs(vy) < DEFAULT_PHYSICS.apexThreshold;
  const turning = input.horizontal !== 0 && state.vx !== 0 && Math.sign(state.vx) !== input.horizontal;
  const horizontalRate = input.horizontal
    ? grounded
      ? turning
        ? DEFAULT_PHYSICS.groundTurnAcceleration
        : DEFAULT_PHYSICS.groundAcceleration
      : (turning ? DEFAULT_PHYSICS.airTurnAcceleration : DEFAULT_PHYSICS.airAcceleration) *
        (nearApex ? DEFAULT_PHYSICS.apexAirControlMultiplier : 1)
    : grounded
      ? DEFAULT_PHYSICS.groundDeceleration
      : DEFAULT_PHYSICS.airDeceleration;
  const wantedVx = moveToward(state.vx, input.horizontal * DEFAULT_PHYSICS.maxSpeed, horizontalRate * dt);
  const wantedX = state.x + wantedVx * dt;
  const x = Math.min(bounds.maxX, Math.max(bounds.minX, wantedX));
  // Pushing into a world bound leaves no speed: the hero stands there, and turning around starts from rest.
  const vx = (wantedX > bounds.maxX && wantedVx > 0) || (wantedX < bounds.minX && wantedVx < 0) ? 0 : wantedVx;

  // Stairs: a platform up to STEP_HEIGHT rows above the feet is stepped onto, so a stepped roof walks like a slope.
  let standY = state.y;
  const underFoot = (platform: Platform) =>
    x + DEFAULT_PHYSICS.footHalfWidth > platform.x1 && x - DEFAULT_PHYSICS.footHalfWidth < platform.x2;
  if (grounded && supportId) {
    const stepUp = platforms
      .filter((p) => p.id !== supportId && p.y < standY && standY - p.y <= STEP_HEIGHT && underFoot(p))
      .sort((a, b) => a.y - b.y)[0];
    if (stepUp) {
      standY = stepUp.y;
      supportId = stepUp.id;
    }
  }

  if (grounded && supportId && supportId !== "ground") {
    const support = platforms.find((platform) => platform.id === supportId);
    if (!(support && underFoot(support))) {
      // Walking off a stair lands on the next one down without falling.
      const stepDown = platforms
        .filter((p) => p.y > standY && p.y - standY <= STEP_HEIGHT && underFoot(p))
        .sort((a, b) => a.y - b.y)[0];
      if (stepDown) {
        standY = stepDown.y;
        supportId = stepDown.id;
      } else {
        grounded = false;
        supportId = null;
        coyoteRemaining = DEFAULT_PHYSICS.coyoteTime;
      }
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
    jumped = true;
  }

  if (!grounded && !jumped) {
    // Asymmetric gravity: snappy rise, brief hang near the apex for landing control, brisk fall, and smooth early-release cut.
    const inApexHang = Math.abs(vy) < DEFAULT_PHYSICS.apexThreshold && (input.jumpHeld || vy >= 0);
    const gravityMultiplier = inApexHang
      ? DEFAULT_PHYSICS.apexGravityMultiplier
      : vy < 0 && !input.jumpHeld
        ? DEFAULT_PHYSICS.jumpReleaseGravityMultiplier
        : vy > 0
          ? DEFAULT_PHYSICS.fallGravityMultiplier
          : 1;
    vy = Math.min(DEFAULT_PHYSICS.maxFallSpeed, vy + DEFAULT_PHYSICS.gravity * gravityMultiplier * dt);
  }
  const previousY = state.y + (dropRemaining === DEFAULT_PHYSICS.dropTime ? 1 : 0);
  let y = grounded ? standY : previousY + vy * dt;

  if (!grounded && vy >= 0) {
    const crossed =
      dropRemaining > 0
        ? undefined
        : platforms
            .filter((platform) => {
              const surfaceTop = platform.prevY !== undefined ? Math.max(platform.y, platform.prevY) : platform.y;
              return (
                previousY <= surfaceTop &&
                y >= platform.y &&
                (dropThroughY === null || platform.y > dropThroughY) &&
                x + DEFAULT_PHYSICS.footHalfWidth > platform.x1 &&
                x - DEFAULT_PHYSICS.footHalfWidth < platform.x2
              );
            })
            .sort((a, b) => a.y - b.y)[0];
    const crossedGround = previousY <= groundY && y >= groundY;
    const landingY = crossed?.y ?? (crossedGround ? groundY : null);

    if (landingY !== null) {
      landedSpeed = Math.max(landedSpeed, vy);
      y = landingY;
      vy = 0;
      grounded = true;
      supportId = crossed?.id ?? "ground";
      dropThroughY = null;
      coyoteRemaining = DEFAULT_PHYSICS.coyoteTime;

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

  if (!grounded && y > groundY) {
    landedSpeed = Math.max(landedSpeed, Math.max(0, vy));
    y = groundY;
    vy = 0;
    grounded = true;
    supportId = "ground";
    dropThroughY = null;
    coyoteRemaining = DEFAULT_PHYSICS.coyoteTime;
  }

  return {
    player: {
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
      dropThroughY,
    },
    events: { jumped, dropped, landedSpeed },
  };
}

/** One simulation step. The game calls it through advancePlayer, always with FIXED_STEP. */
export function stepPlayer(
  state: PlayerState,
  input: PhysicsInput,
  deltaSeconds: number,
  platforms: readonly Platform[],
  bounds: { minX: number; maxX: number },
  groundY: number = DEFAULT_PHYSICS.groundY,
): PlayerState {
  return stepWithEvents(state, input, deltaSeconds, platforms, bounds, groundY).player;
}

/**
 * Advances the player by the real time a frame took, in whole fixed steps (engine/fixed-step.ts). Pass the returned
 * remainder back in next frame. A press (jump, drop) goes to the first step only; when `steps` is 0 nothing ran, and
 * the caller keeps the press for the next frame. `previous` is the state just before the last step (or null when no
 * step ran), for smooth render interpolation via `interpolatedPosition`.
 */
export function advancePlayer(
  state: PlayerState,
  remainder: number,
  input: PhysicsInput,
  deltaSeconds: number,
  platforms: readonly Platform[],
  bounds: { minX: number; maxX: number },
  groundY: number = DEFAULT_PHYSICS.groundY,
): { player: PlayerState; previous: PlayerState | null; remainder: number; steps: number; events: PhysicsEvents } {
  const tick = fixedSteps(remainder, deltaSeconds);
  const held = { ...input, jumpPressed: false, dropPressed: false };
  let player = state;
  let previous: PlayerState | null = null;
  let jumped = false;
  let dropped = false;
  let landedSpeed = 0;
  for (let i = 0; i < tick.steps; i++) {
    previous = player;
    const step = stepWithEvents(player, i === 0 ? input : held, FIXED_STEP, platforms, bounds, groundY);
    player = step.player;
    jumped ||= step.events.jumped;
    dropped ||= step.events.dropped;
    landedSpeed = Math.max(landedSpeed, step.events.landedSpeed);
  }
  return { player, previous, remainder: tick.remainder, steps: tick.steps, events: { jumped, dropped, landedSpeed } };
}

/** Interpolates the render position between the previous and current fixed steps using the leftover step remainder. */
export function interpolatedPosition(
  previous: Pick<PlayerState, "x" | "y">,
  current: Pick<PlayerState, "x" | "y">,
  remainder: number,
): { x: number; y: number } {
  const alpha = Math.min(1, Math.max(0, remainder / FIXED_STEP));
  return {
    x: previous.x + (current.x - previous.x) * alpha,
    y: previous.y + (current.y - previous.y) * alpha,
  };
}

export function clearControlIntent(keys: Set<string>, state: PlayerState): PlayerState {
  keys.clear();
  return { ...state, jumpBufferRemaining: 0 };
}
