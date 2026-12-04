import { STREET_ZONES } from "./telemetry-schema.ts";

// Known values, shown in this order even when a visit count is zero, so funnels read left to right.
export const SCENES = ["office", "sky", "sky2", "sky3", "roke"] as const;
export const TREATS = ["yonelis-ridge", "reyz-roof", "quest-recruiter", "quest-pig", "quest-stagehand"] as const;
export const QUEST_MILESTONES = [
  "fisherman",
  "recruiter_start",
  "recruiter_wrong",
  "recruiter_right",
  "pig",
  "stagehand",
  "warrior_shortcut",
  "sparrowhawk",
  "lookfar",
] as const;
export const RADIO_STATES = ["on", "off"] as const;
export const FIRST_MOVES = ["right", "left", "jump"] as const;
export const MISO_STEPS = ["wake_empty", "wake_treats", "open_dialog", "ask_sent", "action_click"] as const;

export const TARGET_EVENT_TYPES = [
  "first_move",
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
] as const;

export interface OverviewRow {
  visits: number;
  events: number;
}

export interface ValueCountRow {
  value: string | null;
  visits: number;
}

export interface EventTypeRow {
  event_type: string;
  visits: number;
}

export interface EventTargetRow {
  event_type: string;
  target: string | null;
  visits: number;
}

export interface DailyRow {
  day: string;
  visits: number;
  events: number;
}

export interface SessionSummaryRow {
  sessions: number;
  avg_duration_s: number | null;
  max_duration_s: number | null;
  avg_max_x: number | null;
  avg_treats: number | null;
}

export type AnalyticsQueryResults = [
  OverviewRow[],
  ValueCountRow[],
  ValueCountRow[],
  EventTypeRow[],
  EventTargetRow[],
  DailyRow[]?,
  SessionSummaryRow[]?,
];

export interface ReportContext {
  days: number;
  database: string;
  local: boolean;
  since: string;
  now: Date;
}

export interface MetricRow {
  label: string;
  visits: number;
}

export interface DailyPoint {
  day: string;
  visits: number;
  events: number;
}

export interface SessionSummary {
  sessions: number;
  avgDurationS: number | null;
  maxDurationS: number | null;
  avgMaxX: number | null;
  avgTreats: number | null;
}

export interface AnalyticsSummary {
  context: ReportContext;
  visits: number;
  events: number;
  movedVisits: number;
  viewport: MetricRow[];
  input: MetricRow[];
  firstMove: MetricRow[];
  zones: MetricRow[];
  scenes: MetricRow[];
  desktopOpened: number;
  treats: MetricRow[];
  quests: MetricRow[];
  radio: MetricRow[];
  stops: MetricRow[];
  desktopWindows: MetricRow[];
  blogPosts: MetricRow[];
  desktopLinks: MetricRow[];
  miso: MetricRow[];
  daily: DailyPoint[];
  session: SessionSummary;
}

const DAY_MS = 86_400_000;

/** Turns rows of { event_type, target, visits } into a Map of event type to (target to visits). */
function groupByTarget(rows: EventTargetRow[]): Map<string, Map<string, number>> {
  const byType = new Map<string, Map<string, number>>();
  for (const { event_type: type, target, visits } of rows) {
    let counts = byType.get(type);
    if (!counts) {
      counts = new Map<string, number>();
      byType.set(type, counts);
    }
    counts.set(target ?? "", visits);
  }
  return byType;
}

function byVisitsDesc(a: MetricRow, b: MetricRow): number {
  return b.visits - a.visits || a.label.localeCompare(b.label);
}

/** Rows for `order` first (zero if unseen), then any other seen targets, most visits first. */
export function ordered(counts: Map<string, number> = new Map(), order: readonly string[] = []): MetricRow[] {
  const known = order.map((label) => ({ label, visits: counts.get(label) ?? 0 }));
  const extra = [...counts]
    .filter(([label]) => !order.includes(label))
    .map(([label, visits]) => ({ label: label || "(no target)", visits }))
    .sort(byVisitsDesc);
  return [...known, ...extra];
}

/** Turns a list of { value, visits } rows into a Map, dropping null rows. */
function countMap(rows: ValueCountRow[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const row of rows) {
    if (row.value !== null) map.set(row.value, row.visits);
  }
  return map;
}

