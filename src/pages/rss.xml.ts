import { getCollection } from "astro:content";
import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { newestFirst } from "../lib/posts.ts";

export async function GET(context: APIContext) {
  const posts = newestFirst(await getCollection("blog"));
  const site = context.site ?? "https://erta.sh";
  return rss({
    title: "Oguzhan Ertas",
    description: "Writing by Oguzhan Ertas.",
    site,
    // The atom namespace is only for <atom:link rel="self">, which tells readers the feed's own address.
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.publishedAt,
      description: post.data.summary,
      link: `/blog/${post.id}/`,
    })),
    customData: `<language>en</language><atom:link href="${new URL("/rss.xml", site)}" rel="self" type="application/rss+xml"/>`,
  });
}
