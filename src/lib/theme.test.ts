import assert from "node:assert/strict";
import test from "node:test";
import {
  loadThemePreference,
  parseThemePreference,
  resolveTheme,
  saveThemePreference,
  THEME_KEY,
  type ThemeStorage,
  toggleTheme,
} from "./theme.ts";

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test("parseThemePreference accepts only light or dark", () => {
  assert.equal(parseThemePreference("light"), "light");
  assert.equal(parseThemePreference("dark"), "dark");
  assert.equal(parseThemePreference("auto"), null);
  assert.equal(parseThemePreference(""), null);
  assert.equal(parseThemePreference(null), null);
  assert.equal(parseThemePreference(undefined), null);
});

test("resolveTheme defaults to light when no override is saved", () => {
  assert.equal(resolveTheme(null), "light");
  assert.equal(resolveTheme("light"), "light");
  assert.equal(resolveTheme("dark"), "dark");
});

test("toggleTheme flips from light default to dark override and back to default", () => {
  assert.deepEqual(toggleTheme(null), { theme: "dark", preference: "dark" });
  assert.deepEqual(toggleTheme("light"), { theme: "dark", preference: "dark" });
  assert.deepEqual(toggleTheme("dark"), { theme: "light", preference: null });
});

test("loadThemePreference and saveThemePreference handle storage and failures gracefully", () => {
  const storage = memoryStorage();
  assert.equal(loadThemePreference(storage), null);

  saveThemePreference(storage, "dark");
  assert.equal(storage.getItem(THEME_KEY), "dark");
  assert.equal(loadThemePreference(storage), "dark");

  saveThemePreference(storage, null);
  assert.equal(storage.getItem(THEME_KEY), null);
  assert.equal(loadThemePreference(storage), null);

  const throwing: ThemeStorage = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("blocked");
    },
    removeItem() {
      throw new Error("blocked");
    },
  };
  assert.equal(loadThemePreference(throwing), null);
  assert.doesNotThrow(() => saveThemePreference(throwing, "dark"));
  assert.doesNotThrow(() => saveThemePreference(null, "light"));
});
