// Keeping Tab inside a dialog (a stop's panel, the desktop) as a pure decision; main.ts does the focusing.

/**
 * Where Tab should go instead of where the browser would send it, as an index into the dialog's focusable items, or
 * null to leave the key to the browser. `index` is the focused item's place in that list (-1 when focus is on
 * something else, such as the dialog's heading) and `inside` whether focus is in the dialog at all. Tab wraps from the
 * last item to the first and Shift+Tab from the first to the last; from outside the dialog, Tab enters at the first.
 */
export function tabWrap(count: number, index: number, shiftKey: boolean, inside: boolean): number | null {
  const last = count - 1;
  if (shiftKey) return index <= 0 ? Math.max(last, 0) : null;
  return index === last || !inside ? 0 : null;
}
