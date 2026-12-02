// Screenshots the running site in headless Chromium, the way a visitor sees it, and checks that the game
// canvas holds only ink, cream, and the four Miso/treat spot accents. Uses the DevTools protocol directly (no dependencies).
//
//   node scripts/shoot.mjs <outDir> <width>x<height>[@dpr] [--url URL] [--mobile] [--hold KEY=MS ...] [--press KEY ...] [--tap SELECTOR] [--delay MS]
//
//   node scripts/shoot.mjs shots 1440x900
//   node scripts/shoot.mjs shots 390x844@3 --mobile
//   node scripts/shoot.mjs shots 1440x900 --hold d=1500        # walk right for 1.5 s first
//   node scripts/shoot.mjs shots 1440x900 --url http://localhost:4321/?x=600 --press e   # tap E after loading and holds
//   node scripts/shoot.mjs shots 390x844@3 --mobile --url http://localhost:4321/?x=600 --tap "[data-touch-action]"   # touch tap
//   node scripts/shoot.mjs shots 1440x900 --url http://localhost:4321/?x=900   # start at world x 900 (any stop)
//   node scripts/shoot.mjs shots 1440x900 --url http://localhost:4321/?x=70 --press e --delay 150   # capture 150 ms after E (mid-transition)
//   node scripts/shoot.mjs shots 1440x900 --url "http://localhost:4321/?at=office&x=140" --press e --delay 1500 --click "#icon-resume" --name resume --page-colors
//       --click SELECTOR (repeatable) clicks elements in order; --name sets the file name (default WxH[-mobile]);
//       --page-colors checks the whole viewport screenshot instead of the canvas: colors covering more than 0.5% of
//       the pixels must be ink or cream (text antialiasing adds a few in-between colors, which are only reported).
//
//       --no-js loads the page with JavaScript off (Emulation.setScriptExecutionDisabled) and fails if a page taller
//       than the viewport cannot be scrolled to its bottom with the mouse wheel, --full captures the whole page
//       (not just the viewport), --reduced-motion emulates prefers-reduced-motion: reduce, --hide SELECTOR (repeatable)
//       hides elements, for example the speech bubble (the Astro dev toolbar is always hidden), and --exact makes any
//       viewport pixel outside ink, cream, and allowed accents fail (use it with --page-colors; text antialiasing would fail it, so hide
//       the HTML text first).
//   node scripts/shoot.mjs public 1200x630 --url http://localhost:4321/ --name og --hide .bubble --hide .controls --page-colors --exact
//
// The browser: $CHROMIUM if set, else Playwright's chrome-headless-shell if installed (~/Library/Caches/ms-playwright,
// `pnpm dlx playwright install chromium-headless-shell`), else `chromium` on PATH. It picks a free DevTools port
// itself, so several runs can go at once.
//
// Exit codes: 0 fine; 1 a check failed (a disallowed color, or a --tap / --click selector that matches
// nothing); 2 bad arguments; 3 the tool itself failed (no browser, the page did not load, a DevTools call got no reply
// or an error, or the run passed its time limit). The browser is killed on every one of these paths.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { countColors } from "./png.mjs";

