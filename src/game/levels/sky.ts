// The secret sky cloud gauntlet (3 escalating levels): reached by climbing onto the tall pine between Reyz and
// Pinlet and doing a full high jump.
//   - Level 1 ("sky"):  Cumulus Gauntlet — solid, dissolving wispy, moving clouds, storm-puffs, and a fish biscuit.
//   - Level 2 ("sky2"): High Cirrus & Updrafts — introduces bouncy updraft clouds and diagonal moving clouds.
//   - Level 3 ("sky3"): Stratosphere Summit — adds rhythmic phasing/blinking clouds, dense hazards, and a summit flag.
// Doing a full high jump off the goal cloud of Level 1 or 2 ascends to the next level; falling in any level returns
// you gently to the street beneath the pine.

import { stopLabels } from "../../data/labels.ts";
import type { Platform } from "../engine/physics.ts";
import type { TreatSpot } from "../treats.ts";
import { GROUND_Y, type Stop, WORLD_H } from "./outside.ts";

export type SkySceneId = "sky" | "sky2" | "sky3";
export const SKY_SCENE_IDS: readonly SkySceneId[] = ["sky", "sky2", "sky3"];

export function isSkyScene(scene: string): scene is SkySceneId {
  return scene === "sky" || scene === "sky2" || scene === "sky3";
}

export const SKY_W = 1120;
export const SKY2_W = 1260;
export const SKY3_W = 1380;
export const SKY_H = WORLD_H;
/** Uses the same groundY as the street so vertical framing centers the clouds cleanly; falling near it returns to the street. */
export const SKY_GROUND_Y = GROUND_Y;
export const SKY_FALL_Y = GROUND_Y - 6;

export const SKY_PLAY_MARGIN = 18;
export const SKY_PLAY_MIN = SKY_PLAY_MARGIN;
export const SKY_PLAY_MAX = SKY_W - SKY_PLAY_MARGIN;

export const SKY_START_PLATFORM_ID = "sky-start";
export const SKY_START_X = 56;
export const SKY_START_Y = 176;

/** Seconds a wispy cloud holds after you land on it before dissolving, and how long until it reforms. */
export const WISPY_HOLD_S = 0.48;
export const WISPY_RESPAWN_S = 2.2;
/** Brief invulnerability window after a storm-puff hit so knockback and SFX fire once per collision. */
export const HAZARD_COOLDOWN_S = 0.35;

/** Upward launch velocity applied when landing on a bouncy updraft cloud (peaks ~76 px high). */
export const BOUNCE_VELOCITY = -345;
/** Brief visual spring compression/flash duration after a bounce cloud fires. */
export const BOUNCE_FLASH_S = 0.18;

/** Phasing/blinking cloud cycle timings (solid -> warning flicker -> gone). */
export const BLINK_SOLID_S = 2.0;
export const BLINK_WARN_S = 0.65;
export const BLINK_GONE_S = 1.45;
export const BLINK_CYCLE_S = BLINK_SOLID_S + BLINK_WARN_S + BLINK_GONE_S;

/** Vertical rise above a goal cloud required to ascend to the next sky level (matches SKY_ENTRY_Y on the tall pine). */
export const SKY_ASCEND_DY = 34;

export type SkyCloudKind = "solid" | "wispy" | "moving" | "bounce" | "blink";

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

export type SkyStageDef = {
  readonly id: SkySceneId;
  readonly tier: 1 | 2 | 3;
  readonly width: number;
  readonly playMin: number;
  readonly playMax: number;
  readonly startPlatformId: string;
  readonly startX: number;
  readonly startY: number;
  readonly goalPlatformId: string;
  readonly nextScene: SkySceneId | null;
  readonly clouds: readonly SkyCloudDef[];
  readonly hazards: readonly SkyHazardDef[];
  readonly treats: readonly TreatSpot[];
};

// --- Level 1: Cumulus Gauntlet ---------------------------------------------------------------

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

const goalCloud1 = SKY_CLOUDS[SKY_CLOUDS.length - 1];
export const SKY_TREATS: readonly TreatSpot[] = [
  {
    id: "sky-cloud",
    x: Math.round((goalCloud1.x1 + goalCloud1.x2) / 2),
    y: goalCloud1.y,
    platformId: goalCloud1.id,
  },
];

// --- Level 2: High Cirrus & Updrafts ---------------------------------------------------------

