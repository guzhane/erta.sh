// Where a speech bubble goes: above the character's head, clear of the signpost and inside the screen, or beside the
// head when the screen is too short to hold it above. Pure geometry in CSS pixels, so it can be tested without a DOM.

export type Rect = { left: number; top: number; right: number; bottom: number };
export type Size = { w: number; h: number };
/**
 * `side` is set only when the bubble sits beside the head (to its right or left); `tail` is then a y offset.
 * `width` is set only when the bubble must be narrower than measured to fit beside the head.
 */
export type Placement = { left: number; top: number; tail: number; side?: "left" | "right"; width?: number };

// Space between the bubble's bottom edge and the head (room for the tail).
export const TAIL_GAP = 24;
// Air kept between the bubble and the sign.
export const SIGN_MARGIN = 8;
// Space between a bubble beside the head and the head, or a character it must not cover (room for the sideways tail).
export const SIDE_GAP = 24;
// The narrowest a bubble beside the head may get (about 20 characters a line) before it gives up and stays above.
export const MIN_SIDE_W = 200;
// The tail stays this far from the bubble's edges.
const TAIL_INSET = 20;

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * `head` is the top of the character's head. The bubble sits centered over it; if that would cover `sign`
 * it slides left of the sign (while the tail can still reach the head), else it rises above the sign.
 * The tail is the x offset inside the bubble that points at the head.
 *
 * When the screen is too short for that (the bubble plus the tail gap do not fit above the head), the bubble goes
 * beside the head instead: to the right if it fits, else to the left, level with the head as far as the screen
 * allows, and clear of the head and of every box in `avoid` (the hero, the speaker) that it sits level with. A side
 * that also clears the sign wins over one that does not, and a side where it keeps its width over one where it has to
 * narrow (`width`, never under MIN_SIDE_W). `tail` is then the y offset of the sideways tail. If neither side has
 * room, the bubble stays above, clamped to the top of the screen. `sideHead`, if given, is where a bubble beside the
 * head points instead of `head` (the cat's `head` is lifted to clear the hero beside her; sideways, her real head).
 */
export function bubblePlacement(
  screen: Size,
  head: { x: number; y: number },
  sign: Rect | null,
  bubble: Size,
  gutter: number,
  avoid: readonly Rect[] = [],
  sideHead: { x: number; y: number } = head,
): Placement {
  const maxLeft = Math.max(gutter, screen.w - bubble.w - gutter);
  const clampLeft = (value: number) => Math.min(maxLeft, Math.max(gutter, value));
  let left = clampLeft(head.x - bubble.w / 2);
  let bottom = head.y - TAIL_GAP;
  const rect = (l: number, b: number): Rect => ({ left: l, top: b - bubble.h, right: l + bubble.w, bottom: b });
  const signZone = sign && { ...sign, left: sign.left - SIGN_MARGIN, right: sign.right + SIGN_MARGIN };

  if (signZone && overlaps(rect(left, bottom), signZone)) {
    const slid = clampLeft(signZone.left - bubble.w);
    const clearOfSign = slid + bubble.w <= signZone.left;
    const tailReaches = head.x >= slid + TAIL_INSET && head.x <= slid + bubble.w - TAIL_INSET;
    if (clearOfSign && tailReaches) left = slid;
    else bottom = Math.min(bottom, signZone.top - SIGN_MARGIN);
  }

  if (bottom - bubble.h < gutter) {
    const beside = besideHead(screen, sideHead, signZone, bubble, gutter, avoid);
    if (beside) return beside;
  }

  const top = Math.max(gutter, bottom - bubble.h);
  const tail = Math.min(bubble.w - TAIL_INSET, Math.max(TAIL_INSET, head.x - left));
  return { left: Math.round(left), top: Math.round(top), tail: Math.round(tail) };
}

type Side = { side: "left" | "right"; left: number; top: number; w: number; h: number };

/**
 * The bubble beside the head, level with it as far as the screen allows; undefined if neither side has room for
 * even a `MIN_SIDE_W` wide bubble. A side with less room than the bubble's width gets a narrower bubble (`width`),
 * whose height is estimated from its area (the text rewraps into more lines).
 */
function besideHead(
  screen: Size,
  head: { x: number; y: number },
  signZone: Rect | null,
  bubble: Size,
  gutter: number,
  avoid: readonly Rect[],
): Placement | undefined {
  // Where a bubble of height `h` goes, and how much width it has on `side`.
  const layout = (side: Side["side"], h: number) => {
    const maxTop = Math.max(gutter, screen.h - h - gutter);
    const top = Math.min(maxTop, Math.max(gutter, head.y - h / 2));
    // Only what sits level with the bubble could be covered by it.
    const level = avoid.filter((box) => box.top < top + h && box.bottom > top);
    const start =
      side === "right"
        ? Math.max(head.x, ...level.map((box) => box.right)) + SIDE_GAP
        : Math.min(head.x, ...level.map((box) => box.left)) - SIDE_GAP;
    const room = side === "right" ? screen.w - gutter - start : start - gutter;
    return { top, start, room: Math.floor(room) };
  };
  const place = (side: Side["side"]): Side | undefined => {
    let h = bubble.h;
    let { top, start, room } = layout(side, h);
    let w = bubble.w;
    if (room < w) {
      // Narrower and so taller: lay it out again at the new height, which may bring other boxes level with it.
      w = room;
      h = Math.ceil((bubble.h * bubble.w) / Math.max(1, w));
      ({ top, start, room } = layout(side, h));
      w = Math.min(w, room);
    }
    if (w < Math.min(bubble.w, MIN_SIDE_W)) return undefined;
    return { side, left: side === "right" ? start : start - w, top, w, h };
  };
  const sides = [place("right"), place("left")].filter((item): item is Side => item !== undefined);
  const clearOfSign = (item: Side) =>
    !signZone || !overlaps({ left: item.left, top: item.top, right: item.left + item.w, bottom: item.top + item.h }, signZone);
  const full = (item: Side) => item.w === bubble.w;
  const chosen = sides.find((item) => clearOfSign(item) && full(item)) ?? sides.find(clearOfSign) ?? sides.find(full) ?? sides[0];
  if (!chosen) return undefined;
  const tail = Math.min(chosen.h - TAIL_INSET, Math.max(TAIL_INSET, head.y - chosen.top));
  const placement: Placement = {
    left: Math.round(chosen.left),
    top: Math.round(chosen.top),
    tail: Math.round(tail),
    side: chosen.side,
  };
  if (!full(chosen)) placement.width = chosen.w;
  return placement;
}

export type BubbleAnchor = "hero" | "npc";
type Point = { x: number; y: number };

/** Whose head the bubble's tail points at: the hero's (the intro) or the speaker's, for a stop that names "npc". */
export function bubbleAnchor(anchor: BubbleAnchor | undefined, hero: Point, npc: Point): Point {
  return anchor === "npc" ? npc : hero;
}
