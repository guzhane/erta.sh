// Where a speech bubble goes: above the character's head, clear of the signpost and inside the screen.
// Pure geometry in CSS pixels, so it can be tested without a DOM.

export type Rect = { left: number; top: number; right: number; bottom: number };
export type Size = { w: number; h: number };
export type Placement = { left: number; top: number; tail: number };

// Space between the bubble's bottom edge and the head (room for the tail).
export const TAIL_GAP = 24;
// Air kept between the bubble and the sign.
export const SIGN_MARGIN = 8;
// The tail stays this far from the bubble's side edges.
const TAIL_INSET = 20;

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * `head` is the top of the character's head. The bubble sits centered over it; if that would cover `sign`
 * it slides left of the sign (while the tail can still reach the head), else it rises above the sign.
 * The tail is the x offset inside the bubble that points at the head.
 */
export function bubblePlacement(
  screen: Size,
  head: { x: number; y: number },
  sign: Rect | null,
  bubble: Size,
  gutter: number,
): Placement {
  const maxLeft = Math.max(gutter, screen.w - bubble.w - gutter);
  const clampLeft = (value: number) => Math.min(maxLeft, Math.max(gutter, value));
  let left = clampLeft(head.x - bubble.w / 2);
  let bottom = head.y - TAIL_GAP;
  const rect = (l: number, b: number): Rect => ({ left: l, top: b - bubble.h, right: l + bubble.w, bottom: b });

  if (sign && overlaps(rect(left, bottom), { ...sign, left: sign.left - SIGN_MARGIN, right: sign.right + SIGN_MARGIN })) {
    const slid = clampLeft(sign.left - SIGN_MARGIN - bubble.w);
    const clearOfSign = slid + bubble.w <= sign.left - SIGN_MARGIN;
    const tailReaches = head.x >= slid + TAIL_INSET && head.x <= slid + bubble.w - TAIL_INSET;
    if (clearOfSign && tailReaches) left = slid;
    else bottom = Math.min(bottom, sign.top - SIGN_MARGIN);
  }

  const top = Math.max(gutter, bottom - bubble.h);
  const tail = Math.min(bubble.w - TAIL_INSET, Math.max(TAIL_INSET, head.x - left));
  return { left: Math.round(left), top: Math.round(top), tail: Math.round(tail) };
}

export type BubbleAnchor = "hero" | "npc";
type Point = { x: number; y: number };

/** Whose head the bubble's tail points at: the hero's (the intro) or the speaker's, for a stop that names "npc". */
export function bubbleAnchor(anchor: BubbleAnchor | undefined, hero: Point, npc: Point): Point {
  return anchor === "npc" ? npc : hero;
}