export const SKY2_CLOUDS: readonly SkyCloudDef[] = [
  { id: "sky2-start", kind: "solid", x1: 24, x2: 86, y: SKY_START_Y },
  { id: "sky2-bounce-1", kind: "bounce", x1: 124, x2: 154, y: 168 },
  { id: "sky2-solid-1", kind: "solid", x1: 196, x2: 226, y: 114 },
  { id: "sky2-wisp-1", kind: "wispy", x1: 270, x2: 294, y: 128 },
  { id: "sky2-move-1", kind: "moving", x1: 342, x2: 368, y: 126, ampX: 24, ampY: 14, period: 3.0, phase: 0 },
  { id: "sky2-bounce-2", kind: "bounce", x1: 422, x2: 450, y: 154 },
  { id: "sky2-wisp-2", kind: "wispy", x1: 492, x2: 514, y: 102 },
  { id: "sky2-wisp-3", kind: "wispy", x1: 558, x2: 580, y: 118 },
  { id: "sky2-solid-mid", kind: "solid", x1: 626, x2: 656, y: 136 },
  { id: "sky2-move-2", kind: "moving", x1: 706, x2: 730, y: 122, ampX: 26, ampY: 16, period: 2.6, phase: 1.1 },
  { id: "sky2-bounce-3", kind: "bounce", x1: 786, x2: 812, y: 160 },
  { id: "sky2-move-3", kind: "moving", x1: 856, x2: 882, y: 106, ampX: 22, period: 2.4, phase: 0.5 },
  { id: "sky2-wisp-4", kind: "wispy", x1: 932, x2: 954, y: 120 },
  { id: "sky2-bounce-4", kind: "bounce", x1: 998, x2: 1024, y: 152 },
  { id: "sky2-wisp-5", kind: "wispy", x1: 1068, x2: 1090, y: 100 },
  { id: "sky2-move-4", kind: "moving", x1: 1138, x2: 1162, y: 112, ampX: 20, ampY: 12, period: 2.3, phase: 2.0 },
  { id: "sky2-goal", kind: "solid", x1: 1202, x2: 1246, y: 108 },
];

export const SKY2_HAZARDS: readonly SkyHazardDef[] = [
  { id: "storm2-1", x: 318, y: 104, ampY: 22, period: 2.0, phase: 0.3 },
  { id: "storm2-2", x: 536, y: 92, ampX: 16, ampY: 12, period: 1.9, phase: 1.2 },
  { id: "storm2-3", x: 760, y: 116, ampY: 24, period: 1.8, phase: 0.7 },
  { id: "storm2-4", x: 976, y: 112, ampX: 14, ampY: 14, period: 1.7, phase: 2.1 },
];

// --- Level 3: Stratosphere Summit ------------------------------------------------------------

export const SKY3_CLOUDS: readonly SkyCloudDef[] = [
  { id: "sky3-start", kind: "solid", x1: 24, x2: 86, y: SKY_START_Y },
  { id: "sky3-blink-1", kind: "blink", x1: 126, x2: 154, y: 156, phase: 0 },
  { id: "sky3-blink-2", kind: "blink", x1: 196, x2: 222, y: 136, phase: 1.4 },
  { id: "sky3-bounce-1", kind: "bounce", x1: 266, x2: 292, y: 164 },
  { id: "sky3-blink-3", kind: "blink", x1: 336, x2: 360, y: 110, phase: 0.6 },
  { id: "sky3-move-1", kind: "moving", x1: 408, x2: 432, y: 120, ampX: 26, ampY: 16, period: 2.4, phase: 0.2 },
  { id: "sky3-wisp-1", kind: "wispy", x1: 482, x2: 504, y: 108 },
  { id: "sky3-solid-mid", kind: "solid", x1: 548, x2: 576, y: 134 },
  { id: "sky3-bounce-2", kind: "bounce", x1: 618, x2: 644, y: 164 },
  { id: "sky3-blink-4", kind: "blink", x1: 688, x2: 710, y: 108, phase: 2.1 },
  { id: "sky3-wisp-2", kind: "wispy", x1: 754, x2: 774, y: 124 },
  { id: "sky3-move-2", kind: "moving", x1: 824, x2: 846, y: 118, ampX: 28, ampY: 18, period: 2.2, phase: 1.5 },
  { id: "sky3-blink-5", kind: "blink", x1: 896, x2: 918, y: 136, phase: 0.8 },
  { id: "sky3-bounce-3", kind: "bounce", x1: 960, x2: 984, y: 162 },
  { id: "sky3-wisp-3", kind: "wispy", x1: 1028, x2: 1048, y: 106 },
  { id: "sky3-blink-6", kind: "blink", x1: 1092, x2: 1114, y: 120, phase: 2.7 },
  { id: "sky3-move-3", kind: "moving", x1: 1164, x2: 1186, y: 114, ampX: 24, ampY: 14, period: 2.1, phase: 0.4 },
  { id: "sky3-wisp-4", kind: "wispy", x1: 1232, x2: 1252, y: 104 },
  { id: "sky3-goal", kind: "solid", x1: 1296, x2: 1356, y: 100 },
];

