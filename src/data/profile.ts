// Who this site is about: used by the intro, the contact window, the resume and the page meta.
// The title and employer come from the current job in jobs.ts, so a new job changes them everywhere.
import { jobsNewestFirst } from "../lib/resume.ts";
import { currentJob, jobs } from "./jobs.ts";

const name = "Oguzhan Ertas";
const title = currentJob.role;
// "Reyz, Atölye15 and Yöneliş"
const companies = jobsNewestFirst(jobs).map((job) => job.company);
const allCompanies = `${companies.slice(0, -1).join(", ")} and ${companies.at(-1)}`;

export const profile = {
  name,
  title,
  location: "Istanbul, Türkiye",
  summary:
    "Product-minded AI and frontend engineer with 5+ years of shipping user-facing web apps, design systems and AI-native developer tools. I take ambiguous 0-to-1 work from design to production.",
  // Meta descriptions, one per page so search results do not repeat or cut off the summary. Keep each under 155 characters.
  descriptions: {
    home: `${name}, ${title} in Istanbul. His portfolio is a two-color pixel-art platformer: walk past his work, projects and talks, then visit the office.`,
    about: `About ${name}, an AI and frontend engineer with 5+ years of shipping web apps, design systems and AI developer tools. His work, projects and talks.`,
    resume: `Resume of ${name}, ${title} at ${currentJob.company} in Istanbul: experience at ${allCompanies}, skills, education and a downloadable CV.`,
    plain: `${name}, ${title} in Istanbul. Plain one-page portfolio with work history, projects, talks and writing.`,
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
