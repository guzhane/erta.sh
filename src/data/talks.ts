// Talks, shown on the stage at the right end of the level.

export type Talk = {
  id: string;
  title: string;
  event: string;
  year: number;
  summary: string;
  links: { label: string; url: string }[];
};

export const talks: Talk[] = [
  {
    id: "navigating-redesigns",
    title: "Navigating Redesigns",
    event: "BBT",
    year: 2024,
    summary:
      "What it takes to redesign a component library that has been around for a long time, without stopping the teams that use it.",
    links: [{ label: "Event page", url: "https://bursa.dev/event-detail/bbt-connect-atolye15-e0c52b3a" }],
  },
];
