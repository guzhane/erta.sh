#!/usr/bin/env node
// Prints an anonymous gameplay report (or writes a local HTML visualization) from the telemetry `events` table in D1. Read-only.
//
//   pnpm analytics                         last 30 days, production D1 (erta-sh-miso)
//   pnpm analytics --days 7                last 7 days
//   pnpm analytics:html                    local HTML visualization, opened in your browser
//   pnpm analytics --html --no-open        write local HTML report without opening a browser
//   pnpm analytics --out report.html       write local HTML report to a specific path
//   pnpm analytics:staging                 staging D1 (erta-sh-miso-staging)
//   node scripts/analytics.mjs --local     local D1 (wrangler dev state)
//
// Queries run through `pnpm dlx wrangler@4.169.1 d1 execute`, the same way `miso:questions` does. Every query is one
// statement in a single call, and the SQL only ever contains the cutoff date we computed ourselves.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { buildHtmlReport, buildTextReport, TARGET_EVENT_TYPES } from "../src/lib/analytics-report.ts";

const WRANGLER = "wrangler@4.169.1";
const PRODUCTION_DB = "erta-sh-miso";
const STAGING_DB = "erta-sh-miso-staging";
const DEFAULT_DAYS = 30;
const DAY_MS = 86_400_000;
const MAX_BUFFER = 64 * 1024 * 1024;

const USAGE = `Usage: pnpm analytics [--days <N>] [--staging] [--local] [--html] [--out <path>] [--no-open]

Anonymous gameplay report from the D1 "events" table. Read-only.

Options:
  --days <N>     Look back N days (positive integer, default ${DEFAULT_DAYS})
  --staging      Read ${STAGING_DB} instead of ${PRODUCTION_DB}
  --local        Read the local D1 database instead of the remote one
  --html         Generate a self-contained local HTML visualization and open it
  --out <path>   Write the HTML visualization to <path> (implies --html)
  --no-open      Write the HTML file without opening a browser
  -h, --help     Show this help and exit

Shortcuts: pnpm analytics:html, pnpm analytics:staging
`;

class UsageError extends Error {}

function parseOptions(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      days: { type: "string" },
      staging: { type: "boolean" },
      local: { type: "boolean" },
      html: { type: "boolean" },
      out: { type: "string" },
      "no-open": { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
    strict: true,
    allowPositionals: false,
  });
  if (values.help) return { help: true };
  const raw = values.days ?? String(DEFAULT_DAYS);
  if (!/^[1-9]\d*$/.test(raw)) throw new UsageError(`--days must be a positive integer, got "${raw}".`);
  if (values.out !== undefined && values.out.trim() === "") {
    throw new UsageError("--out must be a non-empty file path.");
  }
  const html = Boolean(values.html || values.out);
  return {
    help: false,
    days: Number(raw),
    database: values.staging ? STAGING_DB : PRODUCTION_DB,
    local: Boolean(values.local),
    html,
    out: values.out ? resolve(values.out) : null,
    open: html && !values["no-open"],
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
    `SELECT substr(received_at, 1, 10) AS day, COUNT(DISTINCT visit_id) AS visits, COUNT(*) AS events FROM events WHERE ${inWindow} GROUP BY day ORDER BY day ASC`,
    `SELECT COUNT(*) AS sessions, ROUND(AVG(CAST(json_extract(meta, '$.duration_s') AS REAL)), 1) AS avg_duration_s, MAX(CAST(json_extract(meta, '$.duration_s') AS INTEGER)) AS max_duration_s, ROUND(AVG(CAST(json_extract(meta, '$.max_x') AS REAL)), 0) AS avg_max_x, ROUND(AVG(CAST(json_extract(meta, '$.treats_found') AS REAL)), 2) AS avg_treats FROM events WHERE ${inWindow} AND event_type = 'session_end'`,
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

function defaultHtmlPath({ database, local, days }) {
  const suffix = local ? "local" : database;
  return join(tmpdir(), `erta-sh-analytics-${suffix}-${days}d.html`);
}

function openInBrowser(filePath) {
  const [command, args] =
    process.platform === "darwin"
      ? ["open", [filePath]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", filePath]]
        : ["xdg-open", [filePath]];
  try {
    const child = spawn(command, args, { detached: true, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
  } catch {
    /* headless or missing opener; the printed file path is still clickable */
  }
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
    const context = { ...options, since, now };
    if (options.html) {
      const outputPath = options.out ?? defaultHtmlPath(options);
      mkdirSync(dirname(outputPath), { recursive: true });
      writeFileSync(outputPath, buildHtmlReport(context, results), "utf8");
      console.log(`Analytics report written to ${outputPath}`);
      console.log(pathToFileURL(outputPath).href);
      if (options.open) openInBrowser(outputPath);
      return;
    }
    for (const line of buildTextReport(context, results)) console.log(line);
  } catch (error) {
    const detail = error.stderr ? String(error.stderr).trim() : error.message;
    console.error(`analytics: ${detail}`);
    process.exitCode = 1;
  }
}

main(process.argv.slice(2));
