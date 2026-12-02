// The secret sky cloud gauntlet: reached by climbing onto the tall pine between Reyz and Pinlet and doing a full
// high jump. Combines narrow precision pads, dissolving wispy clouds, moving horizontal/vertical clouds, and
// patrolling storm-puff hazards. Falling off returns you gently to the street beneath the pine.

import type { Platform } from "../engine/physics.ts";
import type { TreatSpot } from "../treats.ts";
import { GROUND_Y, type Stop, WORLD_H } from "./outside.ts";

export const SKY_W = 1120;
export const SKY_H = WORLD_H;
/** Uses the same groundY as the street so vertical framing centers the clouds cleanly; falling near it returns to the street. */
export const SKY_GROUND_Y = GROUND_Y;
export const SKY_FALL_Y = GROUND_Y - 6;

export const SKY_PLAY_MIN = 18;
export const SKY_PLAY_MAX = SKY_W - 18;

export const SKY_START_PLATFORM_ID = "sky-start";
export const SKY_START_X = 56;
export const SKY_START_Y = 176;

/** Seconds a wispy cloud holds after you land on it before dissolving, and how long until it reforms. */
export const WISPY_HOLD_S = 0.48;
export const WISPY_RESPAWN_S = 2.2;
/** Brief invulnerability window after a storm-puff hit so knockback and SFX fire once per collision. */
export const HAZARD_COOLDOWN_S = 0.35;

export type SkyCloudKind = "solid" | "wispy" | "moving";

export type SkyCloudDef = {
  readonly id: string;
  readonly kind: SkyCloudKind;
  readonly x1: number;
  readonly x2: number;
  readonly y: number;
  readonly ampX?: number;
  readonly ampY?: number;
  readonly period?: number;
  readonly phase?: number;
};

export type SkyHazardDef = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly ampX?: number;
  readonly ampY?: number;
  readonly period: number;
  readonly phase?: number;
};

export const SKY_CLOUDS: readonly SkyCloudDef[] = [
  { id: SKY_START_PLATFORM_ID, kind: "solid", x1: 24, x2: 88, y: SKY_START_Y },
  { id: "sky-wisp-1", kind: "wispy", x1: 132, x2: 158, y: 154 },
  { id: "sky-wisp-2", kind: "wispy", x1: 202, x2: 226, y: 132 },
  { id: "sky-move-1", kind: "moving", x1: 288, x2: 316, y: 132, ampX: 32, period: 3.4, phase: 0 },
  { id: "sky-solid-mid", kind: "solid", x1: 376, x2: 402, y: 146 },
  { id: "sky-wisp-3", kind: "wispy", x1: 448, x2: 470, y: 126 },
  { id: "sky-wisp-4", kind: "wispy", x1: 516, x2: 538, y: 106 },
  { id: "sky-move-2", kind: "moving", x1: 586, x2: 612, y: 136, ampY: 28, period: 3.0, phase: 0.4 },
  { id: "sky-wisp-5", kind: "wispy", x1: 662, x2: 684, y: 120 },
  { id: "sky-move-3", kind: "moving", x1: 758, x2: 782, y: 134, ampX: 34, period: 2.8, phase: 1.2 },
  { id: "sky-wisp-6", kind: "wispy", x1: 842, x2: 862, y: 114 },
  { id: "sky-wisp-7", kind: "wispy", x1: 912, x2: 934, y: 134 },
  { id: "sky-move-4", kind: "moving", x1: 982, x2: 1006, y: 118, ampX: 24, period: 2.5, phase: 0.6 },
  { id: "sky-goal", kind: "solid", x1: 1054, x2: 1098, y: 112 },
];

export const SKY_HAZARDS: readonly SkyHazardDef[] = [
  { id: "storm-1", x: 424, y: 118, ampY: 22, period: 2.2, phase: 0 },
  { id: "storm-2", x: 706, y: 106, ampX: 16, ampY: 10, period: 2.0, phase: 0.8 },
  { id: "storm-3", x: 886, y: 102, ampY: 20, period: 1.8, phase: 1.5 },
];

