// Side projects, in the order you walk past them.

export type Project = {
  id: "pinlet" | "pergamon";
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
    id: "pergamon",
    name: "Pergamon",
    tagline: "An offline, hyper-compressed web library in Rust on a single USB drive.",
    status: "Open source · AGPL-3.0",
    summary:
      "Named after the ancient Library of Pergamon, a self-contained web library that packs human knowledge onto a single thumb drive and works on most devices for decades without the internet.",
    points: [
      "Custom .perg archive format with SQLite FTS5 search, solid Zstd/LZMA2 compression and BLAKE3 integrity.",
      "Frugal enough to run in under 64 MB RAM—even on a Raspberry Pi Zero—with a zero-CDN, no-JS archival reader.",
      "Bundles Wikipedia, Project Gutenberg, Stack Exchange, manuals, offline maps, a local wiki and optional local RAG AI.",
    ],
    stack: ["Rust", "Axum", "SQLite FTS5", "Zstd", "BLAKE3"],
    url: "https://github.com/guzhane/pergamon",
    linkLabel: "github.com/guzhane/pergamon",
  },
];