export const SKY3_HAZARDS: readonly SkyHazardDef[] = [
  { id: "storm3-1", x: 244, y: 124, ampY: 22, period: 1.8, phase: 0.2 },
  { id: "storm3-2", x: 458, y: 98, ampX: 16, ampY: 14, period: 1.7, phase: 1.1 },
  { id: "storm3-3", x: 732, y: 96, ampY: 24, period: 1.6, phase: 2.0 },
  { id: "storm3-4", x: 940, y: 124, ampX: 18, ampY: 12, period: 1.6, phase: 0.6 },
  { id: "storm3-5", x: 1210, y: 90, ampY: 22, period: 1.5, phase: 1.7 },
];

export const SKY_STAGES: Readonly<Record<SkySceneId, SkyStageDef>> = {
  sky: {
    id: "sky",
    tier: 1,
    width: SKY_W,
    playMin: SKY_PLAY_MARGIN,
    playMax: SKY_W - SKY_PLAY_MARGIN,
    startPlatformId: SKY_START_PLATFORM_ID,
    startX: SKY_START_X,
    startY: SKY_START_Y,
    goalPlatformId: "sky-goal",
    nextScene: "sky2",
    clouds: SKY_CLOUDS,
    hazards: SKY_HAZARDS,
    treats: SKY_TREATS,
  },
  sky2: {
    id: "sky2",
    tier: 2,
    width: SKY2_W,
    playMin: SKY_PLAY_MARGIN,
    playMax: SKY2_W - SKY_PLAY_MARGIN,
    startPlatformId: "sky2-start",
    startX: 55,
    startY: SKY_START_Y,
    goalPlatformId: "sky2-goal",
    nextScene: "sky3",
    clouds: SKY2_CLOUDS,
    hazards: SKY2_HAZARDS,
    treats: [],
  },
  sky3: {
    id: "sky3",
    tier: 3,
    width: SKY3_W,
    playMin: SKY_PLAY_MARGIN,
    playMax: SKY3_W - SKY_PLAY_MARGIN,
    startPlatformId: "sky3-start",
    startX: 55,
    startY: SKY_START_Y,
    goalPlatformId: "sky3-goal",
    nextScene: null,
    clouds: SKY3_CLOUDS,
    hazards: SKY3_HAZARDS,
    treats: [],
  },
};

export function skyStagePlatforms(stageId: SkySceneId): readonly Platform[] {
  return SKY_STAGES[stageId].clouds.map(({ id, x1, x2, y }) => ({ id, x1, x2, y }));
}

/** Static base platforms for Level 1 (used by level bounds/treat tests and reduced-motion fallback). */
export const SKY_PLATFORMS: readonly Platform[] = skyStagePlatforms("sky");

/** World x of the exit post/rope on the left edge of each sky level's starting cloud (clear of startX). */
export const SKY_EXIT_X = 30;
export const SKY_EXIT_RANGE = 16;

export function skyStageStops(stageId: SkySceneId): readonly Stop[] {
  const stage = SKY_STAGES[stageId];
  const stops: Stop[] = [
    {
      id: "sky-exit",
      centerX: SKY_EXIT_X,
      halfWidth: 6,
      range: SKY_EXIT_RANGE,
      kind: "door",
      content: { type: "sky", id: "sky-exit" },
      label: stopLabels.exit,
      y: stage.startY,
      platformId: stage.startPlatformId,
    },
  ];
  if (stage.nextScene === null) {
    const goal = skyGoalCloud(stageId);
    stops.push({
      id: "sky-summit-exit",
      centerX: goal.x2 - 18,
      halfWidth: 10,
      range: 22,
      kind: "door",
      content: { type: "sky", id: "sky-summit-exit" },
      label: stopLabels.exit,
      y: goal.y,
      platformId: goal.id,
    });
  }
  return stops;
}