/** Static base platforms (used by level bounds/treat tests and reduced-motion fallback). */
export const SKY_PLATFORMS: readonly Platform[] = SKY_CLOUDS.map(({ id, x1, x2, y }) => ({ id, x1, x2, y }));

export const SKY_STOPS: readonly Stop[] = [];

const goalCloud = SKY_CLOUDS[SKY_CLOUDS.length - 1];
export const SKY_TREATS: readonly TreatSpot[] = [
  {
    id: "sky-cloud",
    x: Math.round((goalCloud.x1 + goalCloud.x2) / 2),
    y: goalCloud.y,
    platformId: goalCloud.id,
  },
];

// --- Dynamic sky runtime state (pure, tested) ------------------------------------------------

export type WispyRuntime = {
  /** "solid" = untouched, "shaking" = dissolving countdown, "gone" = dissolved waiting to reform. */
  readonly status: "solid" | "shaking" | "gone";
  readonly timer: number;
};

export type ActiveSkyCloud = {
  readonly id: string;
  readonly kind: SkyCloudKind;
  readonly x1: number;
  readonly x2: number;
  readonly y: number;
  readonly status: "solid" | "shaking" | "gone";
  readonly shakeX: number;
};

export type ActiveSkyHazard = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
};

export type SkyRuntime = {
  readonly elapsed: number;
  readonly wispy: Readonly<Record<string, WispyRuntime>>;
  readonly prevPos: Readonly<Record<string, { x: number; y: number }>>;
  readonly hazardCooldown: number;
};

export function createSkyRuntime(): SkyRuntime {
  const wispy: Record<string, WispyRuntime> = {};
  const prevPos: Record<string, { x: number; y: number }> = {};
  for (const c of SKY_CLOUDS) {
    if (c.kind === "wispy") wispy[c.id] = { status: "solid", timer: 0 };
    prevPos[c.id] = { x: c.x1, y: c.y };
  }
  return { elapsed: 0, wispy, prevPos, hazardCooldown: 0 };
}

function cloudPosAt(cloud: SkyCloudDef, elapsed: number, reducedMotion: boolean): { x1: number; x2: number; y: number } {
  if (cloud.kind !== "moving" || reducedMotion || !cloud.period) {
    return { x1: cloud.x1, x2: cloud.x2, y: cloud.y };
  }
  const angle = (elapsed / cloud.period) * Math.PI * 2 + (cloud.phase ?? 0);
  const dx = Math.round(Math.sin(angle) * (cloud.ampX ?? 0));
  const dy = Math.round(Math.sin(angle) * (cloud.ampY ?? 0));
  return { x1: cloud.x1 + dx, x2: cloud.x2 + dx, y: cloud.y + dy };
}

export function activeSkyHazards(elapsed: number, reducedMotion: boolean): ActiveSkyHazard[] {
  if (reducedMotion) return [];
  return SKY_HAZARDS.map((h) => {
    const angle = (elapsed / h.period) * Math.PI * 2 + (h.phase ?? 0);
    return {
      id: h.id,
      x: Math.round(h.x + Math.sin(angle) * (h.ampX ?? 0)),
      y: Math.round(h.y + Math.sin(angle) * (h.ampY ?? 0)),
    };
  });
}

export function activeSkyClouds(runtime: SkyRuntime, reducedMotion: boolean): ActiveSkyCloud[] {
  return SKY_CLOUDS.map((c) => {
    const pos = cloudPosAt(c, runtime.elapsed, reducedMotion);
    const w = runtime.wispy[c.id];
    const status = w?.status ?? "solid";
    const shakeX = status === "shaking" && !reducedMotion ? (Math.floor(runtime.elapsed * 28) % 2 === 0 ? -1 : 1) : 0;
    return { id: c.id, kind: c.kind, x1: pos.x1, x2: pos.x2, y: pos.y, status, shakeX };
  });
}