/** Fills every UTC calendar day from `since` through `now` inclusive with zero-filled gaps. */
export function fillDailySeries(sinceIso: string, now: Date, rows: DailyRow[] = []): DailyPoint[] {
  const byDay = new Map<string, DailyRow>();
  for (const row of rows) {
    if (row.day) byDay.set(row.day, row);
  }
  const startDay = sinceIso.slice(0, 10);
  const endDay = now.toISOString().slice(0, 10);
  const startMs = Date.parse(`${startDay}T00:00:00.000Z`);
  const endMs = Date.parse(`${endDay}T00:00:00.000Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) {
    return rows.map((row) => ({ day: row.day, visits: row.visits, events: row.events }));
  }
  const points: DailyPoint[] = [];
  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    const day = new Date(ms).toISOString().slice(0, 10);
    const match = byDay.get(day);
    points.push({ day, visits: match?.visits ?? 0, events: match?.events ?? 0 });
  }
  return points;
}

export function summarizeAnalytics(context: ReportContext, results: AnalyticsQueryResults): AnalyticsSummary {
  const [overviewRows, viewportRows, inputRows, typeRows, targetRows, dailyRows = [], sessionRows = []] = results;
  const overview = overviewRows[0] ?? { visits: 0, events: 0 };
  const typeTotals = new Map(typeRows.map((row) => [row.event_type, row.visits]));
  const targets = groupByTarget(targetRows);
  const seen = (type: string, order: readonly string[] = []) => ordered(targets.get(type), order);
  const visitsOf = (type: string) => typeTotals.get(type) ?? 0;
  const rawSession = sessionRows[0];

  return {
    context,
    visits: overview.visits,
    events: overview.events,
    movedVisits: visitsOf("first_move"),
    viewport: ordered(countMap(viewportRows), ["desktop", "mobile"]),
    input: ordered(countMap(inputRows), ["keyboard", "touch"]),
    firstMove: seen("first_move", FIRST_MOVES),
    zones: seen("zone_reached", STREET_ZONES),
    scenes: seen("scene_enter", SCENES),
    desktopOpened: visitsOf("desktop_open"),
    treats: seen("treat_found", TREATS),
    quests: seen("quest_event", QUEST_MILESTONES),
    radio: seen("radio_toggle", RADIO_STATES),
    stops: seen("stop_open"),
    desktopWindows: seen("desktop_window"),
    blogPosts: seen("desktop_blog_post"),
    desktopLinks: seen("desktop_link"),
    miso: seen("miso_event", MISO_STEPS),
    daily: fillDailySeries(context.since, context.now, dailyRows),
    session: {
      sessions: rawSession?.sessions ?? 0,
      avgDurationS: rawSession?.avg_duration_s ?? null,
      maxDurationS: rawSession?.max_duration_s ?? null,
      avgMaxX: rawSession?.avg_max_x ?? null,
      avgTreats: rawSession?.avg_treats ?? null,
    },
  };
}

// ---- Text report ----

function percent(visits: number, total: number): string {
  if (total === 0) return "0.0%";
  return `${((visits / total) * 100).toFixed(1)}%`;
}

function pctNumber(visits: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, (visits / total) * 100));
}

const formatCount = (value: number): string => value.toLocaleString("en-US");

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  const rounded = Math.max(0, Math.round(seconds));
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
}

/** Formats rows as aligned lines: label, count, and share of `total` visits. */
function formatRows(rows: MetricRow[], total: number, indent = "  "): string[] {
  if (rows.length === 0) return [`${indent}none yet`];
  const labelWidth = Math.max(...rows.map((row) => row.label.length));
  const countWidth = Math.max(...rows.map((row) => formatCount(row.visits).length));
  return rows.map(
    (row) =>
      `${indent}${row.label.padEnd(labelWidth)}  ${formatCount(row.visits).padStart(countWidth)}  ${percent(row.visits, total).padStart(6)}`,
  );
}

function section(title: string, lines: string[]): string[] {
  return [title, ...lines, ""];
}

function subsection(title: string, rows: MetricRow[], total: number): string[] {
  return [`  ${title}`, ...formatRows(rows, total, "    ")];
}

export function buildTextReport(context: ReportContext, results: AnalyticsQueryResults): string[] {
  const summary = summarizeAnalytics(context, results);
  const { days, database, local, since, now } = context;
  const total = summary.visits;
  if (total === 0) return [`No telemetry events in the last ${days} ${days === 1 ? "day" : "days"}.`];

  return [
    `erta.sh gameplay telemetry, last ${days} ${days === 1 ? "day" : "days"}`,
    `Database  ${database} (${local ? "local" : "remote"})`,
    `Window    ${since.slice(0, 10)} to ${now.toISOString().slice(0, 10)} (UTC)`,
    "",
    ...section("Overview", [
      `  Visits                 ${formatCount(total)}`,
      `  Events                 ${formatCount(summary.events)}`,
      ...formatRows([{ label: "Visits that moved", visits: summary.movedVisits }], total),
      "  Device (viewport)",
      ...formatRows(summary.viewport, total, "    "),
      "  Input",
      ...formatRows(summary.input, total, "    "),
    ]),
    ...section("Exploration funnel (% of visits)", [
      ...subsection("Street zones", summary.zones, total),
      ...subsection("Scenes", summary.scenes, total),
      ...subsection("Computer desktop", [{ label: "opened", visits: summary.desktopOpened }], total),
    ]),
    ...section("Secrets and quests (% of visits)", [
      ...subsection("Treats found", summary.treats, total),
      ...subsection("Quest milestones", summary.quests, total),
      ...subsection("Street radio", summary.radio, total),
    ]),
    ...section("Portfolio engagement and Miso (% of visits)", [
      ...subsection("Stop panels opened", summary.stops, total),
      ...subsection("Desktop windows", summary.desktopWindows, total),
      ...subsection("Blog posts", summary.blogPosts, total),
      ...subsection("Links", summary.desktopLinks, total),
      ...subsection("Miso funnel", summary.miso, total),
    ]),
  ];
}

// ---- Local HTML visualization ----

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderBarRows(rows: MetricRow[], total: number, options: { funnel?: boolean } = {}): string {
  if (rows.length === 0) {
    return `<p class="empty-inline">None yet in this window.</p>`;
  }
  const items = rows.map((row, index) => {
    const share = pctNumber(row.visits, total);
    const prev = options.funnel && index > 0 ? rows[index - 1].visits : null;
    const stepText =
      prev !== null && prev > 0
        ? `<span class="step-badge" title="Retention from previous step">&rarr; ${percent(row.visits, prev)}</span>`
        : "";
    const barClass = row.visits === 0 ? "bar-fill bar-fill--zero" : "bar-fill";
    return `<li class="bar-row">
      <div class="bar-head">
        <span class="bar-label">${escapeHtml(row.label)}</span>
        <span class="bar-nums">${stepText}<strong>${formatCount(row.visits)}</strong> <span class="bar-pct">${percent(row.visits, total)}</span></span>
      </div>
      <div class="bar-track" aria-hidden="true">
        <div class="${barClass}" style="width: ${share.toFixed(2)}%"></div>
      </div>
    </li>`;
  });
  return `<ul class="bar-list">${items.join("\n")}</ul>`;
}

function renderSplitBar(title: string, rows: MetricRow[], total: number): string {
  const knownTotal = rows.reduce((sum, row) => sum + row.visits, 0);
  const denom = knownTotal > 0 ? knownTotal : total;
  const segments = rows
    .filter((row) => row.visits > 0)
    .map((row, index) => {
      const width = pctNumber(row.visits, denom);
      const cls =
        index === 0 ? "split-seg split-seg--solid" : index === 1 ? "split-seg split-seg--checker" : "split-seg split-seg--stripe";
      return `<div class="${cls}" style="width: ${width.toFixed(2)}%" title="${escapeHtml(row.label)}: ${formatCount(row.visits)} (${percent(row.visits, total)})"></div>`;
    });

  const legend = rows.map((row, index) => {
    const swatch = index === 0 ? "swatch swatch--solid" : index === 1 ? "swatch swatch--checker" : "swatch swatch--stripe";
    return `<li class="split-legend-item">
      <span class="${swatch}" aria-hidden="true"></span>
      <span class="split-name">${escapeHtml(row.label)}</span>
      <span class="split-val"><strong>${formatCount(row.visits)}</strong> <span>${percent(row.visits, total)}</span></span>
    </li>`;
  });

  return `<div class="split-block">
    <h3 class="sub-title">${escapeHtml(title)}</h3>
    <div class="split-bar" aria-hidden="true">${segments.length > 0 ? segments.join("") : '<div class="split-empty"></div>'}</div>
    <ul class="split-legend">${legend.join("")}</ul>
  </div>`;
}

function renderDailyChart(daily: DailyPoint[]): string {
  if (daily.length === 0) return `<p class="empty-inline">No daily points available.</p>`;
  const width = 880;
  const height = 186;
  const padLeft = 42;
  const padRight = 12;
  const padTop = 14;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVisits = Math.max(1, ...daily.map((d) => d.visits));
  const peak = daily.reduce((best, cur) => (cur.visits > best.visits ? cur : best), daily[0]);
  const slotW = plotW / daily.length;
  const gap = daily.length > 45 ? 1 : daily.length > 20 ? 2 : 4;
  const barW = Math.max(2, Math.floor(slotW - gap));

  const yTicks = [0, Math.ceil(maxVisits / 2), maxVisits];
  const uniqueTicks = [...new Set(yTicks)];
  const gridLines = uniqueTicks
    .map((tick) => {
      const y = Math.round(padTop + plotH - (tick / maxVisits) * plotH);
      return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" class="chart-grid" />
        <text x="${padLeft - 6}" y="${y + 4}" text-anchor="end" class="chart-axis">${formatCount(tick)}</text>`;
    })
    .join("\n");

  const labelStep = Math.max(1, Math.ceil(daily.length / 8));
  const bars = daily
    .map((point, index) => {
      const x = Math.round(padLeft + index * slotW + (slotW - barW) / 2);
      const rawH = Math.round((point.visits / maxVisits) * plotH);
      const h = point.visits > 0 ? Math.max(2, rawH) : 0;
      const y = padTop + plotH - h;
      const showLabel = index === 0 || index === daily.length - 1 || index % labelStep === 0;
      const xLabel = showLabel
        ? `<text x="${Math.round(x + barW / 2)}" y="${height - 8}" text-anchor="middle" class="chart-axis">${escapeHtml(point.day.slice(5))}</text>`
        : "";
      const title = `${point.day}: ${formatCount(point.visits)} visits, ${formatCount(point.events)} events`;
      return `<g class="chart-bar-group" tabindex="0" data-day="${escapeHtml(point.day)}" data-visits="${point.visits}" data-events="${point.events}">
        <title>${escapeHtml(title)}</title>
        <rect x="${Math.round(padLeft + index * slotW)}" y="${padTop}" width="${Math.max(1, Math.ceil(slotW))}" height="${plotH}" class="chart-hit" />
        ${h > 0 ? `<rect x="${x}" y="${y}" width="${barW}" height="${h}" class="chart-bar" />` : `<rect x="${x}" y="${padTop + plotH - 1}" width="${barW}" height="1" class="chart-bar-zero" />`}
        ${xLabel}
      </g>`;
    })
    .join("\n");

  return `<section class="card card--full">
    <div class="card-head">
      <div>
        <h2>Daily visits</h2>
        <p class="card-sub">Peak: <strong>${escapeHtml(peak.day)}</strong> (${formatCount(peak.visits)} visits, ${formatCount(peak.events)} events)</p>
      </div>
      <div class="chart-readout" id="chart-readout" aria-live="polite">Hover or focus a bar to inspect a day</div>
    </div>
    <div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Daily visits bar chart" shape-rendering="crispEdges">
        ${gridLines}
        <line x1="${padLeft}" y1="${padTop + plotH}" x2="${width - padRight}" y2="${padTop + plotH}" class="chart-baseline" />
        ${bars}
      </svg>
    </div>
  </section>`;
}

