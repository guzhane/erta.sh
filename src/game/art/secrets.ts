// The small secrets on the street: a sleeping cat on the Reyz roof, plus the
// stepping crates (the piles are baked into the street's static layer by scenes/outside.ts). The cat wakes (opens its eyes and flicks its tail) when you land beside it.

import type { Platform } from "../engine/physics.ts";
import { PILES, PLATFORMS } from "../levels/outside.ts";
import { inked } from "../render/dither.ts";
import { CREAM, INK } from "../render/palette.ts";
import { sprite } from "../render/sprite.ts";
import { drawPile } from "./crates.ts";

const palette = { K: INK, e: CREAM };

// Fills coat placeholders in a sprite mask with ordered Bayer dither (`g` lit grey, `s` shaded back/rump),
// keeping outlines (`K`), eyes (`e`), and transparency (`.`) untouched.
const COAT_TONE = 8;
const SHADE_TONE = 10;
function ditherCat(mask: readonly string[]): string[] {
  return mask.map((row, y) =>
    [...row]
      .map((ch, x) => {
        if (ch === "g") return inked(x, y, COAT_TONE) ? "K" : "e";
        if (ch === "s") return inked(x, y, SHADE_TONE) ? "K" : "e";
        return ch;
      })
      .join(""),
  );
}

// Miso, a grey Scottish fold facing left, 20x12, lying on the roof line: round crown with folded-flat ears,
// dithered grey coat inside a 1px ink outline, and big cream eyes when awake (closed dark lines when asleep).
const CAT_ASLEEP = ditherCat([
  "...KKKKK............",
  ".KKgggggKK..........",
  "KgKgggggKgK.........",
  "KKgggggggKK.........",
  "KgggggggggK.........",
  "KggggggggggKKKKK....",
  "KeKKegeKKeKgggssKK..",
  ".KgeeKeegKgggssssK..",
  ".KggggggKssssssssK..",
  "..KKKKKKsssssssssKK.",
  ".KggggggssssssssssKK",
  ".KKKKKKKKKKKKKKKKKKK",
]);
const CAT_AWAKE_A = ditherCat([
  "...KKKKK............",
  ".KKgggggKK..........",
  "KgKgggggKgK.........",
  "KKgggggggKK.........",
  "KKKggggKKgK.........",
  "KeeKggKeeKgKKKKK....",
  "KeeKggKeeKggggssKK..",
  ".KKggKgKKggggssssK..",
  ".KggggggKssssssssK..",
  "..KKKKKKsssssssssKK.",
  ".KggggggssssssssssKK",
  ".KKKKKKKKKKKKKKKKKKK",
]);
// Same cat with the tail flicked up.
const CAT_AWAKE_B = ditherCat([
  "...KKKKK............",
  ".KKgggggKK.....KK...",
  "KgKgggggKgK.....KK..",
  "KKgggggggKK......KK.",
  "KKKggggKKgK.......K.",
  "KeeKggKeeKgKKKKK..K.",
  "KeeKggKeeKggggssKK.K",
  ".KKggKgKKggggssssKKK",
  ".KggggggKssssssssK..",
  "..KKKKKKsssssssssK..",
  ".KggggggsssssssssK..",
  ".KKKKKKKKKKKKKKKKK..",
]);
// A tiny "z" over the sleeper, every other beat.
const Z = ["KKK", "..K", ".K.", "KKK"];

/** Every sprite grid in this file with its palette (checked by sprites.test.ts). */
export const secretSprites = { grids: [CAT_ASLEEP, CAT_AWAKE_A, CAT_AWAKE_B, Z], palette };

export type CatFrame = "asleep" | "asleep-z" | "awake-a" | "awake-b";

/** How the cat looks at `time` seconds; `awake` once you have landed beside it. */
export function catFrame(time: number, awake: boolean): CatFrame {
  if (awake) return Math.floor(time * 2.5) % 2 === 0 ? "awake-a" : "awake-b";
  return Math.floor(time / 1.2) % 2 === 0 ? "asleep" : "asleep-z";
}

const CAT_W = CAT_ASLEEP[0].length;
// Horizontal offset from Miso's sprite left edge to the middle of her head (for bubble and ear placement).
const CAT_HEAD_DX = 5;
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

// The platforms never change, so the cat's spot is looked up once, not every frame.
const CAT_SPOT = catSpot(PLATFORMS);

// The hero stands beside her on the roof and is about this tall: her bubble sits above both of them.
const BUBBLE_CLEARANCE = 34;

/** Where the cat's bubble points while she is awake: over her head, clear of the hero. Undefined while she sleeps. */
export function catSpeaking(player: { x: number; supportId: string | null }): { x: number; y: number } | undefined {
  const spot = CAT_SPOT;
  return spot && catAwake(player, spot)
    ? { x: Math.round(spot.x - CAT_W / 2) + CAT_HEAD_DX, y: spot.y - BUBBLE_CLEARANCE }
    : undefined;
}

/** The cat's box in world pixels (the speech bubble keeps clear of it), or undefined if the Reyz roof is missing. */
export function catBox(): { left: number; top: number; right: number; bottom: number } | undefined {
  const spot = CAT_SPOT;
  if (!spot) return undefined;
  const left = Math.round(spot.x - CAT_W / 2);
  return { left, top: spot.y - CAT_AWAKE_B.length, right: left + CAT_W, bottom: spot.y };
}

/** Where the E prompt's pointer sits above Miso when awake, leaving two clear rows above her head and flicked tail. */
export function catPromptSpot(): { x: number; y: number } | undefined {
  const spot = CAT_SPOT;
  const box = catBox();
  return spot && box ? { x: spot.x, y: box.top - 3 } : undefined;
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
    const img = sprite(CAT_FRAMES[frame], palette);
    const left = Math.round(offsetX + spot.x - CAT_W / 2);
    const top = artY + spot.y - img.height;
    ctx.drawImage(img, left, top);
    // On the far side from the Reyz prompt (centred over the door, left of the cat) so the two never overlap.
    if (frame === "asleep-z") ctx.drawImage(sprite(Z, palette), left + CAT_W - 3, top - 6);
  }
}
