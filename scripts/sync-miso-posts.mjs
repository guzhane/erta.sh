// @ts-check
// Reads non-draft blog posts from src/content/blog/*.mdx and writes plain-text copies to src/data/miso-posts.ts
// and slug allowlists to src/data/miso-post-slugs.ts. Only writes when generated output changes, so builds stay idempotent.
//
//   node scripts/sync-miso-posts.mjs

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_BLOG_DIR = fileURLToPath(new URL("../src/content/blog", import.meta.url));
const DEFAULT_OUT_FILE = fileURLToPath(new URL("../src/data/miso-posts.ts", import.meta.url));
const DEFAULT_SLUGS_FILE = fileURLToPath(new URL("../src/data/miso-post-slugs.ts", import.meta.url));

/**
 * @typedef {{
 *   slug: string;
 *   title: string;
 *   date: string;
 *   summary: string;
 *   body: string;
 * }} MisoPost
 */

/**
 * Unquotes a single-line YAML scalar and strips unquoted `# ...` trailing comments.
 * @param {string} raw
 * @returns {string}
 */
function parseScalar(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith('"')) {
    let out = "";
    for (let i = 1; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch === "\\" && i + 1 < trimmed.length) {
        const next = trimmed[++i];
        if (next === "n") out += "\n";
        else if (next === "r") out += "\r";
        else if (next === "t") out += "\t";
        else out += next;
        continue;
      }
      if (ch === '"') return out;
      out += ch;
    }
    return out;
  }

  if (trimmed.startsWith("'")) {
    let out = "";
    for (let i = 1; i < trimmed.length; i++) {
      const ch = trimmed[i];
      if (ch === "'" && trimmed[i + 1] === "'") {
        out += "'";
        i++;
        continue;
      }
      if (ch === "'") return out;
      out += ch;
    }
    return out;
  }

  const commentAt = trimmed.search(/\s+#/);
  return (commentAt >= 0 ? trimmed.slice(0, commentAt) : trimmed).trim();
}

/**
 * Splits a `.mdx` document into raw frontmatter key/value pairs and body text.
 * @param {string} source
 * @returns {{ data: Record<string, string>; body: string }}
 */
export function parseFrontmatter(source) {
  const normalized = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const match = /^---\n([\s\S]*?)\n---(?:\n([\s\S]*))?$/.exec(normalized);
  if (!match) return { data: {}, body: normalized };

  /** @type {Record<string, string>} */
  const data = {};
  const lines = match[1].split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trimStart().startsWith("#")) continue;

    const keyMatch = /^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/.exec(line);
    if (!keyMatch) continue;

    const [, key, rest] = keyMatch;
    const rawValue = rest.trim();

    if (rawValue === "|" || rawValue === ">") {
      /** @type {string[]} */
      const block = [];
      let indent = -1;
      while (i + 1 < lines.length) {
        const nextLine = lines[i + 1];
        if (!nextLine.trim()) {
          block.push("");
          i++;
          continue;
        }
        const leading = nextLine.length - nextLine.trimStart().length;
        if (leading === 0) break;
        if (indent < 0) indent = leading;
        block.push(nextLine.slice(Math.min(indent, leading)));
        i++;
      }
      const joined = rawValue === ">" ? block.join(" ").replace(/\s+/g, " ") : block.join("\n");
      data[key] = joined.trim();
      continue;
    }

    data[key] = parseScalar(rawValue);
  }

  return { data, body: match[2] ?? "" };
}

/**
 * Normalizes a frontmatter date string to UTC `YYYY-MM-DD`.
 * @param {string} raw
 * @param {string} slug
 * @returns {string}
 */
