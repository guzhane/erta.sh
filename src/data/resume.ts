// Only on the resume (window and /resume page): education and skills.

export type Education = { school: string; degree: string; dates: string };
export type SkillGroup = { category: string; items: string[] };

export const education: Education[] = [];

export const skills: SkillGroup[] = [
  { category: "Frontend", items: ["TypeScript", "React", "Next.js", "Astro", "Tailwind", "Design systems", "i18n (Lingui)"] },
  { category: "Backend", items: ["Node.js", "Hono", "GraphQL", "REST", "PostgreSQL", "Better-Auth"] },
  { category: "AI", items: ["Claude Code", "MCP", "LLM tooling"] },
  { category: "Tools", items: ["Playwright", "Cypress", "CI/CD", "Git", "Linux"] },
];