const hexToRgba = (hex) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},255`;
};

const INK_AND_CREAM = new Set(["27,27,27,255", "242,234,216,255"]);
const ALLOWED_CANVAS = new Set([...INK_AND_CREAM, "140,138,134,255", "99,98,96,255", "224,122,36,255", "240,169,68,255"]);
const ROKE_ALLOWED = new Set([
  ...ALLOWED_CANVAS,
  ...[
    "#3578b8",
    "#59a2d6",
    "#9cd3e8",
    "#f5e2bc",
    "#fff9ea",
    "#d9e7f2",
    "#9cb4d1",
    "#7d99ba",
    "#4c748c",
    "#25588a",
    "#2f7da3",
    "#4ba9b0",
    "#e8f6f2",
    "#b8cf5c",
    "#6ea64b",
    "#3b7340",
    "#244a38",
    "#d95b43",
    "#f2c14e",
    "#c9935b",
    "#8f5634",
    "#543022",
    "#c7c2b4",
    "#7a7d7a",
    "#374463",
    "#5a6c91",
  ].map(hexToRgba),
]);

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args.splice(i, 2)[1];
};
const url = flag("--url") ?? "http://localhost:4321/";
const holds = [];
for (let h = flag("--hold"); h; h = flag("--hold")) holds.push(h.split("="));
const presses = [];
for (let k = flag("--press"); k; k = flag("--press")) presses.push(k);
const tap = flag("--tap");
// How long to wait after --press / --tap before capturing (default 600 ms); a short one catches transitions.
const delay = Number(flag("--delay") ?? 600);
const clicks = [];
for (let c = flag("--click"); c; c = flag("--click")) clicks.push(c);
const name = flag("--name");
// The Astro dev toolbar is never part of the site, and its colors would fail --page-colors on the dev server.
const hides = ["astro-dev-toolbar"];
for (let hide = flag("--hide"); hide; hide = flag("--hide")) hides.push(hide);
const bools = ["--mobile", "--page-colors", "--no-js", "--full", "--reduced-motion", "--dark", "--exact"];
const pageColors = args.includes("--page-colors");
const mobile = args.includes("--mobile");
const noJs = args.includes("--no-js");
const full = args.includes("--full");
const reducedMotion = args.includes("--reduced-motion");
const dark = args.includes("--dark");
const exact = args.includes("--exact");
const [outDir, size] = args.filter((a) => !bools.includes(a));
const match = size?.match(/^(\d+)x(\d+)(?:@(\d+(?:\.\d+)?))?$/);
if (!outDir || !match) {
  console.error(
    "usage: node scripts/shoot.mjs <outDir> <width>x<height>[@dpr] [--url URL] [--mobile] [--hold KEY=MS] [--press KEY ...] [--tap SELECTOR] [--delay MS] [--click SELECTOR] [--name NAME] [--page-colors] [--no-js] [--full] [--reduced-motion] [--hide SELECTOR] [--exact]",
  );
  process.exit(2);
}
const [, w, h, dpr = "1"] = match;

/** A check failed: exit 1. Anything else thrown is the tool failing: exit 3. */
class CheckFailure extends Error {}

// No DevTools call here takes long, so one without a reply in this time is lost.
const REPLY_TIMEOUT = 20_000;
// The whole run: the waits asked for on the command line, plus room for start-up, loading and the capture.
const RUN_TIMEOUT =
  60_000 + holds.reduce((sum, [, ms]) => sum + Number(ms) + 600, 0) + presses.length * 900 + 2 * delay + clicks.length * 600;

mkdirSync(outDir, { recursive: true });
/** CHROMIUM if set; else Playwright's headless shell if one is installed (macOS cache); else `chromium` on PATH. */
function browserPath() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const cache = join(homedir(), "Library", "Caches", "ms-playwright");
  const shells = existsSync(cache) ? readdirSync(cache).filter((d) => d.startsWith("chromium_headless_shell-")) : [];
  for (const dir of shells.sort().reverse()) {
    const bin = join(cache, dir, "chrome-headless-shell-mac-arm64", "chrome-headless-shell");
    if (existsSync(bin)) return bin;
  }
  return "chromium";
}
// Port 0: the browser picks a free port and prints it, so runs in parallel never share (and drive) one browser.
const chrome = spawn(
  browserPath(),
  ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=0", "about:blank"],
  { stdio: ["ignore", "ignore", "pipe"] },
);
let port;
let stderr = "";
chrome.stderr.on("data", (chunk) => {
  if (port) return;
  stderr += chunk;
  const listening = stderr.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
  if (listening) port = Number(listening[1]);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The one place the browser is killed: every way out of this script (the end, a failed check, a thrown error, the
// time limit, Ctrl+C) goes through the "exit" event. SIGKILL also ends a browser that has stopped responding.
let browserExited = false;
let browserError;
chrome.on("exit", () => {
  browserExited = true;
});
chrome.on("error", (error) => {
  browserExited = true;
  browserError = error;
});
process.on("exit", () => {
  if (!browserExited) chrome.kill("SIGKILL");
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(130));
setTimeout(() => {
  console.error(`shoot: still running after ${RUN_TIMEOUT / 1000} s, giving up`);
  process.exit(3);
}, RUN_TIMEOUT).unref();

let ws;
let id = 0;
const pending = new Map();
const settle = (n) => {
  const call = pending.get(n);
  pending.delete(n);
  clearTimeout(call?.timer);
  return call;
};
const failPending = (reason) => {
  for (const n of [...pending.keys()]) settle(n).reject(new Error(reason));
};

/** Sends a DevTools command. Rejects on a protocol error, a closed connection, or no reply within REPLY_TIMEOUT. */
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const n = ++id;
    const timer = setTimeout(() => {
      settle(n);
      reject(new Error(`${method} got no reply in ${REPLY_TIMEOUT / 1000} s`));
    }, REPLY_TIMEOUT);
    pending.set(n, { resolve, reject, method, timer });
    try {
      ws.send(JSON.stringify({ id: n, method, params }));
    } catch (error) {
      settle(n);
      reject(new Error(`${method} could not be sent: ${error.message}`));
    }
  });

/** Runs an expression in the page and returns its value. Works under --no-js too. */
const evaluate = async (expression) => {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { returnByValue: true, expression });
  if (exceptionDetails) {
    throw new Error(`page expression failed: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  }
  return result.value;
};

