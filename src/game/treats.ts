// Daily cat-treat state, localStorage persistence, and pickup hit testing.
// Pure logic (no DOM or window references) so it runs in node --test.

export const TREATS_STORAGE_KEY = "erta.treats";
export const TREAT_COUNT = 5;

export const TREAT_PICKUP_RX = 10;
export const TREAT_PICKUP_H = 6;
export const HERO_PICKUP_H = 31;

export type TreatState = {
  day: string;
  found: readonly string[];
  spent: number;
};

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type TreatSpot = {
  id: string;
  x: number;
  y: number;
  /** Visual baseline row when different from the physics platform row (e.g. a sloped roof peak). */
  drawY?: number;
  platformId?: string;
};

/** Local calendar date formatted as YYYY-MM-DD (never UTC, so treats reset at local midnight). */
export function localDay(now: Date = new Date()): string {
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function emptyTreats(day: string): TreatState {
  return { day, found: [], spent: 0 };
}

export function available(state: TreatState): number {
  return Math.max(0, state.found.length - state.spent);
}

/** Counter appears once the visitor finds their first treat of the day, even if they spend all of them. */
export function shouldShowTreatCounter(state: TreatState): boolean {
  return state.found.length > 0;
}

export function hasFound(state: TreatState, id: string): boolean {
  return state.found.includes(id);
}

/** Record finding a treat; ignores blank or already-found ids without mutating `state`. */
export function pickUp(state: TreatState, id: string): { state: TreatState; picked: boolean } {
  const trimmed = id.trim();
  if (!trimmed || state.found.includes(trimmed)) return { state, picked: false };
  return { state: { ...state, found: [...state.found, trimmed] }, picked: true };
}

/** Spend one available treat; returns `spent: false` when none remain. */
export function spend(state: TreatState): { state: TreatState; spent: boolean } {
  if (available(state) === 0) return { state, spent: false };
  return { state: { ...state, spent: state.spent + 1 }, spent: true };
}

/** Return one spent treat (e.g. when a request fails), clamped at zero. */
export function refund(state: TreatState): TreatState {
  if (state.spent <= 0) return state.spent === 0 ? state : { ...state, spent: 0 };
  return { ...state, spent: state.spent - 1 };
}

/** Reset treats if the stored day does not match `today`. */
export function resetIfNewDay(state: TreatState, today: string): TreatState {
  return state.day !== today ? emptyTreats(today) : state;
}

/** Load and validate today's treats from storage, falling back to an empty state on any error or stale day. */
export function loadTreats(storage: StorageLike | null | undefined, today: string): TreatState {
  if (!storage) return emptyTreats(today);
  try {
    const raw = storage.getItem(TREATS_STORAGE_KEY);
    if (!raw) return emptyTreats(today);
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return emptyTreats(today);

    const record = parsed as Record<string, unknown>;
    if (record.day !== today || !Array.isArray(record.found)) return emptyTreats(today);

    const found: string[] = [];
    const seen = new Set<string>();
    for (const item of record.found) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      found.push(trimmed);
    }

    const rawSpent = record.spent;
    const spent =
      typeof rawSpent === "number" && Number.isInteger(rawSpent) && rawSpent > 0 ? Math.min(rawSpent, found.length) : 0;

    return { day: today, found, spent };
  } catch {
    return emptyTreats(today);
  }
}

/** Persist treats to storage; returns false if storage is unavailable or throws. */
export function saveTreats(storage: StorageLike | null | undefined, state: TreatState): boolean {
  if (!storage) return false;
  try {
    storage.setItem(TREATS_STORAGE_KEY, JSON.stringify({ day: state.day, found: [...state.found], spent: state.spent }));
    return true;
  } catch {
    return false;
  }
}

/** Whether the player's pickup box `[y - HERO_PICKUP_H, y]` overlaps a treat `[y - TREAT_PICKUP_H, y]`. */
export function treatTouched(player: { x: number; y: number }, treat: { x: number; y: number }): boolean {
  if (Math.abs(player.x - treat.x) > TREAT_PICKUP_RX) return false;
  return player.y >= treat.y - TREAT_PICKUP_H && player.y - HERO_PICKUP_H <= treat.y;
}

/** Return unfound treat spots touched by `player`. */
export function findPickedTreats(player: { x: number; y: number }, spots: readonly TreatSpot[], state: TreatState): TreatSpot[] {
  return spots.filter((spot) => !hasFound(state, spot.id) && treatTouched(player, spot));
}