const STYLES = `:root {
  --ink: #1b1b1b;
  --cream: #f2ead8;
  --checker: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4' shape-rendering='crispEdges'%3E%3Crect width='2' height='2' fill='%231b1b1b'/%3E%3Crect x='2' y='2' width='2' height='2' fill='%231b1b1b'/%3E%3C/svg%3E");
  --stripe: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='6' shape-rendering='crispEdges'%3E%3Crect x='0' y='0' width='2' height='6' fill='%231b1b1b'/%3E%3C/svg%3E");
  color-scheme: light;
}
:root[data-theme="dark"] {
  --ink: #f2ead8;
  --cream: #1b1b1b;
  --checker: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4' shape-rendering='crispEdges'%3E%3Crect width='2' height='2' fill='%23f2ead8'/%3E%3Crect x='2' y='2' width='2' height='2' fill='%23f2ead8'/%3E%3C/svg%3E");
  --stripe: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='6' shape-rendering='crispEdges'%3E%3Crect x='0' y='0' width='2' height='6' fill='%23f2ead8'/%3E%3C/svg%3E");
  color-scheme: dark;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--cream);
  color: var(--ink);
  font-family: ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  font-size: 14px;
  line-height: 1.45;
  -webkit-font-smoothing: none;
}
.page {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 20px 48px;
}
.topbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 16px 20px;
  border: 3px solid var(--ink);
  background: var(--cream);
  box-shadow: 5px 5px 0 var(--ink);
  margin-bottom: 24px;
}
.topbar h1 {
  margin: 0 0 8px;
  font-size: 22px;
  letter-spacing: 0.02em;
  text-transform: uppercase;
}
.meta-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chip {
  display: inline-block;
  padding: 2px 8px;
  border: 2px solid var(--ink);
  font-size: 12px;
  background: var(--cream);
}
.chip--invert {
  background: var(--ink);
  color: var(--cream);
}
.theme-btn {
  font: inherit;
  font-size: 12px;
  text-transform: uppercase;
  padding: 6px 12px;
  border: 2px solid var(--ink);
  background: var(--ink);
  color: var(--cream);
  cursor: pointer;
}
.theme-btn:hover {
  background: var(--cream);
  color: var(--ink);
}
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}
.kpi {
  border: 2px solid var(--ink);
  padding: 14px 16px;
  background: var(--cream);
  box-shadow: 4px 4px 0 var(--ink);
}
.kpi-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  margin-bottom: 6px;
}
.kpi-value {
  font-size: 28px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
  margin-bottom: 6px;
}
.kpi-sub {
  font-size: 12px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}
.card {
  border: 2px solid var(--ink);
  padding: 16px 18px;
  background: var(--cream);
  box-shadow: 4px 4px 0 var(--ink);
}
.card--full {
  grid-column: 1 / -1;
}
.card-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  border-bottom: 2px solid var(--ink);
  padding-bottom: 8px;
  margin-bottom: 14px;
}
.card h2 {
  margin: 0;
  font-size: 15px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.card-sub {
  margin: 4px 0 0;
  font-size: 12px;
}
.sub-title {
  margin: 16px 0 8px;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px dashed var(--ink);
  padding-bottom: 4px;
}
.sub-title:first-child {
  margin-top: 0;
}
.chart-readout {
  font-size: 12px;
  padding: 3px 8px;
  border: 2px solid var(--ink);
  font-variant-numeric: tabular-nums;
}
.chart-wrap {
  width: 100%;
  overflow-x: auto;
}
.chart-svg {
  display: block;
  width: 100%;
  min-width: 520px;
  height: auto;
}
.chart-grid {
  stroke: var(--ink);
  stroke-width: 1;
  stroke-dasharray: 2 4;
}
.chart-baseline {
  stroke: var(--ink);
  stroke-width: 2;
}
.chart-axis {
  fill: var(--ink);
  font-size: 11px;
  font-family: inherit;
}
.chart-hit {
  fill: transparent;
}
.chart-bar {
  fill: var(--ink);
}
.chart-bar-zero {
  fill: var(--ink);
}
.chart-bar-group {
  cursor: pointer;
}
.chart-bar-group:hover .chart-bar,
.chart-bar-group:focus .chart-bar {
  fill: var(--cream);
  stroke: var(--ink);
  stroke-width: 2;
}
.chart-bar-group:focus {
  outline: none;
}
.bar-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bar-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 3px;
  font-size: 13px;
}
.bar-label {
  overflow-wrap: anywhere;
}
.bar-nums {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.bar-pct {
  display: inline-block;
  min-width: 46px;
  text-align: right;
}
.step-badge {
  display: inline-block;
  margin-right: 8px;
  padding: 0 4px;
  border: 1px solid var(--ink);
  font-size: 11px;
}
.bar-track {
  height: 12px;
  border: 2px solid var(--ink);
  background: var(--cream);
  position: relative;
}
.bar-fill {
  height: 100%;
  background: var(--ink);
}
.bar-fill--zero {
  width: 0;
}
.split-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
.split-bar {
  display: flex;
  height: 20px;
  border: 2px solid var(--ink);
  margin: 8px 0 10px;
  background: var(--cream);
}
.split-seg--solid {
  background: var(--ink);
}
.split-seg--checker {
  background-color: var(--cream);
  background-image: var(--checker);
  background-size: 4px 4px;
  image-rendering: pixelated;
}
.split-seg--stripe {
  background-color: var(--cream);
  background-image: var(--stripe);
  background-size: 6px 6px;
  image-rendering: pixelated;
}
.split-empty {
  width: 100%;
  background: var(--cream);
}
.split-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.split-legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.split-name {
  flex: 1;
}
.swatch {
  width: 12px;
  height: 12px;
  border: 2px solid var(--ink);
  flex-shrink: 0;
}
.swatch--solid {
  background: var(--ink);
}
.swatch--checker {
  background-color: var(--cream);
  background-image: var(--checker);
  background-size: 4px 4px;
  image-rendering: pixelated;
}
.swatch--stripe {
  background-color: var(--cream);
  background-image: var(--stripe);
  background-size: 6px 6px;
  image-rendering: pixelated;
}
.empty-card {
  border: 3px solid var(--ink);
  padding: 32px 24px;
  text-align: center;
  box-shadow: 5px 5px 0 var(--ink);
}
.empty-inline {
  margin: 6px 0 0;
  font-size: 12px;
  font-style: italic;
}
.footer {
  margin-top: 28px;
  padding-top: 12px;
  border-top: 2px solid var(--ink);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
}
@media (max-width: 900px) {
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grid { grid-template-columns: 1fr; }
  .split-grid { grid-template-columns: 1fr; }
}
@media print {
  .theme-btn { display: none; }
  .topbar, .kpi, .card { box-shadow: none; }
}`;

