# Deploying to Cloudflare

erta.sh is a static Astro build (`dist/`) served by **Cloudflare Workers static assets** behind a small Worker (`worker/index.ts`) that runs first for `/`, `/index.html`, and `/api/*` (`assets.run_worker_first: ["/", "/index.html", "/api/*"]`, and `["/*"]` in staging). Every other path is served directly from static assets, with headers from [`public/_headers`](../public/_headers), legacy redirects from [`public/_redirects`](../public/_redirects), and unknown URLs returning `dist/404.html` (from `src/pages/404.astro`). Because Cloudflare Workers Static Assets does not apply `_headers` to `run_worker_first` responses returned via `ASSETS.fetch`, `worker/handler.ts` mirrors the same security and cache headers on those responses (tested in lockstep in `worker/handler.test.ts`). The config is [`wrangler.jsonc`](../wrangler.jsonc).

Reference: [Workers static assets](https://developers.cloudflare.com/workers/static-assets/) (config keys, `not_found_handling`, `run_worker_first`), [headers](https://developers.cloudflare.com/workers/static-assets/headers/), [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), [D1](https://developers.cloudflare.com/d1/).

## Scripts

| Command                   | What it does                                                                                                                                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run deploy`         | `pnpm build`, then `wrangler deploy`: deploys `worker/index.ts` and `dist/` to the `erta-sh` Worker                                                                                                           |
| `pnpm run deploy:staging` | `pnpm build`, then `wrangler deploy --env staging`: deploys to the isolated `erta-sh-staging` Worker                                                                                                          |
| `pnpm preview:cf`         | `pnpm build`, then `wrangler dev`: serves the build and `/api/miso` locally with local D1                                                                                                                     |
| `pnpm miso:questions`     | Queries the last 50 anonymous rows in the remote `erta-sh-miso` D1 database                                                                                                                                   |
| `pnpm miso:eval`          | Runs the 23-question Ask Miso evaluation suite against Gemini (uses `GOOGLE_AI_STUDIO_API_KEY` from `.env`)                                                                                                   |
| `pnpm analytics`          | Prints the anonymous gameplay report (last 30 days) from the remote `erta-sh-miso` D1 `events` table. Flags: `--days <N>`, `--staging`, `--local`, `--html`, `--out <path>`, `--no-open`, `--help`. Read-only |
| `pnpm analytics:html`     | Generates a self-contained local HTML visualization of the gameplay report and opens it in your browser                                                                                                       |
| `pnpm analytics:staging`  | The same report for the staging database, `erta-sh-miso-staging`                                                                                                                                              |

Wrangler runs through `pnpm dlx wrangler@4.169.1` instead of a devDependency. Wrangler pulls in `workerd` and `esbuild`, which added about 880 lines to `pnpm-lock.yaml`, native binaries to every CI install and build-script prompts, for a tool used a few times a year. Bump the pinned version in `package.json` when you want a newer one.

## First deploy (by hand)

1. `pnpm dlx wrangler@4.169.1 login` (opens a browser to authorize your Cloudflare account).
2. `pnpm run deploy` (not bare `pnpm deploy`, which is a different built-in pnpm command). The first run creates the `erta-sh` Worker and prints a `https://erta-sh.<account>.workers.dev` URL. Open it and click through `/`, `/plain/`, `/blog/` and a bogus URL (should show the 404 page).

## Attach erta.sh

The erta.sh zone must be on Cloudflare (nameservers pointed at Cloudflare at the registrar).

1. Cloudflare dashboard, Workers & Pages, the `erta-sh` Worker, Settings, Domains & Routes, **Add**, Custom Domain, enter `erta.sh`. Cloudflare creates the DNS record and issues the certificate itself.
2. Add `plain.erta.sh` the same way on the `erta-sh` Worker (and optionally `plain.staging.erta.sh` on `erta-sh-staging`). `worker/handler.ts` rewrites `/` and `/index.html` on `plain.erta.sh` (and `plain.staging.erta.sh`) to `/plain/`, while `/blog/*`, `/oguzhan-ertas-cv.pdf` and `/rss.xml` serve directly from static assets.
3. Optional: add `www.erta.sh` the same way, or leave it unset.
4. Wait for the certificate to go active (minutes), then check https://erta.sh and https://plain.erta.sh.
5. Alternative: put `"routes": [{ "pattern": "erta.sh", "custom_domain": true }]` in `wrangler.jsonc` and redeploy. Not done yet, so that the first deploy cannot touch DNS by accident.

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

`public/_headers` ships with every deploy (and `worker/handler.ts` mirrors it on `run_worker_first` asset responses): `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, a CSP, `no-cache`-style revalidation for HTML, and a one-year `immutable` cache for `/_astro/*` (hashed file names). The CSP allows only same-origin resources, plus inline styles because Astro emits per-page `<style>` blocks. It was checked with `pnpm preview:cf` on every page and the 404: no violations and the game still draws. If a new feature loads something from another origin (analytics, embeds), extend the CSP in the same change.

Scripts have no `'unsafe-inline'`. The one inline script (the `js` class toggle in `src/pages/index.astro`) is allowed by its SHA-256 hash in `script-src`; bundled scripts are kept out of the HTML by `vite.build.assetsInlineLimit` in `astro.config.mjs`, so they load from `/_astro/` under `'self'`. `pnpm build` fails if a built page has an inline script whose hash is not in `_headers`, and prints the hash to add (`src/lib/csp.ts`).

A file under `/_astro/` matches both the `/*` and the `/_astro/*` rule, and Cloudflare joins a header set by two rules with a comma. The `! Cache-Control` line in the `/_astro/*` block detaches the `/*` value first. After a deploy, check it: `curl -I https://erta.sh/_astro/<file>` must show only `Cache-Control: public, max-age=31536000, immutable`.

## Ask Miso backend (Worker, D1, secrets, cap & kill switch)

`POST /api/miso` runs in `worker/index.ts` and calls Google's Gemini API (`@google/genai/web`). All config lives in `wrangler.jsonc`:

- **Kill switch (`MISO_ENABLED`):** fail-closed. Any value other than `"true"` makes `POST /api/miso` return `503 { reason: "off" }` immediately (refunding the visitor's treat in the client) without touching rate limits, D1 or Gemini. Production starts at `"false"` until the launch gate below is complete. To shut Miso off in an emergency, set `MISO_ENABLED` to `"false"` in `wrangler.jsonc` (or the Worker dashboard) and redeploy.
- **Model (`MISO_MODEL`):** defaults to `gemini-3.5-flash-lite` (`ThinkingLevel.MINIMAL`). Changing the model is a single var change.
- **Daily cap (`MISO_DAILY_CAP`):** `300` questions per UTC day in production (`50` in staging), enforced from the D1 `questions` table (`429 { reason: "cap" }` when reached). Invalid or missing D1 config fails closed with `503`.
- **Rate limit (`MISO_RATE_LIMIT`):** Workers Rate Limiting binding allowing `6` requests per `60` seconds per `CF-Connecting-IP` (`429 { reason: "rate" }`).
- **D1 database (`MISO_DB`):** stores anonymous rows (`id`, `asked_at`, `question`, `answer`, `action`, `model`, `input_tokens`, `output_tokens`, `ok` — no IP, user agent or cookie). Migrations live in `migrations/0001_miso_questions.sql`. A daily cron trigger (`0 3 * * *`) deletes rows older than 90 days.
- **Secret (`GOOGLE_AI_STUDIO_API_KEY`):** never committed. Locally, `wrangler dev` reads it from `.env` or `.dev.vars` (both gitignored). In Cloudflare, set it with `wrangler secret put`.
- **Staging environment (`--env staging`):** deploys to `erta-sh-staging` (`https://staging.erta.sh/`) with its own D1 database (`erta-sh-miso-staging`), rate-limit namespace (`1002`), `MISO_ENABLED: "true"`, and `MISO_DAILY_CAP: "50"`.

### Production launch gate (one-time setup)

Do not enable `MISO_ENABLED: "true"` in production until every step below is done (free-tier Gemini keys allow Google to use prompts to improve products; paid-tier keys do not):

1. Move the Google AI Studio API key's Google Cloud project to the **paid tier** and create a **$10/month budget alert** on the billing account.
2. Create the production D1 database and copy its `database_id` into `wrangler.jsonc` (replacing the placeholder `00000000-0000-0000-0000-000000000000`):

   ```sh
   pnpm dlx wrangler@4.169.1 d1 create erta-sh-miso
   pnpm dlx wrangler@4.169.1 d1 migrations apply erta-sh-miso --remote
   ```
3. Upload the paid-tier API key to the production Worker:

   ```sh
   pnpm dlx wrangler@4.169.1 secret put GOOGLE_AI_STUDIO_API_KEY
   ```
4. Set `"MISO_ENABLED": "true"` in `wrangler.jsonc` and deploy (`pnpm run deploy` or merge to `prod`).
5. Smoke-test one question on `https://erta.sh` and verify it appears in `pnpm miso:questions`.

## Gameplay telemetry (`/api/events`, D1)

The game sends anonymous milestones (stops opened, zones and scenes reached, treats and quests, radio, desktop windows and links, Miso steps) to `POST /api/events`. `worker/handler.ts` validates each batch against `src/lib/telemetry-schema.ts` and writes rows to the `events` table in the same D1 database as Miso (`MISO_DB`). Rows hold no IP, cookie, user agent or device ID. `visit_id` is a random ID made per page load.

- **Migration:** `migrations/0002_telemetry_events.sql` creates `events`. Apply it before the Worker that writes to it goes live:

  ```sh
  pnpm dlx wrangler@4.169.1 d1 migrations apply erta-sh-miso --remote        # production
  pnpm dlx wrangler@4.169.1 d1 migrations apply erta-sh-miso-staging --remote # staging
  pnpm dlx wrangler@4.169.1 d1 migrations apply erta-sh-miso --local         # pnpm preview:cf
  ```

  `migrations apply` runs every migration not yet applied, so this also covers `0001_miso_questions.sql` on a new database.
- **Kill switch (`ANALYTICS_ENABLED`):** fail-closed, like `MISO_ENABLED`. Any value other than `"true"` makes `POST /api/events` answer `204` without writing (no console errors in the client). To stop writes, set it to `"false"` in `wrangler.jsonc` (or the Worker's dashboard variables) and redeploy.
- **Rate limit (`TELEMETRY_RATE_LIMIT`):** Workers Rate Limiting binding allowing `30` requests per `60` seconds per `CF-Connecting-IP` (`429` with `Retry-After: 60`). Namespace `1003` in production, `1004` in staging.
- **Validation:** bodies over 4 KB (`413`), more than 32 events per batch, unknown event types, and invalid targets or meta (`400`) are rejected. Targets are short slugs, and meta is capped at 8 keys and 256 bytes.
- **Retention:** the same `0 3 * * *` cron that prunes Miso rows deletes `events` rows older than 90 days.
- **Reading it:** `pnpm analytics` (or `pnpm analytics --days 7`, `pnpm analytics --local`), `pnpm analytics:html` (or `pnpm analytics --html --out report.html --no-open` for a self-contained local HTML visualization), and `pnpm analytics:staging`. The report reads the database only.
- **Not sent from development:** the client turns telemetry off on `localhost`, in automated browsers, and with the screenshot query parameters (`x=`, `y=`, `miso=mock`), so `pnpm shoot` runs leave no rows.

## Deliberately not done

- **No ertas.dev redirect.** Oguzhan decided against it. Old blog slugs are unchanged on erta.sh, so no redirects are needed.
- No deploy job in GitHub Actions.
