// Pure helpers for blog posts. No astro: imports, so `node --test` can run them.

interface Dated {
  data: { publishedAt: Date };
}

/** Newest first. Returns a new array. */
export function newestFirst<T extends Dated>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) => b.data.publishedAt.getTime() - a.data.publishedAt.getTime());
}

/** "20 June 2026". Frontmatter dates are parsed as UTC midnight, so format in UTC too. */
export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** "2026-06-20", for `<time datetime>`. */
export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
