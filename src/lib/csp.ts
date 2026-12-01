// Checks that the Content-Security-Policy in public/_headers allows every inline script the site ships.
// The policy has no 'unsafe-inline' for scripts: each inline script must be listed by its SHA-256 hash, and a script
// whose hash is missing is blocked by the browser. astro.config.mjs runs checkCsp() on the built pages after every build.
// No astro: imports, so `node --test` can run it.
import { createHash } from "node:crypto";

/** The CSP source for an inline script: 'sha256-…' over the exact text between the tags. */
export function scriptHash(code: string): string {
  return `'sha256-${createHash("sha256").update(code, "utf8").digest("base64")}'`;
}

// Script types the browser runs. Anything else (application/ld+json) is a data block, which CSP does not apply to.
const RUNNABLE = new Set(["", "module", "text/javascript", "application/javascript"]);

/** The text of every inline script in a page that the browser would run. */
export function inlineScripts(html: string): string[] {
  const found: string[] = [];
  for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\ssrc\s*=/i.test(attributes)) continue;
    const type = /\stype\s*=\s*["']?([^"'\s>]*)/i.exec(attributes)?.[1] ?? "";
    if (RUNNABLE.has(type.toLowerCase())) found.push(code);
  }
  return found;
}

/** True if a tag has an inline event handler (onclick="…"). A hash cannot allow those, so the site must not use them. */
export function hasInlineHandler(html: string): boolean {
  return /<[a-z][^>]*\son[a-z]+\s*=/i.test(html);
}

/** The script-src sources of every Content-Security-Policy line in a _headers file, one list per line. */
export function scriptSources(headers: string): string[][] {
  const policies: string[][] = [];
  for (const line of headers.split("\n")) {
    const match = /^\s+Content-Security-Policy:\s*(.*)$/i.exec(line);
    if (!match) continue;
    const directive = match[1]
      .split(";")
      .map((part) => part.trim().split(/\s+/))
      .find((parts) => parts[0].toLowerCase() === "script-src");
    policies.push(directive ? directive.slice(1) : []);
  }
  return policies;
}

/**
 * Compares the built pages with the _headers file. Returns one message per problem; an empty list means the policy
 * and the pages agree.
 */
export function checkCsp(headers: string, pages: { path: string; html: string }[]): string[] {
  const problems: string[] = [];
  const policies = scriptSources(headers);
  if (policies.length === 0) return ["_headers has no Content-Security-Policy line"];

  const used = new Set<string>();
  for (const { path, html } of pages) {
    if (hasInlineHandler(html)) problems.push(`${path}: an inline event handler (on…="…") would be blocked by the CSP`);
    for (const code of inlineScripts(html)) {
      const hash = scriptHash(code);
      used.add(hash);
      if (policies.some((sources) => !sources.includes(hash))) {
        problems.push(
          `${path}: inline script is not allowed by script-src, add ${hash} (script starts: ${code.trim().slice(0, 60)})`,
        );
      }
    }
  }
  for (const sources of policies) {
    if (sources.includes("'unsafe-inline'")) problems.push("script-src still has 'unsafe-inline'");
    for (const source of sources) {
      if (source.startsWith("'sha256-") && !used.has(source)) problems.push(`script-src lists ${source}, which no page uses`);
    }
  }
  return problems;
}
