// Work history, newest last (the order you walk past the buildings).

export type Job = {
  id: "yonelis" | "atolye15" | "reyz";
  company: string;
  role: string;
  /** Earlier roles held at the same company, oldest first. */
  previousRoles?: string[];
  dates: string;
  url?: string;
  points: string[];
};

export const jobs: Job[] = [
  {
    id: "yonelis",
    company: "Yöneliş",
    role: "Software Developer",
    previousRoles: ["Intern", "Product Owner"],
    dates: "Jun 2014 – Feb 2021",
    url: "https://www.yonelis.com.tr",
    points: [
      "Built YIP, an internal B2B pricing and quote portal for an 11,000-product catalog, with Next.js and PocketBase.",
      "Implemented ranked substring search over product and manufacturer codes using SQLite FTS5 trigrams and BM25.",
      "Shipped quote approvals with multi-currency pricing, admin-only cost rules, Excel import/export and R2 backups.",
      "Earlier as Product Owner, built the company landing page and turned customer feedback into frontend fixes.",
    ],
  },
  {
    id: "atolye15",
    company: "Atölye15",
    role: "Frontend Team Lead",
    previousRoles: ["UI Developer"],
    dates: "Jan 2022 – Oct 2026",
    url: "https://atolye15.com",
    points: [
      "Led a full redesign of the shared UI library for 5 microfrontends: a 3-month plan, shipped in under 2.",
      "Guided frontend delivery across 8–9 modules of a business-process platform, and built Redkit for shared error states.",
      "Solo-built Kemisan's cloud SCADA telemetry dashboard and shipped it to production in under 3 weeks.",
      "Set up agile workflows and code reviews, mentored engineers, and wrote the shared packages' docs.",
    ],
  },
  {
    id: "reyz",
    company: "Reyz",
    role: "AI Engineer",
    dates: "Oct 2026 – Present",
    url: "https://reyz.ai",
    points: [
      "Sole engineer on Reyz Wrapped: an agent skill that reads local transcripts, plus a Cloudflare Workers web app.",
      "Driving the Vitals frontend (AI adoption, proficiency and spend analytics) to production.",
      "Designed and built the reyz.ai marketing site solo, with interactive previews and custom shaders.",
    ],
  },
];

/** The job you have now: the one still running ("… – Present"). The site's title and employer come from it. */
// Marked pure so the game's bundle, which imports jobs but not this, leaves it out.
export const currentJob: Job = /* @__PURE__ */ (() => {
  const job = jobs.find((item) => item.dates.endsWith("Present"));
  if (!job) throw new Error("jobs.ts: no job runs to Present, so there is no current job");
  return job;
})();
