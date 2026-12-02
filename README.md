# erta.sh

The portfolio of Oguzhan Ertas, built as a small two-color pixel-art platformer. You walk right through his work, projects and talks (and on into the forest, where an old warrior stands by a fallen log), or left into his office, where the computer holds the blog, resume and contact details.

Everything on screen is **ink `#1b1b1b`** and **cream `#f2ead8`**. Shading comes from ordered dithering, never from a third color.

> Work in progress. The live site will be at [erta.sh](https://erta.sh).

## Running it

Needs Node 24+ and pnpm. On an older Node, `pnpm check` fails. The version is pinned in `.nvmrc` (fnm, nvm, CI) and in `mise.toml` (mise, which does not read `.nvmrc` by default); keep the two in step.

```sh
node -v           # must print v24 or newer
fnm use           # fnm: once per shell, or automatic with `fnm env --use-on-cd`
mise install      # mise: once; its shims then pick Node 24 in this folder
```

Tools and agents that start a non-interactive shell skip fnm's cd hook, so they keep whatever Node the parent shell had. The mise shims do not have that problem; with fnm alone, prefix the command: `fnm exec -- pnpm check`.

```sh
pnpm install
pnpm dev          # http://localhost:4321
pnpm check        # lint, typecheck, tests and build: what CI runs
```

| Command                               | What it does                                                                                                      |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                            | Dev server                                                                                                        |
| `pnpm build` / `pnpm preview`         | Static build into `dist/`, and serve it                                                                           |
| `pnpm test`                           | Unit tests (`node --test`)                                                                                        |
| `pnpm lint` / `pnpm format`           | Biome lint, or lint and fix                                                                                       |
| `pnpm typecheck`                      | `astro check`                                                                                                     |
| `pnpm run deploy` / `pnpm preview:cf` | Build and deploy to Cloudflare, or build and serve locally the Workers way (see [docs/deploy.md](docs/deploy.md)) |
| `pnpm run deploy:staging`             | Build and deploy to the isolated staging Worker (`staging.erta.sh`)                                               |
| `pnpm miso:questions` / `miso:eval`   | Inspect the last 50 anonymous Ask Miso D1 rows, or run the 22-question Gemini quality eval                        |
| `pnpm shoot <dir> <w>x<h>[@dpr]`      | Screenshot the running site in headless Chromium; fails if a frame has more than two colors                       |

## How it's built

[Astro](https://astro.build) with no UI framework. The game is plain TypeScript drawing on a `<canvas>`, while all readable content is real HTML, so it stays accessible, indexable and usable without JavaScript.

```
src/
  pages/        routes: the game at /, /about, /blog, /blog/<slug>, /resume, /rss.xml and the 404
  content/blog/ blog posts as MDX; the file name is the slug
  layouts/      Page.astro, the layout for normal (non-game) pages
  styles/       page.css, two-color styles for those pages; tokens.css, the two colors and the checker tile for every page
  components/   Resume.astro (the /resume page and the desktop's Resume window), Desktop.astro and Window.astro (the retro desktop on the office computer), AskMiso.astro (the Ask Miso dialog), Panel.astro and StopContent.astro (a stop's text), ExternalLink.astro (a new-tab link with its arrow cue)
  lib/          small pure helpers (post dates and sorting, resume ordering, the CSP hash check, JSON-LD escaping, Miso knowledge & action allowlist)
  data/         the content: jobs, projects, talks, profile, resume extras, generated Miso post text, and the words shown in the game
  game/
    main.ts     start-up: canvas, input, the loop, speech bubbles
    engine/     physics, input (keys.ts routes key presses), camera
    render/     palette, dithering, sprites, pixel font, canvas helpers
    art/        everything drawn: the character, scenery, buildings, the office, the cat, treats and the flying pig
    levels/     level definitions: where things are, and the scene state machine
    scenes/     how each scene (the street, the office) is drawn each frame
  desktop/      pure logic and icons for the retro desktop on the office computer
worker/         Cloudflare Worker for /api/miso (rate limit, D1 daily cap & anonymous log, Gemini call, 90-day prune cron)
migrations/     D1 SQL schema migrations for Ask Miso
docs/           architecture, art-style and deploy notes
scripts/        tooling (screenshots, the apple-touch-icon, Miso blog sync and quality eval)
```

`pnpm shoot` needs a headless Chromium: it uses `$CHROMIUM` if set, else Playwright's `chrome-headless-shell` if installed
(`pnpm dlx playwright install chromium-headless-shell`), else `chromium` on your PATH. Its flags are listed at the top of
`scripts/shoot.mjs`.

More detail is in [docs/architecture.md](docs/architecture.md), [docs/art-style.md](docs/art-style.md) and [docs/deploy.md](docs/deploy.md).

## License

- **Code:** [MIT](LICENSE). Use the engine, the dithering and anything else you like.
- **Content** (writing, blog posts, the CV, the character and the artwork): [CC BY-NC 4.0](CONTENT-LICENSE.md).
- **Company logos** belong to their owners and are shown only to identify past employers.
