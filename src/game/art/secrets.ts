// The small secrets on the street: a sleeping cat on the Reyz roof and a folded note on the Atölye15 roof, plus the
// stepping crates (the piles are baked into the street's static layer by scenes/outside.ts). The cat wakes (opens its eyes and flicks its tail) when you land beside it.

import type { Platform } from "../engine/physics.ts";
import { PILES, PLATFORMS } from "../levels/outside.ts";
import { CREAM, INK } from "../render/palette.ts";
import { spriteToCanvas } from "../render/sprite.ts";
import { drawPile } from "./crates.ts";

const palette = { K: INK, e: CREAM };

// Miso, a black cat in profile, facing left, 15x8, lying on the roof line.
const CAT_ASLEEP = [
  "..K...K........",
  "..KKKKK........",
  ".KKKKKKKKKK....",
  ".KKeeKKKKKKKK..",
  "KKKKKKKKKKKKKK.",
  "KKKKKKKKKKKKKKK",
  "KKKKKKKKKKKKKKK",
  ".KKKKKKKKKKKKK.",
];
const CAT_AWAKE_A = [
  "..K...K........",
  "..KKKKK........",
  ".KeKKKeKKKK....",
  ".KKKKKKKKKKK...",
  "KKKKKKKKKKKKKK.",
  "KKKKKKKKKKKKKKK",
  "KKKKKKKKKKKKKKK",
  ".KKKKKKKKKKKKK.",
];
// Same cat with the tail up.
const CAT_AWAKE_B = [
  "..K...K.......K",
  "..KKKKK......KK",
  ".KeKKKeKKKK..K.",
  ".KKKKKKKKKKKKK.",
  "KKKKKKKKKKKKKK.",
  "KKKKKKKKKKKKKKK",
  "KKKKKKKKKKKKKKK",
  ".KKKKKKKKKKKKK.",
];
// A tiny "z" over the sleeper, every other beat.
const Z = ["KKK", "..K", ".K.", "KKK"];

const NOTE = ["KKKKKK", "KeeeeK", "KeKKeK", "KeeeeK", "KeKKeK", "KKKKKK"];

/** Every sprite grid in this file with its palette (checked by sprites.test.ts). */
export const secretSprites = { grids: [CAT_ASLEEP, CAT_AWAKE_A, CAT_AWAKE_B, Z, NOTE], palette };

// The platforms never change, so the two the secrets sit on are looked up once, not every frame.
const NOTE_TOOTH = PLATFORMS.find((p) => p.id === "atolye15-tooth-3");

/**
 * The note on the roof tooth, drawn after the hero so it peeks out in front of their feet instead of hiding behind
 * them when they stand on the tooth.
 */
export function drawNote(ctx: CanvasRenderingContext2D, offsetX: number, artY: number) {
  const tooth = NOTE_TOOTH;
  if (!tooth) return;
  const img = sprite("note", NOTE);
  ctx.drawImage(img, Math.round(offsetX + (tooth.x1 + tooth.x2) / 2 - img.width / 2), artY + tooth.y - img.height);
}

export type CatFrame = "asleep" | "asleep-z" | "awake-a" | "awake-b";

/** How the cat looks at `time` seconds; `awake` once you have landed beside it. */
export function catFrame(time: number, awake: boolean): CatFrame {
  if (awake) return Math.floor(time * 2.5) % 2 === 0 ? "awake-a" : "awake-b";
  return Math.floor(time / 1.2) % 2 === 0 ? "asleep" : "asleep-z";
}

export const CAT_W = 15;
/** From the Reyz roof's left end to the cat's centre. */
export const CAT_OFFSET = 50;
const WAKE_DISTANCE = 40;

/** Where the cat lies: on the Reyz roof platform, or undefined if that platform is missing. */
export function catSpot(platforms: readonly Platform[]): { x: number; y: number; platformId: string } | undefined {
  const roof = platforms.find((p) => p.id === "reyz-roof");
  return roof && { x: roof.x1 + CAT_OFFSET, y: roof.y, platformId: roof.id };
}

/** The cat wakes when you stand on its roof close to it. */
export function catAwake(player: { x: number; supportId: string | null }, spot: { x: number; platformId: string }): boolean {
  return player.supportId === spot.platformId && Math.abs(player.x - spot.x) < WAKE_DISTANCE;
}

const CAT_SPOT = catSpot(PLATFORMS);

// The hero stands beside her on the roof and is about this tall: her bubble sits above both of them.
const BUBBLE_CLEARANCE = 34;

/** Where the cat's bubble points while she is awake: over her head, clear of the hero. Undefined while she sleeps. */
export function catSpeaking(player: { x: number; supportId: string | null }): { x: number; y: number } | undefined {
  const spot = CAT_SPOT;
  return spot && catAwake(player, spot) ? { x: Math.round(spot.x - CAT_W / 2) + 4, y: spot.y - BUBBLE_CLEARANCE } : undefined;
}

const cache = new Map<string, HTMLCanvasElement>();
function sprite(key: string, rows: string[]): HTMLCanvasElement {
  let canvas = cache.get(key);
  if (!canvas) {
    canvas = spriteToCanvas(rows, palette);
    cache.set(key, canvas);
  }
  return canvas;
}

const CAT_FRAMES: Record<CatFrame, string[]> = {
  asleep: CAT_ASLEEP,
  "asleep-z": CAT_ASLEEP,
  "awake-a": CAT_AWAKE_A,
  "awake-b": CAT_AWAKE_B,
};

/** Draws the crate piles (static). `left` is the screen x of world x = 0, `groundY` the screen y of the ground line. */
export function drawPiles(ctx: CanvasRenderingContext2D, left: number, groundY: number) {
  for (const pile of PILES) drawPile(ctx, { ...pile, left: left + pile.left }, groundY);
}

/** Draws the sleeping or awake cat. `artY` is the screen y of world y = 0. */
export function drawCat(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  artY: number,
  time: number,
  player: { x: number; supportId: string | null },
) {
  const spot = CAT_SPOT;
  if (spot) {
    const frame = catFrame(time, catAwake(player, spot));
    const img = sprite(frame === "asleep-z" ? "asleep" : frame, CAT_FRAMES[frame]);
    const left = Math.round(offsetX + spot.x - CAT_W / 2);
    const top = artY + spot.y - img.height;
    ctx.drawImage(img, left, top);
    // On the far side from the Reyz prompt (centred over the door, left of the cat) so the two never overlap.
    if (frame === "asleep-z") ctx.drawImage(sprite("z", Z), left + CAT_W - 3, top - 6);
  }
}
