# Agent notes for erta.sh

A two-color pixel-art platformer portfolio built with Astro and plain TypeScript. Read `README.md` and
`docs/architecture.md` first.

## Rules

- **Two colors only:** ink `#1b1b1b` and cream `#f2ead8` (`src/game/render/palette.ts`, `--ink` and `--cream` in CSS).
  This covers the site's UI and art. Two exceptions exist (`docs/art-style.md`): images inside blog posts keep their
  colors, unfiltered, inside the ink frame; and in the game world, Miso (grey Scottish fold with orange eyes) and her
  fish biscuits are a deliberate spot-color exception defined in `src/game/render/palette.ts`, checked strictly by
  `pnpm shoot` and `src/game/art/sprites.test.ts`.
  Shade with dithering (`src/game/render/dither.ts`). Never use alpha, blur or image smoothing, and draw only at whole-pixel positions.
  `pnpm shoot` fails if a frame contains any disallowed color.
- **Content lives in HTML, from `src/data/`.** The canvas draws the world; text people read is rendered by Astro.
- **Art is code:** sprites are string grids, and scenery is drawn procedurally. No painted or generated images.
- **Small steps.** Change one thing, screenshot it (`pnpm shoot`), and get it reviewed before moving on.
- Run `pnpm check` before calling anything done. Tests sit next to their code as `*.test.ts`.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
