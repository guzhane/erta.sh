// Who this site is about: used by the intro, the contact window, the resume and the page meta.
// The title and employer come from the current job in jobs.ts, so a new job changes them everywhere.
import { currentJob } from "./jobs.ts";

const name = "Oguzhan Ertas";
const title = currentJob.role;

export const profile = {
  name,
  title,
  location: "Istanbul, Türkiye",
  summary:
    "Product-minded AI and frontend engineer with 5+ years of shipping user-facing web apps, design systems and AI-native developer tools. I take ambiguous 0-to-1 work from design to production.",
  // Meta descriptions, one per page so search results do not repeat or cut off the summary. Keep each under 155 characters.
  descriptions: {
    home: `${name}, ${title} in Istanbul. His portfolio is a two-color pixel-art platformer: walk past his work, projects and talks, then visit the office.`,
    plain: `${name}, ${title} in Istanbul. Plain one-page portfolio with work history, projects, talks and writing.`,
    blog: `Writing by ${name}: notes on software engineering, AI tools, web development, and side projects.`,
  },
  email: "oguzhan@erta.sh",
  site: "https://erta.sh",
  plainSite: "https://plain.erta.sh",
  links: [
    { id: "linkedin", label: "LinkedIn", handle: "in/guzhane", url: "https://www.linkedin.com/in/guzhane" },
    { id: "github", label: "GitHub", handle: "guzhane", url: "https://github.com/guzhane" },
  ],
  cv: { href: "/oguzhan-ertas-cv.pdf", filename: "oguzhan-ertas-cv.pdf" },
} as const;

export type Profile = typeof profile;
