import assert from "node:assert/strict";
import { test } from "node:test";
import { currentJob } from "../data/jobs.ts";
import { profile } from "../data/profile.ts";
import { blogIndexJsonLd, blogPostJsonLd, homeJsonLd, plainJsonLd } from "./seo.ts";

test("homeJsonLd outputs a schema.org graph with WebSite and Person linked by @id", () => {
  const data = homeJsonLd();
  assert.equal(data["@context"], "https://schema.org");
  assert.equal(data["@graph"].length, 2);

  const [website, person] = data["@graph"];
  assert.equal(website["@type"], "WebSite");
  assert.equal(website.url, `${profile.site}/`);
  assert.equal(person["@type"], "Person");
  assert.equal(person.name, profile.name);
  assert.equal(person.jobTitle, currentJob.role);
  assert.equal(person.worksFor.name, currentJob.company);
  assert.equal(website.author["@id"], person["@id"]);
  assert.ok(person.alumniOf.length > 0);
  assert.ok(person.knowsAbout.length > 0);
});

test("plainJsonLd outputs a ProfilePage pointing mainEntity to Person", () => {
  const data = plainJsonLd();
  assert.equal(data["@context"], "https://schema.org");
  assert.equal(data["@type"], "ProfilePage");
  assert.equal(data.url, `${profile.site}/plain/`);
  assert.equal(data.mainEntity["@type"], "Person");
  assert.equal(data.mainEntity.name, profile.name);
});

test("blogIndexJsonLd outputs a Blog with posts and a 2-level BreadcrumbList", () => {
  const publishedAt = new Date("2026-06-20T00:00:00.000Z");
  const data = blogIndexJsonLd([{ id: "sample-post", title: "Sample Post", summary: "A short summary.", publishedAt }]);
  assert.equal(data["@context"], "https://schema.org");
  assert.equal(data["@graph"].length, 2);

  const [blog, breadcrumbs] = data["@graph"];
  assert.equal(blog["@type"], "Blog");
  assert.equal(blog.url, `${profile.site}/blog/`);
  assert.equal(blog.blogPost.length, 1);
  assert.equal(blog.blogPost[0].url, `${profile.site}/blog/sample-post/`);
  assert.equal(blog.blogPost[0].datePublished, "2026-06-20T00:00:00.000Z");

  assert.equal(breadcrumbs["@type"], "BreadcrumbList");
  assert.equal(breadcrumbs.itemListElement.length, 2);
  assert.equal(breadcrumbs.itemListElement[0].position, 1);
  assert.equal(breadcrumbs.itemListElement[1].position, 2);
});

test("blogPostJsonLd outputs a BlogPosting with ISO date and a 3-level BreadcrumbList", () => {
  const publishedAt = new Date("2026-06-20T00:00:00.000Z");
  const data = blogPostJsonLd({
    id: "sample-post",
    title: "Sample Post",
    summary: "A short summary.",
    publishedAt,
  });
  assert.equal(data["@context"], "https://schema.org");
  assert.equal(data["@graph"].length, 2);

  const [article, breadcrumbs] = data["@graph"];
  assert.equal(article["@type"], "BlogPosting");
  assert.equal(article.headline, "Sample Post");
  assert.equal(article.description, "A short summary.");
  assert.equal(article.datePublished, "2026-06-20T00:00:00.000Z");
  assert.equal(article.mainEntityOfPage["@id"], `${profile.site}/blog/sample-post/`);
  assert.equal(article.author.name, profile.name);

  assert.equal(breadcrumbs["@type"], "BreadcrumbList");
  assert.equal(breadcrumbs.itemListElement.length, 3);
  assert.equal(breadcrumbs.itemListElement[2].name, "Sample Post");
  assert.equal(breadcrumbs.itemListElement[2].item, `${profile.site}/blog/sample-post/`);
});