export function skyStageDoors(stageId: SkySceneId): Readonly<Record<string, "outside">> {
  return SKY_STAGES[stageId].nextScene === null
    ? { "sky-exit": "outside", "sky-summit-exit": "outside" }
    : { "sky-exit": "outside" };
}

export const SKY_STOPS: readonly Stop[] = skyStageStops("sky");

export function skyGoalCloud(stageId: SkySceneId): SkyCloudDef {
  const stage = SKY_STAGES[stageId];
  const goal = stage.clouds.find((c) => c.id === stage.goalPlatformId);
  if (!goal) throw new Error(`Sky stage "${stageId}" is missing goal cloud "${stage.goalPlatformId}"`);
  return goal;
}

/**
 * Returns the next sky level when the player does a full high jump off the current level's goal cloud
 * (matching the tall pine's sky-entry jump), or `null` otherwise.
 */
export function isSkyAscendJump(
  stageId: SkySceneId,
  player: { x: number; y: number; vy: number; grounded: boolean },
): SkySceneId | null {
  const next = SKY_STAGES[stageId].nextScene;
  if (!next || player.grounded || player.vy >= 0) return null;
  const goal = skyGoalCloud(stageId);
  const ascendY = goal.y - SKY_ASCEND_DY;
  if (player.y <= ascendY && player.x >= goal.x1 - 6 && player.x <= goal.x2 + 6) {
    return next;
  }
  return null;
}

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
  /** True briefly right after a bouncy cloud springs the player upward. */
  readonly bouncing: boolean;
};

export type ActiveSkyHazard = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
};

export type SkyRuntime = {
  readonly stageId: SkySceneId;
  readonly elapsed: number;
  readonly wispy: Readonly<Record<string, WispyRuntime>>;
  readonly bounceFlash: Readonly<Record<string, number>>;
  readonly prevPos: Readonly<Record<string, { x: number; y: number; prevY: number }>>;
  readonly hazardCooldown: number;
};

