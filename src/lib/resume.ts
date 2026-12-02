// Pure helpers for the resume. No astro: imports, so `node --test` can run them.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Jobs are stored newest last (the walk order); the resume lists them newest first. Returns a new array.
 * It only reverses, so it also takes the job stops of the walk. Blog posts are sorted by date instead: `newestFirst`
 * in lib/posts.ts.
 */
export function jobsNewestFirst<T>(jobs: readonly T[]): T[] {
  return [...jobs].reverse();
}

/** "Jun 2014" becomes "2014-06", for `<time datetime>`. Anything else (such as "Present") gives null. */
export function monthToIso(text: string): string | null {
  const match = /^([A-Za-z]{3}) (\d{4})$/.exec(text.trim());
  if (!match) return null;
  const month = MONTHS.indexOf(match[1]);
  if (month < 0) return null;
  return `${match[2]}-${String(month + 1).padStart(2, "0")}`;
}

export interface DatePart {
  text: string;
  iso: string | null;
}

/** Splits "Jun 2014 – Feb 2021" into its two ends. A single date gives one part. */
export function splitDates(dates: string): DatePart[] {
  return dates
    .split(/\s+[–-]\s+/)
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ text, iso: monthToIso(text) }));
}

/** Role line for a stop panel or /about: arrow journey for multiple prior roles, else "Role (promoted from …)". */
export function formatRoleLine(role: string, previousRoles?: readonly string[]): string {
  if (!previousRoles?.length) return role;
  if (previousRoles.length === 1) return `${role} (promoted from ${previousRoles[0]})`;
  return [...previousRoles, role].join(" → ");
}

/** Progression suffix for a resume entry's meta line (after the dates), or null when there are no prior roles. */
export function formatRoleHistory(role: string, previousRoles?: readonly string[]): string | null {
  if (!previousRoles?.length) return null;
  if (previousRoles.length === 1) return `promoted from ${previousRoles[0]}`;
  return [...previousRoles, role].join(" → ");
}
