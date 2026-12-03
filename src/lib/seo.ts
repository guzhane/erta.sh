// Structured data (JSON-LD) builders for every indexable page. No astro: imports, so `node --test` can run it.

import { currentJob } from "../data/jobs.ts";
import { profile } from "../data/profile.ts";
import { education, skills } from "../data/resume.ts";

export interface BlogPostSeoInput {
  id: string;
  title: string;
  summary: string;
  publishedAt: Date;
}

export interface BreadcrumbItem {
  name: string;
  url: string;
}

const SITE_ROOT = `${profile.site}/`;
const PERSON_ID = `${SITE_ROOT}#person`;
const WEBSITE_ID = `${SITE_ROOT}#website`;
const DEFAULT_IMAGE_URL = `${SITE_ROOT}og.png`;

function authorRef() {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: profile.name,
    url: SITE_ROOT,
  };
}

/** Full Schema.org Person entity for Oguzhan Ertas. */
export function personEntity() {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: profile.name,
    jobTitle: profile.title,
    description: profile.summary,
    url: SITE_ROOT,
    image: DEFAULT_IMAGE_URL,
    sameAs: profile.links.map((link) => link.url),
    worksFor: {
      "@type": "Organization",
      name: currentJob.company,
      url: currentJob.url,
    },
    homeLocation: {
      "@type": "Place",
      name: profile.location,
    },
    alumniOf: education.map((entry) => ({
      "@type": "CollegeOrUniversity",
      name: entry.school,
    })),
    knowsAbout: skills.map((group) => group.category),
  };
}

/** Schema.org BreadcrumbList entity. */
export function breadcrumbEntity(items: BreadcrumbItem[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/** Home page (`/`) JSON-LD graph: WebSite + Person. */
export function homeJsonLd() {
  const website = {
    "@type": "WebSite" as const,
    "@id": WEBSITE_ID,
    url: SITE_ROOT,
    name: "erta.sh",
    description: profile.descriptions.home,
    inLanguage: "en",
    author: { "@id": PERSON_ID },
  };
  const person = personEntity();
  return {
    "@context": "https://schema.org" as const,
    "@graph": [website, person] as [typeof website, typeof person],
  };
}

/** Plain portfolio (`/plain/`) JSON-LD: ProfilePage + Person. */
export function plainJsonLd() {
  const url = `${SITE_ROOT}plain/`;
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    "@id": `${url}#profilepage`,
    url,
    name: `${profile.name} · Plain Portfolio`,
    description: profile.descriptions.plain,
    inLanguage: "en",
    isPartOf: { "@id": WEBSITE_ID },
    mainEntity: personEntity(),
  };
}

/** Blog index (`/blog/`) JSON-LD graph: Blog + BreadcrumbList. */
export function blogIndexJsonLd(posts: BlogPostSeoInput[]) {
  const url = `${SITE_ROOT}blog/`;
  const blog = {
    "@type": "Blog" as const,
    "@id": `${url}#blog`,
    url,
    name: `Writing · ${profile.name}`,
    description: profile.descriptions.blog,
    inLanguage: "en",
    author: authorRef(),
    blogPost: posts.map((post) => {
      const postUrl = `${SITE_ROOT}blog/${post.id}/`;
      return {
        "@type": "BlogPosting" as const,
        headline: post.title,
        description: post.summary,
        datePublished: post.publishedAt.toISOString(),
        url: postUrl,
        author: authorRef(),
      };
    }),
  };
  const breadcrumbs = breadcrumbEntity([
    { name: profile.name, url: SITE_ROOT },
    { name: "Writing", url },
  ]);
  return {
    "@context": "https://schema.org" as const,
    "@graph": [blog, breadcrumbs] as [typeof blog, typeof breadcrumbs],
  };
}

/** Single blog post (`/blog/<slug>/`) JSON-LD graph: BlogPosting + BreadcrumbList. */
export function blogPostJsonLd(post: BlogPostSeoInput) {
  const blogUrl = `${SITE_ROOT}blog/`;
  const postUrl = `${blogUrl}${post.id}/`;
  const article = {
    "@type": "BlogPosting" as const,
    "@id": `${postUrl}#article`,
    headline: post.title,
    description: post.summary,
    datePublished: post.publishedAt.toISOString(),
    url: postUrl,
    mainEntityOfPage: {
      "@type": "WebPage" as const,
      "@id": postUrl,
    },
    image: DEFAULT_IMAGE_URL,
    inLanguage: "en",
    author: authorRef(),
    publisher: authorRef(),
  };
  const breadcrumbs = breadcrumbEntity([
    { name: profile.name, url: SITE_ROOT },
    { name: "Writing", url: blogUrl },
    { name: post.title, url: postUrl },
  ]);
  return {
    "@context": "https://schema.org" as const,
    "@graph": [article, breadcrumbs] as [typeof article, typeof breadcrumbs],
  };
}
