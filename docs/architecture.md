# Architecture

## Two layers

1. **The world** is a `<canvas>` drawn at low resolution and scaled up by a whole number, so pixels stay square
   and crisp. `src/game/engine/layout.ts` sizes it so at least about 160×180 art pixels are visible on any screen, lifts the
   ground on tall phone screens, and centres the office room on the screen.
2. **The content** is HTML rendered by Astro from `src/data/`. The game only shows, hides and positions it,
   for example the speech bubble over the character's head. Screen readers, search engines and visitors
   without JavaScript get the same text.

## The loop

Each frame, `main.ts`:

1. reads input (`engine/movement.ts`: keys to direction, jump and drop; `engine/keys.ts` decides what each key press
   means right now, as a pure function),
2. steps the physics of the current level (`engine/physics.ts`: acceleration, gravity, coyote time, jump buffering,
   one-way platforms, drop-through, stairs, the level's own ground line). A platform up to `STEP_HEIGHT` (3) rows above or
   below the one underfoot is walked onto like a stair, so a stack of nested ledges (the Yöneliş gable) walks like a slope;
   a drop falls through the whole stack it started from (`stairStackBottom`, `dropThroughY` on the player), so it ends on
   the ground and is never stepped back up. The physics runs in fixed steps of 1/120 s
   (`engine/fixed-step.ts`): a frame runs as many whole steps as its real time holds and carries the rest over, so a
   jump is the same at any screen refresh rate; render positions are interpolated between the previous and current step
   (`interpolatedPosition`) and drawn relative to the unrounded camera so walking does not jitter on screen,
3. advances a scene change or the computer zoom if one is running (see Scenes and the office),
4. moves the camera toward the player, easing by elapsed time rather than per frame,
5. draws the current scene back to front (`scenes/outside.ts` or `scenes/office.ts`). On the street that is the sky wash,
   sun, clouds, parallax layers (`art/scenery.ts`: bay and village only), the red pines and the signpost (world space, in
   the gaps between stops: `PINES` in `levels/outside.ts`), the ground, the static props (baked once into
   world-sized layers and blitted), Pinlet's flying pig (`art/mascot.ts`; it flaps and bobs, and holds still
   with reduced motion) on the street and the cat (`art/secrets.ts`) on the office floor, then the character and the E prompt,
