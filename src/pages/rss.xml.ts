import { getCollection } from "astro:content";
import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { newestFirst } from "../lib/posts.ts";

export async function GET(context: APIContext) {
  const posts = newestFirst(await getCollection("blog"));
  return rss({
    title: "Oguzhan Ertas",
    description: "Writing by Oguzhan Ertas.",
    site: context.site ?? "https://erta.sh",
    items: posts.map((post) => ({
      title: post.data.title,
      pubDate: post.data.publishedAt,
      description: post.data.summary,
      link: `/blog/${post.id}/`,
    })),
    customData: "<language>en</language>",
  });
}
