#!/usr/bin/env node
// Prints an anonymous gameplay report from the telemetry `events` table in D1. Read-only.
//
//   pnpm analytics                    last 30 days, production D1 (erta-sh-miso)
//   pnpm analytics --days 7           last 7 days
//   pnpm analytics:staging            staging D1 (erta-sh-miso-staging)
//   node scripts/analytics.mjs --local   local D1 (wrangler dev state)
//
// Queries run through `pnpm dlx wrangler@4.169.1 d1 execute`, the same way `miso:questions` does. Every query is one
// statement in a single call, and the SQL only ever contains the cutoff date we computed ourselves.
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { STREET_ZONES } from "../src/lib/telemetry-schema.ts";

const WRANGLER = "wrangler@4.169.1";
const PRODUCTION_DB = "erta-sh-miso";
const STAGING_DB = "erta-sh-miso-staging";
const DEFAULT_DAYS = 30;
const DAY_MS = 86_400_000;
const MAX_BUFFER = 64 * 1024 * 1024;

// Known values, shown in this order even when a visit count is zero, so the funnels read left to right.
const SCENES = ["office", "sky", "roke"];
const TREATS = ["yonelis-ridge", "reyz-roof", "quest-recruiter", "quest-pig", "quest-stagehand"];
const QUEST_MILESTONES = [
  "fisherman",
  "recruiter_start",
  "recruiter_wrong",
  "recruiter_right",
  "pig",
  "stagehand",
  "warrior_shortcut",
  "sparrowhawk",
  "lookfar",
];
const RADIO_STATES = ["on", "off"];
const MISO_STEPS = ["wake_empty", "wake_treats", "open_dialog", "ask_sent", "action_click"];
const TARGET_EVENT_TYPES = [
  "zone_reached",
  "scene_enter",
  "desktop_open",
  "treat_found",
  "quest_event",
  "radio_toggle",
  "stop_open",
  "desktop_window",
  "desktop_blog_post",
  "desktop_link",
  "miso_event",
];

const USAGE = `Usage: pnpm analytics [--days <N>] [--staging] [--local]

Anonymous gameplay report from the D1 "events" table. Read-only.

Options:
  --days <N>   Look back N days (positive integer, default ${DEFAULT_DAYS})
  --staging    Read ${STAGING_DB} instead of ${PRODUCTION_DB}
  --local      Read the local D1 database instead of the remote one
  -h, --help   Show this help and exit

Shortcuts: pnpm analytics:staging
`;

class UsageError extends Error {}

function parseOptions(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      days: { type: "string" },
      staging: { type: "boolean" },
      local: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.help) return { help: true };
  const raw = values.days ?? String(DEFAULT_DAYS);
  if (!/^[1-9]\d*$/.test(raw)) throw new UsageError(`--days must be a positive integer, got "${raw}".`);
  return {
    help: false,
    days: Number(raw),
    database: values.staging ? STAGING_DB : PRODUCTION_DB,
    local: Boolean(values.local),
  };
}

