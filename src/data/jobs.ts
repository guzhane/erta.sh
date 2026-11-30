// Work history, newest last (the order you walk past the buildings).

export type Job = {
  id: "yonelis" | "atolye15" | "reyz";
  company: string;
  role: string;
  dates: string;
  url?: string;
  points: string[];
};

export const jobs: Job[] = [
  {
    id: "yonelis",
    company: "Yöneliş",
    role: "Web Administrator",
    dates: "Jun 2014 – Feb 2021",
    url: "https://www.yonelis.com.tr",
    points: [
      "Kept the site reliable, fixing UI issues based on real user session data.",
      "Turned business requirements into frontend solutions.",
    ],
  },
  {
    id: "atolye15",
    company: "Atölye15",
    role: "Frontend Team Lead",
    dates: "Jan 2022 – Oct 2026",
    url: "https://atolye15.com",
    points: [
      "Led the full redesign of our shared UI library: a 3-month roadmap, shipped in under 2.",
      "Ran agile workflows and code reviews across distributed teams, and mentored engineers.",
      "Built Baumappe and Redkit, which standardized error states across every microfrontend.",
      "Shipped a production IoT dashboard solo in under 3 weeks.",
    ],
  },
  {
    id: "reyz",
    company: "Reyz",
    role: "AI Engineer",
    dates: "Oct 2026 – Present",
    url: "https://reyz.ai",
    points: ["Building Vitals, which reads how people actually work with AI, and the new reyz.ai landing page."],
  },
];
