// Pure theme state helpers: defaults to light mode and toggles between light and dark
// without hardcoding browser globals.

export type Theme = "light" | "dark";
export type ThemePreference = Theme | null;

export const THEME_KEY = "erta.theme";

export type ThemeStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

/** Parses a stored theme string into a valid preference, or null (default light). */
export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  return raw === "light" || raw === "dark" ? raw : null;
}

/** Reads the saved theme override from storage, or null when unset or unavailable. */
export function loadThemePreference(storage: ThemeStorage | null): ThemePreference {
  if (!storage) return null;
  try {
    return parseThemePreference(storage.getItem(THEME_KEY));
  } catch {
    return null;
  }
}

/** Resolves the effective theme, defaulting to light when no override is saved. */
export function resolveTheme(preference: ThemePreference): Theme {
  return preference === "dark" ? "dark" : "light";
}

/** Toggles between light (default, stored as null) and dark (stored as "dark"). */
export function toggleTheme(preference: ThemePreference): { theme: Theme; preference: ThemePreference } {
  const next: Theme = resolveTheme(preference) === "dark" ? "light" : "dark";
  return { theme: next, preference: next === "dark" ? "dark" : null };
}

/** Persists a theme override, or clears it when returning to the light default. */
export function saveThemePreference(storage: ThemeStorage | null, preference: ThemePreference): void {
  if (!storage) return;
  try {
    if (preference === null) storage.removeItem(THEME_KEY);
    else storage.setItem(THEME_KEY, preference);
  } catch {
    // Ignore storage errors (private mode, blocked storage).
  }
}