/** Quotes a value as a SQL string literal. Only used on values this script builds itself. */
function sqlString(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

function buildStatements(since) {
  const inWindow = `received_at >= ${sqlString(since)}`;
  const targetTypes = TARGET_EVENT_TYPES.map(sqlString).join(", ");
  return [
    `SELECT COUNT(DISTINCT visit_id) AS visits, COUNT(*) AS events FROM events WHERE ${inWindow}`,
    `SELECT json_extract(meta, '$.viewport') AS value, COUNT(DISTINCT visit_id) AS visits FROM events WHERE ${inWindow} AND event_type = 'session_start' GROUP BY value`,
    `SELECT json_extract(meta, '$.input') AS value, COUNT(DISTINCT visit_id) AS visits FROM events WHERE ${inWindow} AND event_type = 'session_start' GROUP BY value`,
    `SELECT event_type, COUNT(DISTINCT visit_id) AS visits FROM events WHERE ${inWindow} GROUP BY event_type`,
    `SELECT event_type, target, COUNT(DISTINCT visit_id) AS visits FROM events WHERE ${inWindow} AND event_type IN (${targetTypes}) GROUP BY event_type, target`,
  ];
}

/** Parses `wrangler ... --json` output into one row list per statement. */
function parseWranglerJson(stdout, expected) {
  // Wrangler may print notices before the JSON; the array starts at the first line that begins with "[".
  const start = stdout.search(/^\[/m);
  const parsed = JSON.parse(start === -1 ? stdout : stdout.slice(start));
  if (!Array.isArray(parsed) || parsed.length !== expected) {
    throw new Error(`Expected ${expected} query results from wrangler, got ${Array.isArray(parsed) ? parsed.length : 0}.`);
  }
  return parsed.map((result) => {
    if (!result.success) throw new Error("A D1 query reported failure.");
    return result.results ?? [];
  });
}

function runQueries({ database, local }, statements) {
  const sql = statements.map((statement) => `${statement};`).join("\n");
  const stdout = execFileSync(
    "pnpm",
    ["dlx", WRANGLER, "d1", "execute", database, local ? "--local" : "--remote", "--json", "--command", sql],
    { encoding: "utf8", maxBuffer: MAX_BUFFER, stdio: ["ignore", "pipe", "pipe"] },
  );
  return parseWranglerJson(stdout, statements.length);
}

// ---- Pure aggregation and formatting ----

/** Turns rows of { event_type, target, visits } into a Map of event type to (target to visits). */
function groupByTarget(rows) {
  const byType = new Map();
  for (const { event_type: type, target, visits } of rows) {
    if (!byType.has(type)) byType.set(type, new Map());
    byType.get(type).set(target ?? "", visits);
  }
  return byType;
}

function byVisitsDesc(a, b) {
  return b.visits - a.visits || a.label.localeCompare(b.label);
}

/** Rows for `order` first (zero if unseen), then any other seen targets, most visits first. */
function ordered(counts = new Map(), order = []) {
  const known = order.map((label) => ({ label, visits: counts.get(label) ?? 0 }));
  const extra = [...counts]
    .filter(([label]) => !order.includes(label))
    .map(([label, visits]) => ({ label: label || "(no target)", visits }))
    .sort(byVisitsDesc);
  return [...known, ...extra];
}

/** Turns a list of { value, visits } rows into a Map, dropping the null rows that old or unknown events produce. */
function countMap(rows) {
  return new Map(rows.filter((row) => row.value !== null).map((row) => [row.value, row.visits]));
}

function percent(visits, total) {
  if (total === 0) return "0.0%";
  return `${((visits / total) * 100).toFixed(1)}%`;
}

const formatCount = (value) => value.toLocaleString("en-US");

/** Formats rows as aligned lines: label, count, and share of `total` visits. */
function formatRows(rows, total, indent = "  ") {
  if (rows.length === 0) return [`${indent}none yet`];
  const labelWidth = Math.max(...rows.map((row) => row.label.length));
  const countWidth = Math.max(...rows.map((row) => formatCount(row.visits).length));
  return rows.map(
    (row) =>
      `${indent}${row.label.padEnd(labelWidth)}  ${formatCount(row.visits).padStart(countWidth)}  ${percent(row.visits, total).padStart(6)}`,
  );
}

function section(title, lines) {
  return [title, ...lines, ""];
}

function subsection(title, rows, total) {
  return [`  ${title}`, ...formatRows(rows, total, "    ")];
}

function buildReport({ days, database, local, since, now }, [overviewRows, viewportRows, inputRows, typeRows, targetRows]) {
  const overview = overviewRows[0] ?? { visits: 0, events: 0 };
  const total = overview.visits;
  if (total === 0) return [`No telemetry events in the last ${days} ${days === 1 ? "day" : "days"}.`];

  const typeTotals = new Map(typeRows.map((row) => [row.event_type, row.visits]));
  const targets = groupByTarget(targetRows);
  const seen = (type, order) => ordered(targets.get(type), order);
  const visitsOf = (type) => typeTotals.get(type) ?? 0;

  const lines = [
    `erta.sh gameplay telemetry, last ${days} ${days === 1 ? "day" : "days"}`,
    `Database  ${database} (${local ? "local" : "remote"})`,
    `Window    ${since.slice(0, 10)} to ${now.toISOString().slice(0, 10)} (UTC)`,
    "",
    ...section("Overview", [
      `  Visits                 ${formatCount(total)}`,
      `  Events                 ${formatCount(overview.events)}`,
      ...formatRows([{ label: "Visits that moved", visits: visitsOf("first_move") }], total),
      "  Device (viewport)",
      ...formatRows(ordered(countMap(viewportRows), ["desktop", "mobile"]), total, "    "),
      "  Input",
      ...formatRows(ordered(countMap(inputRows), ["keyboard", "touch"]), total, "    "),
    ]),
    ...section("Exploration funnel (% of visits)", [
      ...subsection("Street zones", seen("zone_reached", STREET_ZONES), total),
      ...subsection("Scenes", seen("scene_enter", SCENES), total),
      ...subsection("Computer desktop", [{ label: "opened", visits: visitsOf("desktop_open") }], total),
    ]),
    ...section("Secrets and quests (% of visits)", [
      ...subsection("Treats found", seen("treat_found", TREATS), total),
      ...subsection("Quest milestones", seen("quest_event", QUEST_MILESTONES), total),
      ...subsection("Street radio", seen("radio_toggle", RADIO_STATES), total),
    ]),
    ...section("Portfolio engagement and Miso (% of visits)", [
      ...subsection("Stop panels opened", seen("stop_open", []), total),
      ...subsection("Desktop windows", seen("desktop_window", []), total),
      ...subsection("Blog posts", seen("desktop_blog_post", []), total),
      ...subsection("Links", seen("desktop_link", []), total),
      ...subsection("Miso funnel", seen("miso_event", MISO_STEPS), total),
    ]),
  ];
  return lines;
}

function main(argv) {
  let options;
  try {
    options = parseOptions(argv);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(`${error.message}\n\n${USAGE}`);
    process.exitCode = 2;
    return;
  }
  if (options.help) {
    console.log(USAGE);
    return;
  }

  const now = new Date();
  const since = new Date(now.getTime() - options.days * DAY_MS).toISOString();
  try {
    const results = runQueries(options, buildStatements(since));
    for (const line of buildReport({ ...options, since, now }, results)) console.log(line);
  } catch (error) {
    const detail = error.stderr ? String(error.stderr).trim() : error.message;
    console.error(`analytics: ${detail}`);
    process.exitCode = 1;
  }
}

main(process.argv.slice(2));
