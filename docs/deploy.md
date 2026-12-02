# Deploying to Cloudflare

erta.sh is a static Astro build (`dist/`) served by **Cloudflare Workers static assets**: no Worker script, just files. The config is [`wrangler.jsonc`](../wrangler.jsonc); headers are in [`public/_headers`](../public/_headers); unknown URLs get `dist/404.html` (from `src/pages/404.astro`).

Reference: [Workers static assets](https://developers.cloudflare.com/workers/static-assets/) (config keys, `not_found_handling`), [headers](https://developers.cloudflare.com/workers/static-assets/headers/), [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/).

## Scripts

| Command                   | What it does                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm run deploy`         | `pnpm build`, then `wrangler deploy`: uploads `dist/` to the `erta-sh` Worker            |
| `pnpm run deploy:staging` | `pnpm build`, then `wrangler deploy --env staging`: uploads `dist/` to `erta-sh-staging` |
| `pnpm preview:cf`         | `pnpm build`, then `wrangler dev`: serves the build locally the way Workers does         |

Both run Wrangler through `pnpm dlx wrangler@4.169.1` instead of a devDependency. Wrangler pulls in `workerd` and `esbuild`, which added about 880 lines to `pnpm-lock.yaml`, native binaries to every CI install and build-script prompts, for a tool used a few times a year. Bump the pinned version in `package.json` when you want a newer one.

## First deploy (by hand)

1. `pnpm dlx wrangler@4.169.1 login` (opens a browser to authorize your Cloudflare account).
2. `pnpm run deploy` (not bare `pnpm deploy`, which is a different built-in pnpm command). The first run creates the `erta-sh` Worker and prints a `https://erta-sh.<account>.workers.dev` URL. Open it and click through `/`, `/blog/`, `/resume/` and a bogus URL (should show the 404 page).

## Attach erta.sh

The erta.sh zone must be on Cloudflare (nameservers pointed at Cloudflare at the registrar).

1. Cloudflare dashboard, Workers & Pages, the `erta-sh` Worker, Settings, Domains & Routes, **Add**, Custom Domain, enter `erta.sh`. Cloudflare creates the DNS record and issues the certificate itself.
2. Optional: add `www.erta.sh` the same way, or leave it unset.
3. Wait for the certificate to go active (minutes), then check https://erta.sh.
4. Alternative: put `"routes": [{ "pattern": "erta.sh", "custom_domain": true }]` in `wrangler.jsonc` and redeploy. Not done yet, so that the first deploy cannot touch DNS by accident.

## CI deploys and branch previews (Workers Builds)

Connect the GitHub repo to the Worker instead of deploying from a laptop.

1. Worker, Settings, Builds, **Connect**, pick the GitHub repo (installs the Cloudflare GitHub app).
2. Staging Worker (`erta-sh-staging`, `staging.erta.sh`): Build command `pnpm build`, Deploy command `npx wrangler deploy --env staging`, branch `main`.
3. Production Worker (`erta-sh`, `erta.sh`): Build command `pnpm build`, Deploy command `npx wrangler deploy`, branch `prod`.
4. Enable **non-production branch builds**. Each other branch or PR then builds with `npx wrangler versions upload` and gets a preview URL like `<branch>-erta-sh.<account>.workers.dev`, posted on the PR.
5. Keep `.github/workflows/ci.yml` as it is: GitHub Actions only runs `pnpm check`. There is deliberately no deploy job there.

Set the Node version in the Builds settings (variable `NODE_VERSION=24`) because the project needs Node 24 or newer.

## Rollback

Dashboard: Worker, Deployments, pick an earlier version, **Rollback**. CLI: `pnpm dlx wrangler@4.169.1 rollback`. Or revert the commit on `main` and let Workers Builds redeploy.

## Headers

`public/_headers` ships with every deploy: `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a CSP, `no-cache`-style revalidation for HTML, and a one-year `immutable` cache for `/_astro/*` (hashed file names). The CSP allows only same-origin resources, plus inline styles because Astro emits per-page `<style>` blocks. It was checked with `pnpm preview:cf` on every page and the 404: no violations and the game still draws. If a new feature loads something from another origin (analytics, embeds), extend the CSP in the same change.

Scripts have no `'unsafe-inline'`. The one inline script (the `js` class toggle in `src/pages/index.astro`) is allowed by its SHA-256 hash in `script-src`; bundled scripts are kept out of the HTML by `vite.build.assetsInlineLimit` in `astro.config.mjs`, so they load from `/_astro/` under `'self'`. `pnpm build` fails if a built page has an inline script whose hash is not in `_headers`, and prints the hash to add (`src/lib/csp.ts`).

A file under `/_astro/` matches both the `/*` and the `/_astro/*` rule, and Cloudflare joins a header set by two rules with a comma. The `! Cache-Control` line in the `/_astro/*` block detaches the `/*` value first. After a deploy, check it: `curl -I https://erta.sh/_astro/<file>` must show only `Cache-Control: public, max-age=31536000, immutable`.

## Deliberately not done

- **No ertas.dev redirect.** Oguzhan decided against it. Old blog slugs are unchanged on erta.sh, so no redirects are needed.
- No deploy job in GitHub Actions.
- No `routes` in `wrangler.jsonc`, see above.
