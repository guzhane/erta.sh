// @ts-check

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { collectMisoPosts, syncMisoPosts } from "./scripts/sync-miso-posts.mjs";
import { checkCsp } from "./src/lib/csp.ts";

const SITE = "https://erta.sh";

/** Builds exact `lastmod` ISO dates for blog posts and `/blog/` from frontmatter so the sitemap never fakes dates. */
function blogLastmodByUrl() {
  const posts = collectMisoPosts();
  /** @type {Map<string, string>} */
  const map = new Map();
  for (const post of posts) {
    map.set(`${SITE}/blog/${post.slug}/`, `${post.date}T00:00:00.000Z`);
  }
  if (posts.length > 0) {
    map.set(`${SITE}/blog/`, `${posts[0].date}T00:00:00.000Z`);
  }
  return map;
}

/**
 * Keeps src/data/miso-posts.ts in sync with src/content/blog/*.mdx before bundling so Miso's facts never drift.
 * @returns {import("astro").AstroIntegration}
 */
function misoPostsSync() {
  return {
    name: "miso-posts-sync",
    hooks: {
      "astro:build:start": ({ logger }) => {
        const { written, posts } = syncMisoPosts();
        logger.info(
          written
            ? `synced ${posts.length} blog post(s) to src/data/miso-posts.ts`
            : `src/data/miso-posts.ts is up to date (${posts.length} post(s))`,
        );
      },
    },
  };
}

/**
 * Fails the build if a built page has an inline script that the CSP in _headers does not list by hash (see src/lib/csp.ts).
 * A missing hash would not show up until the browser blocked the script on the live site.
 * @returns {import("astro").AstroIntegration}
 */
function cspCheck() {
  return {
    name: "csp-check",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const pages = readdirSync(root, { recursive: true, encoding: "utf8" })
          .filter((file) => file.endsWith(".html"))
          .map((file) => ({ path: file, html: readFileSync(`${root}/${file}`, "utf8") }));
        const problems = checkCsp(readFileSync(`${root}/_headers`, "utf8"), pages);
        if (problems.length > 0) {
          for (const problem of problems) logger.error(problem);
          throw new Error("The CSP in public/_headers does not match the built pages, see the csp-check lines above.");
        }
        logger.info(`script-src in _headers covers the inline scripts of ${pages.length} pages`);
      },
    },
  };
}

const sitemapLastmod = blogLastmodByUrl();

// https://astro.build/config
export default defineConfig({
  site: SITE,
  integrations: [
    misoPostsSync(),
    mdx(),
    sitemap({
      serialize(item) {
        const lastmod = sitemapLastmod.get(item.url);
        return lastmod ? { ...item, lastmod } : item;
      },
    }),
    cspCheck(),
  ],
  markdown: {
    // Shiki would paint code in many colors. Code blocks are styled in ink and cream by src/styles/page.css.
    syntaxHighlight: false,
  },
  vite: {
    build: {
      // Astro inlines small bundled scripts into the HTML. Their bytes change with every edit, so a CSP hash for them
      // would keep going stale: keep bundled scripts in /_astro/ files, which script-src 'self' allows.
      // Returning undefined leaves other assets (small stylesheets) on the default limit.
      assetsInlineLimit: (file) => (file.endsWith(".js") ? false : undefined),
    },
  },
});
