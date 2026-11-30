// Screenshots the running site in headless Chromium, the way a visitor sees it, and checks that the game
// canvas holds only the two allowed colors. Uses the DevTools protocol directly (no dependencies).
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
//       --no-js loads the page with JavaScript off (Emulation.setScriptExecutionDisabled), --full captures the whole page
//       (not just the viewport), --reduced-motion emulates prefers-reduced-motion: reduce, --hide SELECTOR (repeatable)
//       hides elements, for example the speech bubble or the dev toolbar, and --exact makes any viewport pixel that is not
//       ink or cream fail (use it with --page-colors; text antialiasing would fail it, so hide the HTML text first).
//   node scripts/shoot.mjs public 1200x630 --url http://localhost:4321/ --name og --hide .bubble --hide .controls --hide astro-dev-toolbar --page-colors --exact
//
// Exits non-zero if the canvas contains any color other than ink and cream.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ALLOWED = new Set(["27,27,27,255", "242,234,216,255"]);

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
const hides = [];
for (let hide = flag("--hide"); hide; hide = flag("--hide")) hides.push(hide);
const bools = ["--mobile", "--page-colors", "--no-js", "--full", "--reduced-motion", "--exact"];
const pageColors = args.includes("--page-colors");
const mobile = args.includes("--mobile");
const noJs = args.includes("--no-js");
const full = args.includes("--full");
const reducedMotion = args.includes("--reduced-motion");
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

mkdirSync(outDir, { recursive: true });
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn(
  process.env.CHROMIUM ?? "chromium",
  ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--remote-debugging-port=${port}`, "about:blank"],
  { stdio: "ignore" },
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(100);
  target = await fetch(`http://127.0.0.1:${port}/json/list`)
    .then((r) => r.json())
    .then((list) => list.find((t) => t.type === "page"))
    .catch(() => null);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) pending.get(msg.id)(msg.result);
});
const send = (method, params = {}) =>
  new Promise((resolve) => {
    pending.set(++id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });

await send("Emulation.setDeviceMetricsOverride", { width: +w, height: +h, deviceScaleFactor: +dpr, mobile });
if (mobile) {
  // Make `(pointer: coarse)` match, like a phone.
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
}
if (noJs) await send("Emulation.setScriptExecutionDisabled", { value: true });
if (reducedMotion) {
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
}
await send("Page.enable");
await send("Page.navigate", { url });
await sleep(2000);
if (hides.length) {
  await send("Runtime.evaluate", {
    expression: `(() => {
      const style = document.createElement("style");
      style.textContent = ${JSON.stringify(hides.map((h) => `${h} { display: none !important; }`).join("\n"))};
      document.head.append(style);
    })()`,
  });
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
  const { result: box } = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(tap)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    })()`,
  });
  if (!box.value) {
    console.error(`--tap: nothing matches ${tap}`);
    process.exit(1);
  }
  const [x, y] = box.value;
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] });
  await sleep(80);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(delay);
}

for (const selector of clicks) {
  const { result: box } = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    })()`,
  });
  if (!box.value) {
    console.error(`--click: nothing matches ${selector}`);
    process.exit(1);
  }
  const [x, y] = box.value;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  await sleep(600);
}

const { result } = await send("Runtime.evaluate", {
  returnByValue: true,
  expression: `(() => {
    const c = document.querySelector("canvas");
    if (!c) return null;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const colors = new Set();
    for (let i = 0; i < d.length; i += 4) colors.add(d[i] + "," + d[i + 1] + "," + d[i + 2] + "," + d[i + 3]);
    return [...colors];
  })()`,
});
let capture = { format: "png" };
if (full) {
  // Resize the viewport to the whole document so the screenshot is the full page.
  const { result: size2 } = await send("Runtime.evaluate", {
    returnByValue: true,
    expression: "[document.documentElement.scrollWidth, document.documentElement.scrollHeight]",
  });
  const [fw, fh] = size2.value;
  await send("Emulation.setDeviceMetricsOverride", { width: fw, height: fh, deviceScaleFactor: +dpr, mobile });
  await sleep(300);
  capture = { format: "png" };
}
const { data } = await send("Page.captureScreenshot", capture);
const file = join(outDir, `${name ?? `${w}x${h}${mobile ? "-mobile" : ""}`}.png`);
writeFileSync(file, Buffer.from(data, "base64"));

let pageFail = false;
if (pageColors) {
  // Decode the screenshot in the page and count its colors.
  const { result: counted } = await send("Runtime.evaluate", {
    returnByValue: true,
    awaitPromise: true,
    expression: `new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = img.width;
        c.height = img.height;
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        const counts = {};
        for (let i = 0; i < d.length; i += 4) {
          const k = d[i] + "," + d[i + 1] + "," + d[i + 2] + "," + d[i + 3];
          counts[k] = (counts[k] || 0) + 1;
        }
        resolve({ total: c.width * c.height, counts });
      };
      img.src = "data:image/png;base64,${data}";
    })`,
  });
  const { total, counts } = counted.value;
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const big = entries.filter(([, n]) => n / total > 0.005);
  const stray = (exact ? entries : big).filter(([c]) => !ALLOWED.has(c));
  const minor = entries.length - big.length;
  console.log(
    `page colors over 0.5%: ${big.map(([c, n]) => `${c} (${((n / total) * 100).toFixed(1)}%)`).join(" | ")}; ${minor} minor (antialiasing)`,
  );
  if (stray.length) {
    console.error(`page has ${stray.length} stray color fill(s): ${stray.map(([c]) => c).join(" | ")}`);
    pageFail = true;
  } else console.log("page colors: ink and cream only (above 0.5%)");
}
ws.close();
chrome.kill();

console.log(file);
if (pageFail) process.exit(1);
const extra = noJs ? [] : (result.value ?? []).filter((c) => !ALLOWED.has(c));
if (extra.length) {
  console.error(`canvas has ${extra.length} color(s) besides ink and cream: ${extra.slice(0, 5).join(" | ")}`);
  process.exit(1);
}
console.log(result.value ? "colors: ink and cream only" : "no canvas on this page");
