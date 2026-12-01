// Side projects, in the order you walk past them.

export type Project = {
  id: "pinlet" | "ember";
  name: string;
  tagline: string;
  status: string;
  summary: string;
  points: string[];
  stack: string[];
  url?: string;
  linkLabel?: string;
};

export const projects: Project[] = [
  {
    id: "pinlet",
    name: "Pinlet",
    tagline: "Comments pinned to the live site, shared by everyone.",
    status: "Actively in use internally at Reyz",
    summary:
      "A Chrome extension and dashboard for leaving review comments right on the element of a live page, so nobody has to ask “which button?” again.",
    points: [
      "Pins stay on the right element across localhost, staging and production, even after the copy changes.",
      "Replies and status changes show up everywhere within a second.",
      "Coding agents such as Claude Code and Codex work the comment inbox over MCP, and hand fixes back for review.",
    ],
    stack: ["TypeScript", "Chrome extension", "Node.js", "PostgreSQL", "MCP", "Cloudflare", "Fly.io"],
    url: "https://pinlet.dev",
    linkLabel: "pinlet.dev",
  },
  {
    id: "ember",
    name: "Ember",
    tagline: "My own media center, rewritten in Rust for a tiny ARM board.",
    status: "Work in progress: being rewritten",
    summary:
      "A native Rust media client for a projector on an Orange Pi 3 LTS. It's a rewrite of my Kodi skin that keeps the interface and drops Kodi's overhead.",
    points: [
      "About 54 MB of RAM and under 1% CPU when idle.",
      "Hardware-decoded video through libmpv, under its own GPU-drawn interface.",
      "Jellyfin library, Live TV, search, and both TV remotes (IR and HDMI-CEC).",
    ],
    stack: ["Rust", "OpenGL ES", "libmpv", "SQLite", "Jellyfin"],
  },
];
