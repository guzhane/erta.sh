// Who this site is about: used by the intro, the contact window, the resume and the page meta.

export const profile = {
  name: "Oguzhan Ertas",
  title: "AI Engineer",
  location: "Muğla, Türkiye",
  summary:
    "AI Engineer at Reyz, and a frontend lead before that. I build interfaces, the design systems behind them, and lately the tools that help people work with AI.",
  email: "oguzhan@erta.sh",
  site: "https://erta.sh",
  links: [
    { id: "linkedin", label: "LinkedIn", handle: "in/guzhane", url: "https://www.linkedin.com/in/guzhane" },
    { id: "github", label: "GitHub", handle: "guzhane", url: "https://github.com/guzhane" },
  ],
  cv: { href: "/oguzhan-ertas-cv.pdf", filename: "oguzhan-ertas-cv.pdf" },
} as const;

export type Profile = typeof profile;