6. opens or positions the speech bubble for the nearest stop (or the cat's in the office, see Levels), and updates the screen-reader
   announcement. `bubblePlacement` in `engine/bubble.ts` (pure and tested) puts a bubble above the speaker's head, off the
   signpost; when it cannot fit above with its tail, it goes beside the head instead (right if there is room, else left,
   narrowing to 200 px if it must), clear of the hero and the speaker, with a sideways tail (`.bubble[data-side]`).
7. plays procedural Web Audio sound effects (`src/game/audio/`, unlocked on first user gesture, mutable via `M` or `#mute-toggle`) and updates the street radio's distance attenuation and indoor office muffling (`docs/audio.md`).

With a panel or the desktop open the game is paused (`frameWork` in `engine/pause.ts`, pure and tested): once the hero
has come to rest the loop steps no physics and draws nothing, and only keeps time, so nothing jumps on resume. A resize,
or the camera still settling, draws one frame. The zoom and the door's iris always play; the time they advance by is
capped at 50 ms a frame (`clampFrame` in `engine/fixed-step.ts`), so a slow frame cannot skip them. The bubbles' sizes
come from a `ResizeObserver`, never from a layout read inside a frame.

Each scene picks its own integer scale (`layoutFor` in `engine/layout.ts`, pure and tested): the street shows at least
160×180 art pixels (`MIN_VIEW_W`, `MIN_VIEW_H`; adjusted from 140×140 on 2026-12-01 so the street and speech bubbles have more breathing room), and the office is scaled down on narrow screens until the whole room fits. The office is a closed box
(`roomH` rows from the floor line to the ceiling top, `roomFloor` rows of floor and wall below it) centred on the screen,
with as much backdrop above as below. On a screen taller than the
world the ground line sits at 76% of the height, blending to 66% on portrait screens (height 1.4 to 1.6 times the width),
so the world isn't squashed under an empty sky; a shorter screen keeps the world's bottom at its own bottom, and between
the two the ground moves a row at a time, so resizing never makes the world jump. With a coarse pointer the street keeps
at least `TOUCH_BAND_MIN` (68 CSS px) under the ground line, so the touch buttons never cover the street on a landscape
phone: the ground lifts just enough, at the cost of some sky. The character sprites carry a one pixel
cream halo so they read over dithered scenery. Every string-grid sprite is rasterised by `render/sprite.ts`
(`spriteToCanvas`, with an optional halo; `sprite` keeps one canvas per grid), and the procedural art draws with the
helpers in `render/shapes.ts` and `render/dither.ts`. The HTML text uses Jersey 15 (`@fontsource/jersey-15`): unlike
Pixelify Sans, its 5/S and C/O are distinct. All regular body text (the blog, about, 404, resume, and desktop blog reader)
uses Inter (`@fontsource/inter`, weight 400 only, imported by `Page.astro`, `Resume.astro`, and `Desktop.astro`). Both fonts
are self-hosted from `/_astro/`, as the CSP (`font-src 'self' data:`) requires.

`main.ts` keeps two sizes: the window the baked layers were built for, and the window the canvas covers now. On a resize
event a window that grew is covered at once (the canvas takes the new size, the scenes draw with the layers they have, and
a paused loop draws that frame); 100 ms after the last event everything is rebuilt if either size differs from the
baked one. `resizeWork` in `engine/layout.ts` makes that call (pure and tested). A `matchMedia` resolution query catches a
pixel-ratio change that comes without a resize, and a change of pointer type re-lays out too.

The physics and input code is pure and unit-tested. Drawing is checked with screenshots.

## Levels

`levels/outside.ts` holds the world size, the ground, the start position, the platforms and the **stops**
(places where content opens). The world is 1680 px wide (`WORLD_W`): office door on the left, the signpost start near
x 300, then work, projects and the talks stage, then a red-pine forest (from `FOREST_START`: a path with roots and needles, rows of pines, a darker shade). The walk ends at a fallen log and a bramble thicket (`END_START`, `art/boundaries.ts`). An old warrior stands beside that log, about the hero's height, with a sword and shield (`WANDERER_X`, drawn by `art/wanderer.ts`): a `bubble` stop whose copy is in `src/data/forest.ts`, a game joke kept out of /about and the no-JS page. Each stop has an id, `centerX`,
`halfWidth` (footprint), a kind (`bubble`, `building`, `object`, `door`, `radio`), the content it opens and a label.
Adding a stop means adding an entry there, plus a drawing: `art/markers.ts` picks the art for a stop (the buildings,
objects, stage, radio and office front; `art/markers.test.ts` checks every street stop has some) and gives the prompt's height.
The radio (`RADIO_X = 258`, `art/radio.ts`) stands beside the start and toggles procedural Electone music (`docs/audio.md`) instead of opening a panel.
The words shown (signpost boards, stop labels, the screen-reader announcement) live in `src/data/labels.ts`. Parallax layers in `art/scenery.ts` are sized from `WORLD_W` and the screen width (`layerWidth`, `layerLead`; rebuilt when a
window is wider than 720 art px) and place scenery by world x (`layerX`). A screen wider than the world shows it centered, with the
wall, the forest and the thicket carried on to the screen's edges (`art/beyond.ts`). `?x=<number>` starts the walk at that world x (for screenshots).

Platforms are generated, not measured: `levels/platforms.ts` builds them from ledge functions that sit next to the
drawing code (`buildingLedges`, `objectLedge`, `stageLedges`, `pileLedges` in `art/`), so moving the art moves
the platforms; `PILES` in `levels/outside.ts` places the stepping crates (`art/crates.ts`). A stop may have a `y`
(the platform's surface) and a `platformId`: it is then only in range while the player stands on that platform, so it is
reached by jumping only. No stop uses this today (the roof note that did was removed); the engine keeps it, tested. A
stop can also set `promptX` to draw its prompt somewhere other than its centre (the office computer). A ground stop can list
platform heights it is also usable from (`alsoAt`: the talks stage's deck and podium), so its prompt stays when you jump
up onto its art. `art/secrets.ts` draws the street's crates and Miso, the grey Scottish fold on the office floor (using spot colors
`MISO_GREY`/`MISO_SHADE` for her coat and `MISO_ORANGE`/`TREAT_GOLD` for her awake eyes): she wakes when you walk
beside her (`OFFICE_CAT_X` in `levels/office.ts`, clear of the desk and plant and disjoint from `computer`'s prompt range) and says
hello in a speech bubble (`cat` in `src/data/secrets.ts`, placed by `catSpeaking`), while `art/treats.ts` draws her golden-orange fish
biscuits (`TREAT_GOLD`/`MISO_ORANGE`) above platforms and floors (on the street's `yonelis-ridge` and `reyz-roof` roofs). The Yöneliş gable
is walkable: its ledges are nested steps derived from the roof's own shape (`buildingLedges` in `art/buildings.ts`).
`?y=<height above ground>` (with `?x=`) starts the player on the platform at that x nearest the height, for screenshots.

## Scenes and the office

The game has two scenes, the street and the office, defined as `Level`s in `levels/scenes.ts` (world and ground size,
start x, walkable range, platforms, stops, `doors`: door stop id to the scene it leads to, and `arrivals`: where you
stand after coming from another scene). `levels/outside.ts` and `levels/office.ts` hold each level's data; the drawing
sits behind one interface (`scenes/types.ts`: `resize` and `draw`) in `scenes/outside.ts` and `scenes/office.ts`. Only the
scene on screen is resized, on a real resize and each time it is entered, and it rebuilds a baked canvas only when the
arguments that canvas was built from changed, so going back through a door rebuilds nothing. `main.ts`
keeps the current level and runs the same physics, interaction, prompt and touch code in both.

Pressing E at a door stop (or the touch action button) starts a transition (`beginTransition`, `stepTransition`,
pure and tested in `levels/scenes.test.ts`): an ink iris (`render/iris.ts`) closes over about 180 ms, the scene swaps while it
is fully closed, then it opens. It moves in six whole-pixel steps per half and uses ink only, so it never adds a color.
While it runs, E, Esc, jump and drop are ignored (`routeKey`, tested in `engine/keys.test.ts`), and the player stands still. With `prefers-reduced-motion` the scene swaps at once. Leaving the office (the `exit` door,
or Esc when no panel is open) puts you at the office door outside. The office interior (`art/office-interior.ts`, drawn once
into a canvas) is sized to the 31-row hero: the desk at his waist, the monitor's top at his head. Its door, desk and
computer are placed from one set of numbers in `levels/office.ts` (`EXIT_X`, `EXIT` with the door and sign heights,
`DESK_TOP`, `COMPUTER`), which also give the stops, the prompt heights and `COMPUTER_SCREEN`. It has a `computer` stop that
opens the desktop (below): you use it standing beside the chair (`COMPUTER_STAND_X`), so the monitor stays in view, and its
prompt floats over the monitor. You walk in at `OFFICE_START_X`, out of range of both stops, and Miso naps on the floor between the
desk and the olive tree (`OFFICE_CAT_X`). The exterior is `art/office.ts`.

`?at=office` starts inside the office (the blog and resume pages link to it) and `?x=` picks the position in whichever
scene starts. Parsing is the pure `startFromSearch` in `levels/scenes.ts`. `scripts/shoot.mjs --delay MS` waits that long
after a key press or tap before capturing, to catch the mid-transition frame.

## The computer and its desktop

E at the `computer` stop zooms into the screen (`levels/zoom.ts`, pure and tested; drawn by `drawZoom` in `main.ts`): the finished
frame is copied and redrawn scaled by whole numbers (7 steps over 420 ms, nearest neighbor, around `COMPUTER_SCREEN` in
`levels/office.ts`), then the HTML desktop covers the viewport. Reduced motion skips the zoom. While it is open the game is paused,
keys are ignored and the touch buttons are hidden. "Shut down" or Esc with no window open fires `desktop:exit` on `#desktop`;
`main.ts` hides it, zooms back out with the player still at the computer, and focuses `#game-focus`.

`components/Desktop.astro` (in `index.astro`, shown by the `.is-open` class, readable as plain blocks without JS) holds the menu bar
(brand, active window label, synced mute toggle, clock, and "Shut down" with a pixel power icon), the four icons (32x32 pixel grids
in `desktop/icons.ts`, rendered as `<rect>`s: Blog, Resume, CV.pdf, Contact), the bottom status bar (keyboard Esc hint / transient
status, RSS new-tab link, and Privacy), and the Blog, Resume, Contact and Privacy windows, built on `components/Window.astro` (with a
pixel `×` close box and a CSS-only scroll cue). The Blog window lists posts from the `blog` collection and reads any clicked post
in-window by fetching its static same-origin `/blog/<slug>/` page on demand (allowlisted against the build-time slugs, cached in memory),
with a back button and an explicit new-tab "Open page" link; the standalone `/blog/` and `/resume/` pages remain untouched as the
plain-page version. The Resume window embeds `Resume.astro` with `inDesktop` (opening external links and the printable `/resume/` page
in a new tab via `ExternalLink.astro`); Contact's profile links also open in a new tab, and its and Privacy's copy live in
`data/desk.ts`. The desktop itself is modal over the game, while its menu bar, icons and status bar stay live when a window is open so
visitors can switch windows, click the backdrop to close, or shut down directly (below 1184 px wide or 420 px tall, where a window
would overlap the icons, the icon grid hides while a window is open). `desktop/desktop.ts` holds the pure, tested helpers that script
calls: `moveFocus`, `escapeAction` (back out of a blog post → close window → shut down), `statusHint`, `blogPostUrl`, `formatClock`,
`copyText`, and `openWindow` / `closeWindow` / `openBlogPost` / `closeBlogPost`. `shoot.mjs` has `--click`, `--name` and
`--page-colors` (checks HTML pages for stray color fills) for it.

## Touch controls

On `(pointer: coarse)` devices `#touch` (in `index.astro`) shows HTML buttons in the ground band: left, right, jump, and an
action button that appears only while a prompt shows and does what E does. `src/game/touch-controls.ts` wires them with
pointer events (capture, `pointercancel`, `lostpointercapture`, cleared on blur and `visibilitychange`), and
`engine/touch-input.ts` is the pure, tested pointers-to-direction/jump state. A pause (panel, scene change, zoom, desktop) hides and silences them but keeps what is held, so a finger held through a door walks on after it. The action button acts on pointerup, because a second finger's tap gets no click. The
controller is scene-agnostic, so the office and computer scenes can reuse it. `pnpm shoot --mobile` emulates touch, and
`--tap <selector>` taps an element.

## Interaction

`engine/interaction.ts` is pure logic: the nearest non-bubble stop in range, and a small state (`near`, `open`) with
`enterRange`, `openPanel` (only with a prompt showing) and `closePanel`. The game draws the key-cap prompt
(`art/prompt.ts`) above that stop. E or Enter opens its panel, Esc or the close button closes it, and the prompt returns
while the player is still in range (a short guard stops the closing keypress from reopening it). The intro bubble still
opens on approach with no key.

Panels are `src/components/Panel.astro`, rendered from `src/data/` for every non-bubble stop and keyed by
`data-panel="<stop id>"`; the game only toggles `.is-open` and focus. Door stops have no panel: they change scene. While open, movement is paused and keys cleared, focus moves to the panel heading and Tab is trapped (`tabWrap` in `engine/focus.ts`, pure and tested, shared with the desktop). A panel taller than its box scrolls, with a dithered strip and a down arrow stuck to its bottom edge until the end is reached (CSS only: `.panel-more` and its cover in `Panel.astro`). On close
focus returns to the hidden focusable `#game-focus` region (the canvas can't take focus). Without JS the panels are
plain sections of the page. A panel is centred by layout (`inset: 0; margin: auto`), not by a half-size translate, so it sits on
whole device pixels. `scripts/shoot.mjs --press e` opens a panel for screenshots.

## Ask Miso, treats and the Worker

Six daily fish-biscuit treats (`src/game/treats.ts`, pure and tested; `art/treats.ts` draws them) live in the world: two
on street rooftops (`yonelis-ridge` and `reyz-roof`) and four earned from local NPC mini-quests (`src/game/quests.ts`).
Counts persist in `localStorage` under `erta.treats` keyed by local date so all six return at local midnight; storage
failures fall back to in-memory state for the session. The HTML treat counter stays hidden until the first treat of the
day is collected.

Awake in the office, Miso shows an E prompt. With 0 treats she replies with a no-treat line; with 1 or more, E opens
`src/components/AskMiso.astro` (a modal dialog reusing the panel pause, focus trap and `dvh` mobile layout). Submitting a
question holds one treat and calls `POST /api/miso` through `src/game/miso-client.ts` (15 s timeout; `?miso=mock` returns
a canned reply in dev builds for screenshots). On success, one treat is spent, the plain-text answer (`textContent` only)
appears in Miso's speech bubble and `#game-status`, and an optional allowlisted **Show me** button (`src/lib/miso-allowlist.ts`)
either navigates to a stop (`go_to_stop`, with an iris transition across scenes) or opens a site page (`open_page`). Every
error, rate-limit, cap or kill-switch response refunds the treat and shows a canned napping line.

The backend is a Cloudflare Worker (`worker/index.ts`, `worker/handler.ts`, `worker/gemini.ts`, `worker/db.ts`) sitting in
front of static assets via `assets.run_worker_first: ["/api/*"]` in `wrangler.jsonc`. Non-`/api/*` requests delegate
directly to `ASSETS.fetch`. For `POST /api/miso`, the Worker enforces:

- `MISO_ENABLED` kill switch (fail-closed `503` when not `"true"`),
- strict JSON content-type, 1 KB payload cap and 1–200 character trimmed question validation (`400`/`413`/`415`),
- per-IP rate limiting via the `MISO_RATE_LIMIT` Workers Rate Limiting binding (`6` requests per `60` s, `429`),
- a global UTC daily cap (`MISO_DAILY_CAP`, default `300`, `429`) counted in Cloudflare D1 (`MISO_DB`, `migrations/0001_miso_questions.sql`),
- Gemini structured-output calls via `@google/genai/web` (`gemini-3.5-flash-lite`, `ThinkingLevel.MINIMAL`, byte-stable
  system instruction from `src/lib/miso-knowledge.ts` + generated `src/data/miso-posts.ts` kept in sync by
  `scripts/sync-miso-posts.mjs`), sanitizing any off-allowlist action back to `{ type: "none" }`,
- anonymous D1 logging (`asked_at`, `question`, `answer`, `action`, `model`, `input_tokens`, `output_tokens`, `ok` — no IP,
  cookie or visitor identifier) via `ctx.waitUntil`, with a daily `0 3 * * *` cron pruning rows older than 90 days.
  See `docs/deploy.md` for D1 setup, secrets, staging and the launch checklist.

### Anonymous gameplay telemetry

`src/game/telemetry.ts` records what a visit reaches: stops opened, street zones and scenes, treats and quest milestones, the
radio, desktop windows and links, and Miso steps. Each page load gets a random `visit_id` (kept in memory, not in a cookie or
storage). Events are batched (up to 32 per request) and sent with `navigator.sendBeacon` to `POST /api/events`. The batch format
and its limits live in `src/lib/telemetry-schema.ts`, which the client and `worker/handler.ts` both import. Targets are short
slugs the schema checks, and no IP, cookie or device identifier is stored. `worker/telemetry-db.ts` inserts the rows into the
`events` table (`migrations/0002_telemetry_events.sql`, in the Miso D1 database), and the daily cron prunes rows older than 90
days. `pnpm analytics` reads the table into a terminal report. Kill switch, rate limit and migration steps are in `docs/deploy.md`.

## Normal pages

`/about`, `/blog`, `/blog/<slug>`, `/resume` and the 404 are ordinary pages, not part of the game. Posts are MDX files in
`src/content/blog/` (a content collection defined in `src/content.config.ts`: title, publishedAt, summary),
rendered with `src/layouts/Page.astro` and `src/styles/page.css`. The layout sets the title, description,
canonical URL and OG tags. The same two colors apply: code blocks are cream on ink
(Shiki is off), images get an ink frame and keep their own colors (blog images are exempt from the two-color rule, see
`docs/art-style.md`). `Page.astro` puts the same row of links in a `<header class="site-header">` before
`<main>` (so the skip link passes them) and again in the footer (back to the game at `/?at=office`, Blog, Resume, About,
RSS), with the current page marked by `aria-current`. Printing drops both, prints in ink without backgrounds (status chips
get an ink frame, `pre` and `th` print ink on white) and keeps headings with what follows. The build also
writes `/rss.xml` and a sitemap.

`/resume` renders `src/components/Resume.astro` (profile, jobs newest first, projects, talks, education, skills, and a CV
download link). Its body text is Inter, on screen and in print; headings, dates, labels and the contact row stay in
the pixel font. The component carries its own scoped two-color styles and takes a `headingLevel`, so the desktop window
embeds it too (the desktop's Resume window). Education and skills come from `src/data/resume.ts`; the talks, education and skills sections are left out when they have no entries. A print stylesheet drops the nav and prints black on
white with external link URLs shown; its bullets are drawn with borders, since printing drops backgrounds. The job title
and employer shown everywhere come from `currentJob` in `src/data/jobs.ts` (the job still running), and the name from
`profile.name`.

## Accessibility, no-JS and SEO

- **Skip link.** The first focusable element on `/` is "Skip the game, read it as a page" (visible on focus), linking to `/about/`
  (`pages/about.astro`: intro, work, projects, talks and links on `Page.astro`). It is inert while the desktop is open.
- **Without JS** (`html:not(.js)`): the page reads top to bottom as h1 (name), the intro, then Work, Projects and Talks (`h2`; each stop's
  panel is an `h3`, grouped in `index.astro`) and an Elsewhere list (`components/Elsewhere.astro`: blog, resume, CV, email, LinkedIn,
  GitHub). Hidden (`display: none`): the canvas, the touch buttons, the desktop (a second copy of the resume), the speech bubbles (`.stops`), the skip link, the panels' close buttons and scroll cue, and the
  three game-only screen-reader elements (the how-to-play paragraph `#game-help`, `#game-focus` and `#game-status`).
  `components/StopContent.astro` is the text of a stop, shared by the panels and `/about`.
- **Outside links in the stop panels and inside the computer desktop** (job/project/talk sites, profile links, standalone `/blog/` and `/resume/` links, RSS) open in a new tab through
  `components/ExternalLink.astro`: `target="_blank" rel="noopener"`, a 7×7 pixel arrow after the text (an inline SVG in
  `currentColor`, hidden from screen readers and from print) and a visually hidden "(opens in a new tab)". On the standalone
  normal pages (`/resume/`, `/about/`, `/blog/`) and the no-JS Elsewhere list, links open in place.
- **With JS** the group headings and the Elsewhere list are `display: none`, panels and windows are dialogs, and `#game-status`
  (a polite live region) says which stop you are next to (`announcement` in `engine/interaction.ts`).
- **Reduced motion:** no camera easing, cloud drift, zoom, iris, prompt bob or flying-pig flap, and every
  CSS transition is `none`
  (`pnpm shoot ... --reduced-motion` emulates it).
- **Meta:** `components/SeoHead.astro` (title, description, canonical, Open Graph, Twitter, theme color, icons) is used by `index.astro`
  and `Page.astro`; `index.astro` adds the JSON-LD Person (serialised by `lib/jsonLd.ts`, which escapes `<`). Each page has
  its own description (`profile.descriptions`). `robots.txt` points at the sitemap, every page links it and the RSS feed,
  and the 404 is `noindex` with no canonical. `/og.png` is the default share image.
- **Content Security Policy** (`public/_headers`): `script-src` allows only same-origin files and the hash of the one inline
  script, the class toggle in `index.astro`. Astro is told never to inline bundled scripts, and a build step (`csp-check`
  in `astro.config.mjs`, `src/lib/csp.ts`) fails the build if any page has an inline script the header does not cover.
- **OG image** (1200x630, ink and cream with only the allowed world spot accents; the bubble and key hints are hidden because HTML text antialiases). With the dev
  server running:

  ```
  pnpm shoot public 1200x630 --url http://localhost:4321/ --name og --hide .bubble --hide .controls --hide .mute-button --page-colors --exact
  ```

  `--exact` fails on any pixel outside ink, cream, and the four allowed Miso/treat spot colors. The apple-touch-icon (180x180, the character's head from the sprite grid) is
  `node scripts/apple-touch-icon.mjs`. `shoot.mjs` also has `--no-js` (which also fails if a page taller than the viewport
  cannot be scrolled to its end), `--full` and `--reduced-motion`. It uses `$CHROMIUM`, else Playwright's
  chrome-headless-shell if installed, else `chromium` on PATH, and always hides the Astro dev toolbar. On the first load
  after a cold dev-server start Vite may reload the page while it optimises dependencies; a run caught by that reload fails
  with a page-expression error and passes when rerun.
