export type Direction = -1 | 0 | 1;

export function isMovementKey(key: string): boolean {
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
  const normalized = new Set([...keys].map((key) => key.toLowerCase()));
  const left = normalized.has("a") || normalized.has("arrowleft");
  const right = normalized.has("d") || normalized.has("arrowright");
  return (Number(right) - Number(left)) as Direction;
}

export function advancePlayer(
  position: number,
  direction: Direction,
  deltaSeconds: number,
  speed: number,
  min: number,
  max: number,
): number {
  const elapsed = Math.min(Math.max(deltaSeconds, 0), 0.05);
  return Math.min(max, Math.max(min, position + direction * speed * elapsed));
}

export function cameraForPlayer(
  playerCenter: number,
  facing: -1 | 1,
  viewportWidth: number,
  worldWidth: number,
  reducedMotion: boolean,
  previousCamera: number,
): number {
  const maxCamera = Math.max(0, worldWidth - viewportWidth);
  const target = Math.min(maxCamera, Math.max(0, playerCenter + facing * 24 - viewportWidth / 2));
  return reducedMotion ? target : previousCamera + (target - previousCamera) * 0.12;
}

export function activeStop<T extends { centerX: number }>(stops: readonly T[], playerX: number, range: number): T | undefined {
  return stops
    .map((stop) => ({ stop, distance: Math.abs(stop.centerX - playerX) }))
    .filter(({ distance }) => distance < range)
    .sort((a, b) => a.distance - b.distance)[0]?.stop;
}
