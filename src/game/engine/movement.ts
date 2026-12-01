export type Direction = -1 | 0 | 1;

function isMovementKey(key: string): boolean {
  return ["a", "d", "arrowleft", "arrowright"].includes(key.toLowerCase());
}

export function isJumpKey(key: string): boolean {
  return ["w", " ", "arrowup"].includes(key.toLowerCase());
}

export function isDropKey(key: string): boolean {
  return ["s", "arrowdown"].includes(key.toLowerCase());
}

export function isGameKey(key: string): boolean {
  return isMovementKey(key) || isJumpKey(key) || isDropKey(key);
}

export function jumpHeld(keys: ReadonlySet<string>): boolean {
  return [...keys].some(isJumpKey);
}

export function updateMovementKeys(keys: Set<string>, key: string, pressed: boolean): void {
  const normalized = key.toLowerCase();
  if (pressed) keys.add(normalized);
  else keys.delete(normalized);
}

export function pauseMovementForFocus(keys: Set<string>, tagName: string, contentEditable: boolean): boolean {
  const interactive = ["A", "BUTTON", "INPUT", "TEXTAREA", "SELECT"].includes(tagName.toUpperCase()) || contentEditable;
  if (interactive) keys.clear();
  return interactive;
}

export function movementDirection(keys: ReadonlySet<string>): Direction {
  let left = false;
  let right = false;
  for (const held of keys) {
    const key = held.toLowerCase();
    if (key === "a" || key === "arrowleft") left = true;
    else if (key === "d" || key === "arrowright") right = true;
  }
  return (Number(right) - Number(left)) as Direction;
}

/**
 * How fast the camera closes on its target, per second: the gap shrinks by exp(-CAMERA_RATE * t). Chosen so a 60 Hz
 * frame closes 12% of it, as the per-frame easing did; 90% of a gap closes in ln(10) / CAMERA_RATE, about 0.3 s.
 */
export const CAMERA_RATE = -60 * Math.log(1 - 0.12);

/** deltaSeconds is the real time since the last call, so the easing is the same at any frame rate. */
export function cameraForPlayer(
  playerCenter: number,
  facing: -1 | 1,
  viewportWidth: number,
  worldWidth: number,
  reducedMotion: boolean,
  previousCamera: number,
  deltaSeconds: number,
): number {
  const maxCamera = Math.max(0, worldWidth - viewportWidth);
  const target = Math.min(maxCamera, Math.max(0, playerCenter + facing * 24 - viewportWidth / 2));
  if (reducedMotion) return target;
  return previousCamera + (target - previousCamera) * (1 - Math.exp(-CAMERA_RATE * Math.max(0, deltaSeconds)));
}

export function activeStop<T extends { centerX: number }>(stops: readonly T[], playerX: number, range: number): T | undefined {
  return stops
    .map((stop) => ({ stop, distance: Math.abs(stop.centerX - playerX) }))
    .filter(({ distance }) => distance < range)
    .sort((a, b) => a.distance - b.distance)[0]?.stop;
}