export function createSkyRuntime(stageId: SkySceneId = "sky"): SkyRuntime {
  const wispy: Record<string, WispyRuntime> = {};
  const bounceFlash: Record<string, number> = {};
  const prevPos: Record<string, { x: number; y: number; prevY: number }> = {};
  for (const c of SKY_STAGES[stageId].clouds) {
    if (c.kind === "wispy") wispy[c.id] = { status: "solid", timer: 0 };
    if (c.kind === "bounce") bounceFlash[c.id] = 0;
    prevPos[c.id] = { x: c.x1, y: c.y, prevY: c.y };
  }
  return { stageId, elapsed: 0, wispy, bounceFlash, prevPos, hazardCooldown: 0 };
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

export function blinkStatusAt(cloud: SkyCloudDef, elapsed: number, reducedMotion: boolean): "solid" | "shaking" | "gone" {
  if (cloud.kind !== "blink" || reducedMotion) return "solid";
  const t = (((elapsed + (cloud.phase ?? 0)) % BLINK_CYCLE_S) + BLINK_CYCLE_S) % BLINK_CYCLE_S;
  if (t < BLINK_SOLID_S) return "solid";
  if (t < BLINK_SOLID_S + BLINK_WARN_S) return "shaking";
  return "gone";
}

export function activeSkyHazards(elapsed: number, reducedMotion: boolean, stageId: SkySceneId = "sky"): ActiveSkyHazard[] {
  if (reducedMotion) return [];
  return SKY_STAGES[stageId].hazards.map((h) => {
    const angle = (elapsed / h.period) * Math.PI * 2 + (h.phase ?? 0);
    return {
      id: h.id,
      x: Math.round(h.x + Math.sin(angle) * (h.ampX ?? 0)),
      y: Math.round(h.y + Math.sin(angle) * (h.ampY ?? 0)),
    };
  });
}

export function activeSkyClouds(runtime: SkyRuntime, reducedMotion: boolean): ActiveSkyCloud[] {
  return SKY_STAGES[runtime.stageId].clouds.map((c) => {
    const pos = cloudPosAt(c, runtime.elapsed, reducedMotion);
    let status: "solid" | "shaking" | "gone" = "solid";
    if (c.kind === "wispy") {
      status = runtime.wispy[c.id]?.status ?? "solid";
    } else if (c.kind === "blink") {
      status = blinkStatusAt(c, runtime.elapsed, reducedMotion);
    }
    const shakeX = status === "shaking" && !reducedMotion ? (Math.floor(runtime.elapsed * 28) % 2 === 0 ? -1 : 1) : 0;
    const bouncing = c.kind === "bounce" && (runtime.bounceFlash[c.id] ?? 0) > 0;
    return { id: c.id, kind: c.kind, x1: pos.x1, x2: pos.x2, y: pos.y, status, shakeX, bouncing };
  });
}

/** Platforms currently solid enough to stand on this frame. */
export function solidSkyPlatforms(runtime: SkyRuntime, reducedMotion: boolean): Platform[] {
  const result: Platform[] = [];
  for (const c of activeSkyClouds(runtime, reducedMotion)) {
    if (c.status !== "gone") {
      const prevY = runtime.prevPos[c.id]?.prevY;
      result.push(
        c.kind === "moving" && prevY !== undefined && prevY !== c.y
          ? { id: c.id, x1: c.x1, x2: c.x2, y: c.y, prevY }
          : { id: c.id, x1: c.x1, x2: c.x2, y: c.y },
      );
    }
  }
  return result;
}

export type SkyStepResult = {
  runtime: SkyRuntime;
  /** Carry delta to apply to the player when standing on a moving cloud. */
  carry: { dx: number; dy: number };
  /** True when the player's current wispy or blinking cloud just vanished underfoot. */
  dissolvedUnderfoot: boolean;
  /** Non-null upward launch velocity when landing on a bouncy updraft cloud. */
  bounceVelocity: number | null;
  /** Non-null when the player clipped a patrolling storm-puff hazard. */
  hazardKnockback: { vx: number; vy: number } | null;
};

/** Advance moving clouds, wispy/blink timers, bounce launches, and storm-puff hazard checks by `deltaSeconds`. */
export function stepSkyRuntime(
  runtime: SkyRuntime,
  player: { x: number; y: number; grounded: boolean; supportId: string | null },
  deltaSeconds: number,
  reducedMotion: boolean,
): SkyStepResult {
  const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
  const elapsed = runtime.elapsed + dt;
  const nextWispy: Record<string, WispyRuntime> = {};
  const nextBounceFlash: Record<string, number> = {};
  const nextPrevPos: Record<string, { x: number; y: number; prevY: number }> = {};
  let carry = { dx: 0, dy: 0 };
  let dissolvedUnderfoot = false;
  let bounceVelocity: number | null = null;

  for (const c of SKY_STAGES[runtime.stageId].clouds) {
    const pos = cloudPosAt(c, elapsed, reducedMotion);
    const prev = runtime.prevPos[c.id] ?? { x: c.x1, y: c.y, prevY: c.y };
    nextPrevPos[c.id] = { x: pos.x1, y: pos.y, prevY: prev.y };

    if (c.kind === "moving" && player.grounded && player.supportId === c.id) {
      carry = { dx: pos.x1 - prev.x, dy: pos.y - prev.y };
    }

    if (c.kind === "bounce") {
      const rem = Math.max(0, (runtime.bounceFlash[c.id] ?? 0) - dt);
      if (player.grounded && player.supportId === c.id) {
        bounceVelocity = BOUNCE_VELOCITY;
        nextBounceFlash[c.id] = BOUNCE_FLASH_S;
      } else {
        nextBounceFlash[c.id] = rem;
      }
    }

    if (c.kind === "blink") {
      const nextStatus = blinkStatusAt(c, elapsed, reducedMotion);
      if (nextStatus === "gone" && player.grounded && player.supportId === c.id) {
        dissolvedUnderfoot = true;
      }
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
    for (const h of activeSkyHazards(elapsed, reducedMotion, runtime.stageId)) {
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
    runtime: {
      stageId: runtime.stageId,
      elapsed,
      wispy: nextWispy,
      bounceFlash: nextBounceFlash,
      prevPos: nextPrevPos,
      hazardCooldown,
    },
    carry,
    dissolvedUnderfoot,
    bounceVelocity,
    hazardKnockback,
  };
}
