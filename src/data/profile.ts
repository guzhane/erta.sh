// Who this site is about: used by the intro, the contact window, the resume and the page meta.

export const profile = {
  name: "Oguzhan Ertas",
  title: "AI Engineer",
  location: "Istanbul, Türkiye",
  summary:
    "Product-minded AI and frontend engineer with 5+ years of shipping user-facing web apps, design systems and AI-native developer tools. I take ambiguous 0-to-1 work from design to production.",
  // Meta descriptions, one per page so search results do not repeat or cut off the summary. Keep each under 155 characters.
  // DRAFT copy written from the facts in src/data: Oguzhan still has to sign off (ticket 27).
  descriptions: {
    home: "Oguzhan Ertas, AI Engineer in Istanbul. His portfolio is a two-color pixel-art platformer: walk past his work, projects and talks, then visit the office.",
    about:
      "About Oguzhan Ertas, an AI and frontend engineer with 5+ years of shipping web apps, design systems and AI developer tools. His work, projects and talks.",
    resume:
      "Resume of Oguzhan Ertas, AI Engineer at Reyz in Istanbul: experience at Reyz, Atölye15 and Yöneliş, skills, education and a downloadable CV.",
  },
  email: "oguzhan@erta.sh",
  site: "https://erta.sh",
  links: [
    { id: "linkedin", label: "LinkedIn", handle: "in/guzhane", url: "https://www.linkedin.com/in/guzhane" },
    { id: "github", label: "GitHub", handle: "guzhane", url: "https://github.com/guzhane" },
  ],
  cv: { href: "/oguzhan-ertas-cv.pdf", filename: "oguzhan-ertas-cv.pdf" },
} as const;

export type Profile = typeof profile;
