// Only on the resume (window and /resume page): education and skills.

export type Education = { school: string; degree: string; dates: string };
export type SkillGroup = { category: string; items: string[] };

export const education: Education[] = [
  {
    school: "Yeditepe University",
    degree: "B.A. in English Language and Literature (3.45 GPA, graduated with honors)",
    dates: "Sep 2014 – Jun 2018",
  },
  {
    school: "University of North Carolina at Greensboro",
    degree: "Exchange program in English (3.80 GPA)",
    dates: "Spring 2016",
  },
];

export const skills: SkillGroup[] = [
  {
    category: "AI & Agent Tooling",
    items: ["MCP (Model Context Protocol)", "Agent Skills", "Claude Code", "Codex CLI", "JSON Schema pipelines"],
  },
  {
    category: "Frontend & Product",
    items: [
      "TypeScript",
      "React 19",
      "Next.js",
      "TanStack Start",
      "TanStack Router/Table/Form",
      "Tailwind CSS",
      "Shadcn/UI",
      "Design systems",
      "i18n (Lingui, Paraglide)",
      "Browser extensions (WXT / MV3)",
    ],
  },
  {
    category: "Backend, Edge & Data",
    items: ["Node.js", "Hono", "Cloudflare Workers & D1", "Drizzle ORM", "PostgreSQL", "GraphQL (Apollo)", "REST", "Better-Auth"],
  },
  {
    category: "Testing & Infrastructure",
    items: ["Playwright", "Vitest", "Cypress", "GitHub Actions (CI/CD)", "OpenTofu", "Docker", "Fly.io", "Git", "Linux"],
  },
];
