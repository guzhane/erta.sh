// The speech bubble at the signpost, where the walk starts. DRAFT copy: Oguzhan still has to sign off (ticket 14).
// The first line names the current job from jobs.ts.
import { currentJob } from "./jobs.ts";

const { role, company } = currentJob;
const article = /^[aeiou]/i.test(role) ? "an" : "a";

export const intro = {
  heading: "Hi, I'm Oguzhan.",
  lines: [
    `I'm ${article} ${role} at ${company}. I build web interfaces, design systems and AI tools.`,
    "Work, projects and talks are to the right. The office (blog, resume, contact) is to the left.",
  ],
};

// The same welcome for the plain pages (/about and the no-JS view of /), with no game directions. DRAFT for Oguzhan.
export const pageIntro = {
  lines: ["Here's my work, projects and talks, plus links to my writing and contact details."],
};
