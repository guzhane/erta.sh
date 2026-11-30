// Who this site is about: used by the intro, the contact window, the resume and the page meta.

export const profile = {
  name: "Oguzhan Ertas",
  title: "AI Engineer",
  location: "Istanbul, Türkiye",
  summary:
    "Product-minded AI and frontend engineer with 5+ years of shipping user-facing web apps, design systems and AI-native developer tools. I take ambiguous 0-to-1 work from design to production.",
  email: "oguzhan@erta.sh",
  site: "https://erta.sh",
  links: [
    { id: "linkedin", label: "LinkedIn", handle: "in/guzhane", url: "https://www.linkedin.com/in/guzhane" },
    { id: "github", label: "GitHub", handle: "guzhane", url: "https://github.com/guzhane" },
  ],
  cv: { href: "/oguzhan-ertas-cv.pdf", filename: "oguzhan-ertas-cv.pdf" },
} as const;

export type Profile = typeof profile;