async function connect() {
  let target;
  for (let i = 0; i < 50 && !target && !browserExited; i++) {
    await sleep(100);
    if (!port) continue;
    target = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2000) })
      .then((r) => r.json())
      .then((list) => list.find((t) => t.type === "page"))
      .catch(() => null);
  }
  if (browserError) throw new Error(`could not start the browser (set CHROMIUM to its path): ${browserError.message}`);
  if (!target) {
    const what = browserExited ? "exited" : port ? "did not open a page" : "did not say which DevTools port it took";
    throw new Error(`the browser ${what} within 5 s of starting`);
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  let timer;
  await new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error("could not connect to the browser's DevTools socket")), 5000);
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", () => reject(new Error("the DevTools socket failed")));
  }).finally(() => clearTimeout(timer));
  ws.addEventListener("close", () => failPending("the browser closed the DevTools connection"));
  ws.addEventListener("message", (e) => {
    const msg = JSON.parse(e.data);
    const call = msg.id && settle(msg.id);
    if (!call) return;
    if (msg.error) call.reject(new Error(`${call.method} failed: ${msg.error.message}`));
    else call.resolve(msg.result);
  });
}

/** Clicks or taps go to the middle of the first element matching the selector. */
const centerOf = async (option, selector) => {
  const center = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  })()`);
  if (!center) throw new CheckFailure(`${option}: nothing matches ${selector}`);
  return center;
};

/**
 * Under --no-js the page has to scroll like a document. A page stuck on its first screen by `overflow: hidden` still
 * has its full height, so --full captures all of it and looks fine: only scrolling shows the fault. This turns a real
 * mouse wheel far enough to reach the bottom, then goes back to the top. Returns what is wrong, if anything.
 */
async function scrollProblem() {
  const measure = () => evaluate("[window.scrollY, window.innerHeight, document.documentElement.scrollHeight]");
  const [, viewport, height] = await measure();
  if (height <= viewport) {
    console.log(`scroll: the page fits the viewport (${height} px), nothing to scroll`);
    return null;
  }
  await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: w / 2, y: h / 2, deltaX: 0, deltaY: height });
  let reached = 0;
  for (let i = 0; i < 20 && reached + viewport < height - 1; i++) {
    await sleep(100);
    [reached] = await measure();
  }
  await evaluate("window.scrollTo(0, 0)");
  if (reached + viewport < height - 1) {
    return `scroll: the page is ${height} px tall, but a mouse wheel only moved it to ${reached} px in a ${viewport} px viewport: the rest cannot be reached`;
  }
  console.log(`scroll: the wheel reaches the bottom of the ${height} px page`);
  return null;
}

/** The whole run. Returns the lines of what failed, empty when all is well. */
async function shoot() {
  await connect();
  await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +dpr, mobile });
  if (mobile) {
    // Make `(pointer: coarse)` match, like a phone.
    await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  }
  if (noJs) await send("Emulation.setScriptExecutionDisabled", { value: true });
  const mediaFeatures = [];
  if (reducedMotion) mediaFeatures.push({ name: "prefers-reduced-motion", value: "reduce" });
  if (dark) mediaFeatures.push({ name: "prefers-color-scheme", value: "dark" });
  if (mediaFeatures.length) {
    await send("Emulation.setEmulatedMedia", { features: mediaFeatures });
  }
  await send("Page.enable");
  if (dark) {
    await send("Page.addScriptToEvaluateOnNewDocument", {
      source: 'try{localStorage.setItem("erta.theme","dark")}catch(e){}',
    });
  }
  const { errorText } = await send("Page.navigate", { url });
  if (errorText) throw new Error(`could not load ${url}: ${errorText}`);
  await sleep(2000);
  if (hides.length) {
    await evaluate(`(() => {
      const style = document.createElement("style");
      style.textContent = ${JSON.stringify(hides.map((h) => `${h} { display: none !important; }`).join("\n"))};
      document.head.append(style);
    })()`);
  }

  for (const [key, ms] of holds) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key });
    await sleep(Number(ms));
    await send("Input.dispatchKeyEvent", { type: "keyUp", key });
    await sleep(600);
  }

  // Several --press keys go in order; all but the last wait 900 ms so a transition can finish.
  for (const [i, press] of presses.entries()) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: press, text: press.length === 1 ? press : undefined });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: press });
    await sleep(i === presses.length - 1 ? delay : 900);
  }

  if (tap) {
    const [x, y] = await centerOf("--tap", tap);
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
    await sleep(80);
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(delay);
  }

  for (const selector of clicks) {
    const [x, y] = await centerOf("--click", selector);
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    await sleep(600);
  }

  const canvasColors = await evaluate(`(() => {
    const c = document.querySelector("canvas");
    if (!c) return null;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const colors = new Set();
    for (let i = 0; i < d.length; i += 4) colors.add(d[i] + "," + d[i + 1] + "," + d[i + 2] + "," + d[i + 3]);
    return [...colors];
  })()`);
  const failures = [];
  if (noJs) {
    const stuck = await scrollProblem();
    if (stuck) failures.push(stuck);
  }
  if (full) {
    // Resize the viewport to the whole document so the screenshot is the full page.
    const [fw, fh] = await evaluate("[document.documentElement.scrollWidth, document.documentElement.scrollHeight]");
    await send("Emulation.setDeviceMetricsOverride", { width: fw, height: fh, deviceScaleFactor: +dpr, mobile });
    await sleep(300);
  }
  const { data } = await send("Page.captureScreenshot", { format: "png" });
  const file = join(outDir, `${name ?? `${w}x${h}${mobile ? "-mobile" : ""}`}.png`);
  const png = Buffer.from(data, "base64");
  writeFileSync(file, png);
  console.log(file);

  if (pageColors) {
    // Counted here, not in the page: under --no-js the page cannot decode an image, and the check used to wait forever.
    const { total, counts } = countColors(png);
    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const big = entries.filter(([, n]) => n / total > 0.005);
    const bigSet = new Set(big.map(([c]) => c));
    const stray = (exact ? entries : big).filter(([c]) => (bigSet.has(c) ? !INK_AND_CREAM.has(c) : !ALLOWED_CANVAS.has(c)));
    const minor = entries.length - big.length;
    console.log(
      `page colors over 0.5%: ${big.map(([c, n]) => `${c} (${((n / total) * 100).toFixed(1)}%)`).join(" | ")}; ${minor} minor (antialiasing)`,
    );
    if (stray.length) {
      failures.push(`page has ${stray.length} stray color fill(s): ${stray.map(([c]) => c).join(" | ")}`);
    } else if (exact) {
      const hasAccents = entries.some(([c]) => !INK_AND_CREAM.has(c));
      console.log(hasAccents ? "page colors: ink, cream, and allowed accents only" : "page colors: ink and cream only");
    } else console.log("page colors: ink and cream only (above 0.5%)");
  }
  // Without JS nothing draws on the canvas, so there is nothing to check.
  const isRoke = new URL(url).searchParams.get("at") === "roke";
  const allowedCanvas = isRoke ? ROKE_ALLOWED : ALLOWED_CANVAS;
  const extra = noJs ? [] : (canvasColors ?? []).filter((c) => !allowedCanvas.has(c));
  if (extra.length) {
    failures.push(
      `canvas has ${extra.length} disallowed color(s) outside ink, cream, and allowed accents: ${extra.slice(0, 5).join(" | ")}`,
    );
  } else if (noJs) console.log("canvas not checked (--no-js)");
  else if (!canvasColors) console.log("no canvas on this page");
  else {
    const hasAccents = canvasColors.some((c) => !INK_AND_CREAM.has(c));
    console.log(
      isRoke
        ? "colors: Roke Knoll Miyazaki palette only"
        : hasAccents
          ? "colors: ink, cream, and allowed accents only"
          : "colors: ink and cream only",
    );
  }
  return failures;
}

let code = 0;
try {
  const failures = await shoot();
  for (const failure of failures) console.error(failure);
  if (failures.length) code = 1;
} catch (error) {
  console.error(error instanceof CheckFailure ? error.message : `shoot: ${error.message}`);
  code = error instanceof CheckFailure ? 1 : 3;
}
// Ask the browser to quit and give it a moment; the "exit" handler above kills it if it has not gone.
if (!browserExited) {
  chrome.kill();
  await Promise.race([new Promise((resolve) => chrome.once("exit", resolve)), sleep(2000)]);
}
process.exit(code);