function normalizeDate(raw, slug) {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error(`Blog post "${slug}" is missing a publishedAt/date field`);
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Blog post "${slug}" has an invalid date "${trimmed}"`);
  }
  return parsed.toISOString().slice(0, 10);
}

/**
 * Strips MDX imports/exports, JSX tags/comments, and markdown formatting outside fenced code blocks.
 * @param {string} source
 * @returns {string}
 */
export function stripMdxToPlainText(source) {
  const normalized = source.replace(/\r\n?/g, "\n");
  const segments = normalized.split(/(```[^\n]*\n[\s\S]*?\n```|~~~[^\n]*\n[\s\S]*?\n~~~)/g);

  const cleaned = segments
    .map((segment, index) => {
      if (index % 2 === 1) {
        return segment
          .replace(/^(?:```|~~~)[^\n]*\n/, "")
          .replace(/\n(?:```|~~~)$/, "")
          .trim();
      }

      let text = segment;
      // Comments and script/style blocks.
      text = text.replace(/<!--[\s\S]*?-->/g, "");
      text = text.replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
      text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");

      // ES module import/export statements common at the top of MDX files.
      text = text.replace(/^[ \t]*import\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["'][^"'\n]+["'][ \t]*;?[ \t]*$/gm, "");
      text = text.replace(
        /^[ \t]*export\s+(?:default|const|let|var|function|async\s+function|class|type|interface)\b[^\n]*$/gm,
        "",
      );

      // Preserve autolink URLs before stripping HTML/JSX tags.
      text = text.replace(/<(https?:\/\/[^>\s]+)>/g, "$1");
      text = text.replace(/<mailto:([^>\s]+)>/g, "$1");

      // Strip JSX/HTML tags (self-closing and paired) without touching literal `a < b` comparisons.
      text = stripJsxTags(text);

      // Strip remaining simple JSX expressions like {year} or {props.name}.
      text = text.replace(/\{[^{}\n]+\}/g, "");

      // Markdown images, links, headings, blockquotes, horizontal rules, and inline formatting.
      text = text.replace(/!\[([^\]]*)\]\([^)\n]+\)/g, "$1");
      text = text.replace(/\[([^\]]+)\]\([^)\n]+\)/g, "$1");
      text = text.replace(/^[ \t]*#{1,6}[ \t]+/gm, "");
      text = text.replace(/^[ \t]*>[ \t]?/gm, "");
      text = text.replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, "");
      text = text.replace(/`([^`\n]+)`/g, "$1");
      text = text.replace(/~~([^~\n]+)~~/g, "$1");
      text = text.replace(/\*\*([^*\n]+)\*\*/g, "$1");
      text = text.replace(/__([^_\n]+)__/g, "$1");
      text = text.replace(/(^|[^\w*])\*([^*\n]+)\*(?=[^\w*]|$)/g, "$1$2");
      text = text.replace(/(^|[^\w_])_([^_\n]+)_(?=[^\w_]|$)/g, "$1$2");
      text = text.replace(/\\([\\`*_{}[\]()#+\-.!>])/g, "$1");

      return text;
    })
    .join("\n");

  return cleaned
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Removes HTML/JSX opening, closing, and self-closing tags (including multiline attributes/braces).
 * @param {string} input
 * @returns {string}
 */
function stripJsxTags(input) {
  let out = "";
  let i = 0;
  while (i < input.length) {
    if (input[i] === "<" && /^<\/?[A-Za-z]/.test(input.slice(i))) {
      let cursor = i + 1;
      let braceDepth = 0;
      /** @type {string | null} */
      let quote = null;
      let closed = false;
      while (cursor < input.length) {
        const ch = input[cursor];
        if (quote) {
          if (ch === "\\" && cursor + 1 < input.length) {
            cursor += 2;
            continue;
          }
          if (ch === quote) quote = null;
          cursor++;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") {
          quote = ch;
          cursor++;
          continue;
        }
        if (ch === "{") {
          braceDepth++;
          cursor++;
          continue;
        }
        if (ch === "}") {
          braceDepth = Math.max(0, braceDepth - 1);
          cursor++;
          continue;
        }
        if (ch === ">" && braceDepth === 0) {
          i = cursor + 1;
          closed = true;
          break;
        }
        cursor++;
      }
      if (closed) continue;
    }
    out += input[i];
    i++;
  }
  return out;
}

/**
 * Parses one `.mdx` blog file into a `MisoPost`, or returns `null` when marked `draft: true`.
 * @param {string} slug
 * @param {string} source
 * @returns {MisoPost | null}
 */
export function parseMdxPost(slug, source) {
  const { data, body } = parseFrontmatter(source);
  if (data.draft?.toLowerCase() === "true") return null;

  const title = (data.title ?? "").trim();
  if (!title) throw new Error(`Blog post "${slug}" is missing a title`);

  const date = normalizeDate(data.publishedAt ?? data.date ?? "", slug);
  const summary = (data.summary ?? data.description ?? "").trim();
  const plainBody = stripMdxToPlainText(body);

  return { slug, title, date, summary, body: plainBody };
}

/**
 * Reads and parses all non-draft `.mdx` posts from `blogDir`, sorted newest date first then slug.
 * @param {string} [blogDir]
 * @returns {MisoPost[]}
 */
export function collectMisoPosts(blogDir = DEFAULT_BLOG_DIR) {
  const entries = readdirSync(blogDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".mdx"))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  /** @type {MisoPost[]} */
  const posts = [];
  for (const filename of entries) {
    const slug = filename.slice(0, -".mdx".length);
    const raw = readFileSync(resolve(blogDir, filename), "utf8");
    const parsed = parseMdxPost(slug, raw);
    if (parsed) posts.push(parsed);
  }

  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

/**
 * Formats a string literal matching Biome's `quoteStyle: "double"` rule.
 * @param {string} value
 * @returns {string}
 */
function formatStringLiteral(value) {
  const doubleCount = (value.match(/"/g) ?? []).length;
  const singleCount = (value.match(/'/g) ?? []).length;
  if (doubleCount > singleCount) {
    const escaped = JSON.stringify(value).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'");
    return `'${escaped}'`;
  }
  return JSON.stringify(value);
}

/**
 * Formats an object property matching Biome's 130-char line width wrapping rule:
 * Biome only breaks after `:` when `key.length > 4` (longer than `indentWidth + 2`) and the inline form exceeds 130 chars.
 * @param {string} key
 * @param {string} value
 * @returns {string}
 */
function formatProp(key, value) {
  const literal = formatStringLiteral(value);
  const inline = `    ${key}: ${literal},`;
  if (key.length > 4 && inline.length > 130) {
    return `    ${key}:\n      ${literal},`;
  }
  return inline;
}

/**
 * Formats the generated TypeScript module string (`src/data/miso-posts.ts`) matching Biome formatting.
 * @param {readonly MisoPost[]} posts
 * @returns {string}
 */
export function renderMisoPostsModule(posts) {
  const header = [
    "// Generated by scripts/sync-miso-posts.mjs from src/content/blog/*.mdx. Do not edit by hand.",
    "",
    "export type MisoPost = {",
    "  slug: string;",
    "  title: string;",
    "  date: string;",
    "  summary: string;",
    "  body: string;",
    "};",
    "",
    "",
  ];

  if (posts.length === 0) {
    return `${header.join("\n")}export const misoPosts: readonly MisoPost[] = [];\n`;
  }

  const items = posts.map((post) =>
    [
      "  {",
      formatProp("slug", post.slug),
      formatProp("title", post.title),
      formatProp("date", post.date),
      formatProp("summary", post.summary),
      formatProp("body", post.body),
      "  },",
    ].join("\n"),
  );

  return `${header.join("\n")}export const misoPosts: readonly MisoPost[] = [\n${items.join("\n")}\n];\n`;
}

/**
 * Formats the generated TypeScript slug allowlist module (`src/data/miso-post-slugs.ts`) matching Biome formatting.
 * @param {readonly MisoPost[]} posts
 * @returns {string}
 */
export function renderMisoPostSlugsModule(posts) {
  const header = "// Generated by scripts/sync-miso-posts.mjs from src/content/blog/*.mdx. Do not edit by hand.\n\n";
  if (posts.length === 0) {
    return `${header}export const misoPostSlugs = [] as const;\n`;
  }
  const literals = posts.map((post) => formatStringLiteral(post.slug));
  const inline = `export const misoPostSlugs = [${literals.join(", ")}] as const;`;
  if (inline.length <= 130) {
    return `${header}${inline}\n`;
  }
  return `${header}export const misoPostSlugs = [\n${literals.map((literal) => `  ${literal},`).join("\n")}\n] as const;\n`;
}

/**
 * Writes `content` to `filePath` only when existing contents differ.
 * @param {string} filePath
 * @param {string} content
 * @returns {boolean}
 */
function writeIfChanged(filePath, content) {
  /** @type {string | null} */
  let existing = null;
  try {
    existing = readFileSync(filePath, "utf8");
  } catch {
    existing = null;
  }

  if (existing === content) return false;

  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
  return true;
}

/**
 * Syncs `src/content/blog/*.mdx` into `src/data/miso-posts.ts` and `src/data/miso-post-slugs.ts`, writing only when contents differ.
 * @param {{ blogDir?: string; outFile?: string; slugsFile?: string }} [options]
 * @returns {{ written: boolean; postsWritten: boolean; slugsWritten: boolean; posts: MisoPost[]; path: string; slugsPath: string }}
 */
export function syncMisoPosts(options = {}) {
  const blogDir = options.blogDir ?? DEFAULT_BLOG_DIR;
  const outFile = options.outFile ?? DEFAULT_OUT_FILE;
  const slugsFile = options.slugsFile ?? (options.outFile ? resolve(dirname(outFile), "miso-post-slugs.ts") : DEFAULT_SLUGS_FILE);
  const posts = collectMisoPosts(blogDir);

  const postsWritten = writeIfChanged(outFile, renderMisoPostsModule(posts));
  const slugsWritten = writeIfChanged(slugsFile, renderMisoPostSlugsModule(posts));

  return {
    written: postsWritten || slugsWritten,
    postsWritten,
    slugsWritten,
    posts,
    path: outFile,
    slugsPath: slugsFile,
  };
}

const isCli = Boolean(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url));
if (isCli) {
  const result = syncMisoPosts();
  console.log(
    result.written
      ? `Wrote ${result.posts.length} post(s) to ${result.path} and ${result.slugsPath}`
      : `Up to date (${result.posts.length} post(s)) at ${result.path} and ${result.slugsPath}`,
  );
}
