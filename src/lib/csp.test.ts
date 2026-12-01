import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkCsp, hasInlineHandler, inlineScripts, scriptHash, scriptSources } from "./csp.ts";

const toggle = 'document.documentElement.classList.add("js");';
const headersFor = (scriptSrc: string) =>
  `/*\n  Content-Security-Policy: default-src 'self'; script-src ${scriptSrc}; object-src 'none'\n`;

test("scriptHash is the base64 SHA-256 of the script text, in CSP quotes", () => {
  // Known value: printf '%s' 'alert(1)' | openssl dgst -sha256 -binary | base64
  assert.equal(scriptHash("alert(1)"), "'sha256-bhHHL3z2vDgxUt0W3dWQOrprscmda2Y5pLsLg4GF+pI='");
});

test("inlineScripts finds scripts the browser runs, not external files or data blocks", () => {
  const html = [
    '<script type="application/ld+json">{"a":1}</script>',
    `<script>${toggle}</script>`,
    '<script type="module">import "./a.js";</script>',
    '<script type="module" src="/_astro/a.js"></script>',
  ].join("");
  assert.deepEqual(inlineScripts(html), [toggle, 'import "./a.js";']);
});

test("hasInlineHandler spots on…= attributes but not words in text", () => {
  assert.equal(hasInlineHandler('<button type="button" onclick="go()">Go</button>'), true);
  assert.equal(hasInlineHandler('<p class="a">turn it on = done</p><button data-on="1">Go</button>'), false);
});

test("scriptSources reads the script-src of each Content-Security-Policy line", () => {
  assert.deepEqual(scriptSources(headersFor("'self' 'sha256-abc='")), [["'self'", "'sha256-abc='"]]);
  assert.deepEqual(scriptSources("/*\n  X-Content-Type-Options: nosniff\n"), []);
});

test("checkCsp passes when every inline script is listed, and names what is wrong when not", () => {
  const pages = [{ path: "index.html", html: `<script>${toggle}</script>` }];
  assert.deepEqual(checkCsp(headersFor(`'self' ${scriptHash(toggle)}`), pages), []);

  const missing = checkCsp(headersFor("'self'"), pages);
  assert.equal(missing.length, 1);
  assert.ok(missing[0].includes(scriptHash(toggle)));

  const stale = checkCsp(headersFor(`'self' ${scriptHash(toggle)} ${scriptHash("old();")}`), pages);
  assert.equal(stale.length, 1);
  assert.ok(stale[0].includes(scriptHash("old();")));

  assert.equal(checkCsp(headersFor(`'self' 'unsafe-inline' ${scriptHash(toggle)}`), pages).length, 1);
  assert.equal(checkCsp("/*\n  X-Content-Type-Options: nosniff\n", pages).length, 1);
});

// The build repeats this on the real output (astro.config.mjs); this one fails earlier, without a build.
test("public/_headers lists the hash of the inline script in src/pages/index.astro", () => {
  const page = readFileSync(new URL("../pages/index.astro", import.meta.url), "utf8");
  const scripts = [...page.matchAll(/<script is:inline>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  assert.equal(scripts.length, 1);
  const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
  const [sources] = scriptSources(headers);
  assert.ok(sources.includes(scriptHash(scripts[0])), `add ${scriptHash(scripts[0])} to script-src in public/_headers`);
  assert.ok(!sources.includes("'unsafe-inline'"));
});