const SCRIPT = `<script>
(() => {
  const root = document.documentElement;
  const toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", () => {
      const dark = root.getAttribute("data-theme") === "dark";
      if (dark) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", "dark");
    });
  }
  const readout = document.getElementById("chart-readout");
  if (readout) {
    const groups = document.querySelectorAll(".chart-bar-group");
    const show = (el) => {
      const day = el.dataset.day || "";
      const visits = Number(el.dataset.visits || 0).toLocaleString("en-US");
      const events = Number(el.dataset.events || 0).toLocaleString("en-US");
      readout.textContent = day + " · " + visits + " visits · " + events + " events";
    };
    for (const el of groups) {
      el.addEventListener("mouseenter", () => show(el));
      el.addEventListener("focus", () => show(el));
    }
  }
})();
</script>`;

export function buildHtmlReport(context: ReportContext, results: AnalyticsQueryResults): string {
  const summary = summarizeAnalytics(context, results);
  const { days, database, local, since, now } = context;
  const total = summary.visits;
  const windowLabel = `${since.slice(0, 10)} to ${now.toISOString().slice(0, 10)} UTC`;
  const generatedLabel = `${now.toISOString().slice(0, 19).replace("T", " ")} UTC`;
  const dayWord = days === 1 ? "day" : "days";

  const bodyContent =
    total === 0
      ? `<section class="empty-card">
          <h2>No telemetry events in the last ${days} ${dayWord}.</h2>
          <p>Window: ${escapeHtml(windowLabel)} · Database: ${escapeHtml(database)} (${local ? "local" : "remote"})</p>
        </section>`
      : (() => {
          const eventsPerVisit = (summary.events / total).toFixed(1);
          const avgVisitsPerDay = (total / days).toFixed(1);
          const sessionSub =
            summary.session.sessions > 0
              ? `max ${formatDuration(summary.session.maxDurationS)} · ${formatCount(summary.session.sessions)} ended`
              : "no session_end rows yet";

          const scenesWithDesktop: MetricRow[] = [
            ...summary.scenes,
            { label: "computer desktop", visits: summary.desktopOpened },
          ];

          return `<section class="kpi-grid" aria-label="Overview metrics">
            <article class="kpi">
              <div class="kpi-label">Visits</div>
              <div class="kpi-value">${formatCount(total)}</div>
              <div class="kpi-sub">${avgVisitsPerDay} visits / day</div>
            </article>
            <article class="kpi">
              <div class="kpi-label">Events</div>
              <div class="kpi-value">${formatCount(summary.events)}</div>
              <div class="kpi-sub">${eventsPerVisit} events / visit</div>
            </article>
            <article class="kpi">
              <div class="kpi-label">Moved</div>
              <div class="kpi-value">${percent(summary.movedVisits, total)}</div>
              <div class="kpi-sub">${formatCount(summary.movedVisits)} of ${formatCount(total)} visits</div>
            </article>
            <article class="kpi">
              <div class="kpi-label">Avg session</div>
              <div class="kpi-value">${formatDuration(summary.session.avgDurationS)}</div>
              <div class="kpi-sub">${escapeHtml(sessionSub)}</div>
            </article>
          </section>

          <div class="grid">
            ${renderDailyChart(summary.daily)}

            <section class="card card--full">
              <div class="card-head">
                <h2>Audience &amp; first move</h2>
                <span class="card-sub">% of all visits</span>
              </div>
              <div class="split-grid">
                ${renderSplitBar("Viewport", summary.viewport, total)}
                ${renderSplitBar("Input", summary.input, total)}
                <div class="split-block">
                  <h3 class="sub-title">First move</h3>
                  ${renderBarRows(summary.firstMove, total)}
                </div>
              </div>
            </section>

            <section class="card">
              <div class="card-head">
                <h2>Street exploration funnel</h2>
                <span class="card-sub">step-to-step &amp; total share</span>
              </div>
              ${renderBarRows(summary.zones, total, { funnel: true })}
            </section>

            <section class="card">
              <div class="card-head">
                <h2>Scenes &amp; desktop</h2>
                <span class="card-sub">% of visits</span>
              </div>
              ${renderBarRows(scenesWithDesktop, total)}
              <h3 class="sub-title">Street radio</h3>
              ${renderBarRows(summary.radio, total)}
            </section>

            <section class="card">
              <div class="card-head">
                <h2>Treats found</h2>
                <span class="card-sub">${summary.session.avgTreats !== null ? `avg ${summary.session.avgTreats.toFixed(2)} / ended session` : "% of visits"}</span>
              </div>
              ${renderBarRows(summary.treats, total)}
            </section>

            <section class="card">
              <div class="card-head">
                <h2>Quest milestones</h2>
                <span class="card-sub">% of visits</span>
              </div>
              ${renderBarRows(summary.quests, total)}
            </section>

            <section class="card">
              <div class="card-head">
                <h2>Portfolio engagement</h2>
                <span class="card-sub">% of visits</span>
              </div>
              <h3 class="sub-title">Stop panels opened</h3>
              ${renderBarRows(summary.stops, total)}
              <h3 class="sub-title">Desktop windows</h3>
              ${renderBarRows(summary.desktopWindows, total)}
              <h3 class="sub-title">Blog posts</h3>
              ${renderBarRows(summary.blogPosts, total)}
              <h3 class="sub-title">Desktop links</h3>
              ${renderBarRows(summary.desktopLinks, total)}
            </section>

            <section class="card">
              <div class="card-head">
                <h2>Ask Miso funnel</h2>
                <span class="card-sub">step-to-step &amp; total share</span>
              </div>
              ${renderBarRows(summary.miso, total, { funnel: true })}
            </section>
          </div>`;
        })();

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>erta.sh analytics — last ${days} ${dayWord}</title>
  <style>${STYLES}</style>
</head>
<body>
  <main class="page">
    <header class="topbar">
      <div>
        <h1>erta.sh // gameplay telemetry</h1>
        <div class="meta-chips">
          <span class="chip chip--invert">Last ${days} ${dayWord}</span>
          <span class="chip">${escapeHtml(database)} (${local ? "local" : "remote"})</span>
          <span class="chip">${escapeHtml(windowLabel)}</span>
        </div>
      </div>
      <button type="button" class="theme-btn" id="theme-toggle">Invert</button>
    </header>
    ${bodyContent}
    <footer class="footer">
      <span>Anonymous gameplay telemetry · no cookies, IP, or visitor IDs · 90-day retention</span>
      <span>Generated ${escapeHtml(generatedLabel)}</span>
    </footer>
  </main>
  ${SCRIPT}
</body>
</html>
`;
}
