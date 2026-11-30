// @ts-check

import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

// https://astro.build/config
export default defineConfig({
  site: "https://erta.sh",
  integrations: [mdx(), sitemap()],
  markdown: {
    // Shiki would paint code in many colors. Code blocks are styled in ink and cream by src/styles/page.css.
    syntaxHighlight: false,
  },
});
