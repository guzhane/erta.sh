import assert from "node:assert/strict";
import { test } from "node:test";
import {
  type AnalyticsQueryResults,
  buildHtmlReport,
  buildTextReport,
  escapeHtml,
  fillDailySeries,
  ordered,
  type ReportContext,
  summarizeAnalytics,
} from "./analytics-report.ts";

const SAMPLE_CONTEXT: ReportContext = {
  days: 7,
  database: "erta-sh-miso",
  local: false,
  since: "2026-11-26T00:00:00.000Z",
  now: new Date("2026-12-03T12:00:00.000Z"),
};

const SAMPLE_RESULTS: AnalyticsQueryResults = [
  [{ visits: 100, events: 840 }],
  [
    { value: "desktop", visits: 72 },
    { value: "mobile", visits: 28 },
    { value: null, visits: 4 },
  ],
  [
    { value: "keyboard", visits: 70 },
    { value: "touch", visits: 30 },
  ],
  [
    { event_type: "session_start", visits: 100 },
    { event_type: "first_move", visits: 85 },
    { event_type: "desktop_open", visits: 34 },
  ],
  [
    { event_type: "first_move", target: "right", visits: 65 },
    { event_type: "first_move", target: "left", visits: 15 },
    { event_type: "first_move", target: "jump", visits: 5 },
    { event_type: "zone_reached", target: "start", visits: 100 },
    { event_type: "zone_reached", target: "work", visits: 75 },
    { event_type: "zone_reached", target: "projects", visits: 50 },
    { event_type: "zone_reached", target: "talks", visits: 35 },
    { event_type: "zone_reached", target: "forest", visits: 25 },
    { event_type: "zone_reached", target: "warrior", visits: 15 },
    { event_type: "scene_enter", target: "office", visits: 48 },
    { event_type: "scene_enter", target: "sky", visits: 12 },
    { event_type: "scene_enter", target: "roke", visits: 6 },
    { event_type: "treat_found", target: "yonelis-ridge", visits: 20 },
    { event_type: "quest_event", target: "fisherman", visits: 18 },
    { event_type: "radio_toggle", target: "on", visits: 22 },
    { event_type: "stop_open", target: "reyz", visits: 41 },
    { event_type: "stop_open", target: "atolye15", visits: 30 },
    { event_type: "desktop_window", target: "resume", visits: 24 },
    { event_type: "desktop_blog_post", target: "and-the-saga-continues", visits: 11 },
    { event_type: "desktop_link", target: "cv", visits: 9 },
    { event_type: "miso_event", target: "wake_empty", visits: 20 },
    { event_type: "miso_event", target: "wake_treats", visits: 14 },
    { event_type: "miso_event", target: "open_dialog", visits: 12 },
    { event_type: "miso_event", target: "ask_sent", visits: 8 },
    { event_type: "miso_event", target: "action_click", visits: 3 },
  ],
  [
    { day: "2026-11-27", visits: 14, events: 110 },
    { day: "2026-11-30", visits: 28, events: 240 },
    { day: "2026-12-03", visits: 19, events: 165 },
  ],
  [{ sessions: 64, avg_duration_s: 94.4, max_duration_s: 412, avg_max_x: 920, avg_treats: 1.25 }],
];

test("ordered keeps known labels in declared order and sorts unseen extras by visits desc", () => {
  const counts = new Map([
    ["b", 5],
    ["extra-low", 2],
    ["extra-high", 9],
    ["", 1],
  ]);
  assert.deepEqual(ordered(counts, ["a", "b"]), [
    { label: "a", visits: 0 },
    { label: "b", visits: 5 },
    { label: "extra-high", visits: 9 },
    { label: "extra-low", visits: 2 },
    { label: "(no target)", visits: 1 },
  ]);
});

test("fillDailySeries fills missing UTC days with zero visits and events", () => {
  const points = fillDailySeries("2026-12-01T00:00:00.000Z", new Date("2026-12-03T18:00:00.000Z"), [
    { day: "2026-12-02", visits: 12, events: 95 },
  ]);
  assert.deepEqual(points, [
    { day: "2026-12-01", visits: 0, events: 0 },
    { day: "2026-12-02", visits: 12, events: 95 },
    { day: "2026-12-03", visits: 0, events: 0 },
  ]);
});

test("summarizeAnalytics aggregates overview, funnels, daily points, and session summary", () => {
  const summary = summarizeAnalytics(SAMPLE_CONTEXT, SAMPLE_RESULTS);
  assert.equal(summary.visits, 100);
  assert.equal(summary.events, 840);
  assert.equal(summary.movedVisits, 85);
  assert.equal(summary.desktopOpened, 34);
  assert.equal(summary.daily.length, 8);
  assert.equal(summary.session.sessions, 64);
  assert.equal(summary.session.avgDurationS, 94.4);
  assert.deepEqual(summary.viewport, [
    { label: "desktop", visits: 72 },
    { label: "mobile", visits: 28 },
  ]);
});

test("buildTextReport formats empty and populated reports", () => {
  const emptyLines = buildTextReport(SAMPLE_CONTEXT, [[{ visits: 0, events: 0 }], [], [], [], []]);
  assert.deepEqual(emptyLines, ["No telemetry events in the last 7 days."]);

  const lines = buildTextReport(SAMPLE_CONTEXT, SAMPLE_RESULTS).join("\n");
  assert.match(lines, /erta\.sh gameplay telemetry, last 7 days/);
  assert.match(lines, /Visits\s+100/);
  assert.match(lines, /Visits that moved\s+85\s+85\.0%/);
  assert.match(lines, /Street zones/);
  assert.match(lines, /Miso funnel/);
});

test("buildHtmlReport renders self-contained two-color HTML with SVG chart and funnels", () => {
  const html = buildHtmlReport(SAMPLE_CONTEXT, SAMPLE_RESULTS);
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /--ink: #1b1b1b;/);
  assert.match(html, /--cream: #f2ead8;/);
  assert.doesNotMatch(html, /(?:src|href)=["']https?:\/\/|url\(["']?https?:\/\//i);
  assert.match(html, /<svg class="chart-svg"/);
  assert.match(html, /data-day="2026-11-30" data-visits="28" data-events="240"/);
  assert.match(html, /1m 34s/);
  assert.match(html, /6m 52s/);
  assert.match(html, /Street exploration funnel/);
  assert.match(html, /Ask Miso funnel/);
  assert.match(html, /and-the-saga-continues/);
});

test("buildHtmlReport renders a clean empty state when visits is zero", () => {
  const html = buildHtmlReport(SAMPLE_CONTEXT, [[{ visits: 0, events: 0 }], [], [], [], []]);
  assert.match(html, /No telemetry events in the last 7 days\./);
  assert.doesNotMatch(html, /<svg class="chart-svg"/);
});

test("escapeHtml and buildHtmlReport escape untrusted target strings", () => {
  assert.equal(
    escapeHtml(`<img src="x" onerror='alert(1)'> &`),
    "&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp;",
  );
  const poisoned: AnalyticsQueryResults = [
    [{ visits: 1, events: 2 }],
    [],
    [],
    [],
    [{ event_type: "stop_open", target: `<script>alert("xss")</script>`, visits: 1 }],
  ];
  const html = buildHtmlReport({ ...SAMPLE_CONTEXT, database: `db"<b>` }, poisoned);
  assert.doesNotMatch(html, /<script>alert\("xss"\)<\/script>/);
  assert.match(html, /&lt;script&gt;alert\(&quot;xss&quot;\)&lt;\/script&gt;/);
  assert.match(html, /db&quot;&lt;b&gt;/);
});
