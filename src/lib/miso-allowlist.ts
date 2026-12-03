// Shared Ask Miso navigation allowlist and action validation/sanitization.
// Imports only lightweight slug/id metadata so client JS stays lean.

import { jobs } from "../data/jobs.ts";
import { misoPostSlugs } from "../data/miso-post-slugs.ts";
import { profile } from "../data/profile.ts";
import { projects } from "../data/projects.ts";
import { talks } from "../data/talks.ts";

/** Exact stop IDs in `outside.ts` and `office.ts` that Miso's "Show me" button may navigate to. */
export const STOP_TARGETS = [
  "office",
  ...jobs.map((job) => job.id),
  ...projects.map((project) => project.id),
  ...talks.map((talk) => talk.id),
  "computer",
] as const;

/** Exact site-internal page and asset paths that Miso's "Show me" button may open. */
export const PAGE_TARGETS = [
  "/about/",
  "/plain/",
  "/resume/",
  "/blog/",
  ...misoPostSlugs.map((slug) => `/blog/${slug}/`),
  profile.cv.href,
] as const;

export type StopTarget = (typeof STOP_TARGETS)[number];
export type PageTarget = (typeof PAGE_TARGETS)[number];

export type MisoAction =
  | { type: "none" }
  | { type: "go_to_stop"; target: StopTarget }
  | { type: "open_page"; target: PageTarget };

export type MisoNavAction = Exclude<MisoAction, { type: "none" }>;

export type MisoAllowlist = {
  stops: ReadonlySet<string>;
  pages: ReadonlySet<string>;
};

const STOP_TARGET_SET: ReadonlySet<string> = new Set(STOP_TARGETS);
const PAGE_TARGET_SET: ReadonlySet<string> = new Set(PAGE_TARGETS);

/** Shared allowlist compatible with `src/game/miso-client.ts`. */
export const MISO_ALLOWLIST: MisoAllowlist = {
  stops: STOP_TARGET_SET,
  pages: PAGE_TARGET_SET,
};

// Finite lookup table mapping canonical page paths (and exact no-trailing-slash directory aliases) to PAGE_TARGETS.
const PAGE_TARGET_ALIASES: ReadonlyMap<string, PageTarget> = (() => {
  const map = new Map<string, PageTarget>();
  for (const target of PAGE_TARGETS) {
    map.set(target, target);
    if (target.length > 1 && target.endsWith("/")) {
      map.set(target.slice(0, -1), target);
    }
  }
  return map;
})();

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Strict type guard verifying `raw` is a canonical allowlisted `MisoAction`. */
export function isAllowedAction(raw: unknown): raw is MisoAction {
  if (!isPlainRecord(raw)) return false;
  if (!Object.hasOwn(raw, "type") || typeof raw.type !== "string") return false;

  if (raw.type === "none") {
    return !Object.hasOwn(raw, "target") || raw.target === undefined;
  }

  if (!Object.hasOwn(raw, "target") || typeof raw.target !== "string") return false;
  if (raw.type === "go_to_stop") return STOP_TARGET_SET.has(raw.target);
  if (raw.type === "open_page") return PAGE_TARGET_SET.has(raw.target);
  return false;
}

/**
 * Validates and normalizes any model-supplied action against the strict allowlist.
 * Normalizes `{ type: "none", target?: "" | null }` and missing trailing slashes on directory routes;
 * drops anything invalid or off-allowlist to `{ type: "none" }`.
 */
export function sanitizeMisoAction(raw: unknown): MisoAction {
  if (!isPlainRecord(raw)) return { type: "none" };
  if (!Object.hasOwn(raw, "type") || typeof raw.type !== "string") return { type: "none" };

  if (raw.type === "none") return { type: "none" };
  if (!Object.hasOwn(raw, "target") || typeof raw.target !== "string") return { type: "none" };

  const target = raw.target.trim();
  if (!target) return { type: "none" };

  if (raw.type === "go_to_stop" && STOP_TARGET_SET.has(target)) {
    return { type: "go_to_stop", target };
  }

  if (raw.type === "open_page") {
    const canonical = PAGE_TARGET_ALIASES.get(target);
    if (canonical) return { type: "open_page", target: canonical };
  }

  return { type: "none" };
}
