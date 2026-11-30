// Reads a numeric query parameter (?x=300). Null when it is missing, empty or not a number.

export function numberParam(search: string, name: string): number | null {
  const raw = new URLSearchParams(search).get(name);
  if (raw === null || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}