/** Platforms currently solid enough to stand on this frame. */
export function solidSkyPlatforms(runtime: SkyRuntime, reducedMotion: boolean): Platform[] {
  const result: Platform[] = [];
  for (const c of activeSkyClouds(runtime, reducedMotion)) {
    if (c.status !== "gone") result.push({ id: c.id, x1: c.x1, x2: c.x2, y: c.y });
  }
  return result;
}

export type SkyStepResult = {
  runtime: SkyRuntime;
  /** Carry delta to apply to the player when standing on a moving cloud. */
  carry: { dx: number; dy: number };
  /** True when the player's current wispy cloud just vanished underfoot. */
  dissolvedUnderfoot: boolean;
  /** Non-null when the player clipped a patrolling storm-puff hazard. */
  hazardKnockback: { vx: number; vy: number } | null;
};

/** Advance moving clouds, wispy timers, and storm-puff hazard checks by `deltaSeconds`. */
export function stepSkyRuntime(
  runtime: SkyRuntime,
  player: { x: number; y: number; grounded: boolean; supportId: string | null },
  deltaSeconds: number,
  reducedMotion: boolean,
): SkyStepResult {
  const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
  const elapsed = runtime.elapsed + dt;
  const nextWispy: Record<string, WispyRuntime> = {};
  const nextPrevPos: Record<string, { x: number; y: number }> = {};
  let carry = { dx: 0, dy: 0 };
  let dissolvedUnderfoot = false;

  for (const c of SKY_CLOUDS) {
    const pos = cloudPosAt(c, elapsed, reducedMotion);
    const prev = runtime.prevPos[c.id] ?? { x: c.x1, y: c.y };
    nextPrevPos[c.id] = { x: pos.x1, y: pos.y };

    if (c.kind === "moving" && player.grounded && player.supportId === c.id) {
      carry = { dx: pos.x1 - prev.x, dy: pos.y - prev.y };
    }

    if (c.kind === "wispy") {
      const cur = runtime.wispy[c.id] ?? { status: "solid", timer: 0 };
      if (cur.status === "solid") {
        if (player.grounded && player.supportId === c.id) {
          nextWispy[c.id] = { status: "shaking", timer: WISPY_HOLD_S };
        } else {
          nextWispy[c.id] = cur;
        }
      } else if (cur.status === "shaking") {
        const rem = cur.timer - dt;
        if (rem <= 0) {
          nextWispy[c.id] = { status: "gone", timer: WISPY_RESPAWN_S };
          if (player.grounded && player.supportId === c.id) dissolvedUnderfoot = true;
        } else {
          nextWispy[c.id] = { status: "shaking", timer: rem };
        }
      } else {
        const rem = cur.timer - dt;
        nextWispy[c.id] = rem <= 0 ? { status: "solid", timer: 0 } : { status: "gone", timer: rem };
      }
    }
  }

  let hazardCooldown = Math.max(0, runtime.hazardCooldown - dt);
  let hazardKnockback: { vx: number; vy: number } | null = null;
  if (hazardCooldown <= 0) {
    for (const h of activeSkyHazards(elapsed, reducedMotion)) {
      // Player body box: [player.x - 5, player.x + 5] x [player.y - 26, player.y]; storm-puff radius ~6 px.
      if (Math.abs(player.x - h.x) <= 9 && player.y >= h.y - 5 && player.y - 26 <= h.y + 5) {
        const dir = player.x < h.x ? -1 : 1;
        hazardKnockback = { vx: dir * 135, vy: -140 };
        hazardCooldown = HAZARD_COOLDOWN_S;
        break;
      }
    }
  }

  return {
    runtime: { elapsed, wispy: nextWispy, prevPos: nextPrevPos, hazardCooldown },
    carry,
    dissolvedUnderfoot,
    hazardKnockback,
  };
}
