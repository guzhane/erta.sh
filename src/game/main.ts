// Starts the game: canvas, input, the loop, the speech bubbles over the character, the stop panels (E to open) and
// the scenes (the street and the office, joined by doors).

import { wanderer } from "../data/forest.ts";
import { treatCounterText, treatFoundAnnouncement } from "../data/labels.ts";
import { type QuestNpcId, questAnnouncements, questNpcs } from "../data/quests.ts";
import { rokeMage } from "../data/roke.ts";
import { cat, miso, misoCharCount, misoTreatsLeft } from "../data/secrets.ts";
import { MISO_ALLOWLIST } from "../lib/miso-allowlist.ts";
import { loadThemePreference, resolveTheme, saveThemePreference, type ThemePreference, toggleTheme } from "../lib/theme.ts";
import { jumpFall, jumpRise, palette, side, walk } from "./art/character.ts";
import { markerHeight } from "./art/markers.ts";
import { FISHERMAN_X, npcBox, npcHead, npcPromptSpot, RECRUITER_X, STAGEHAND_X } from "./art/npcs.ts";
import { drawPrompt } from "./art/prompt.ts";
import { sparrowhawkBox, sparrowhawkHead } from "./art/roke.ts";
import { catAwake, catBox, catPromptSpot, catSpeaking, catSpot } from "./art/secrets.ts";
import { signpostBounds } from "./art/signpost.ts";
import { createAudioEngine } from "./audio/engine.ts";
import { footstepEvent, landingIntensity } from "./audio/events.ts";
import { radioMix } from "./audio/spatial.ts";
import { surfaceFor } from "./audio/surface.ts";
import { bubblePlacement, type Rect } from "./engine/bubble.ts";
import { clampFrame, START_REMAINDER } from "./engine/fixed-step.ts";
import { tabWrap } from "./engine/focus.ts";
import {
  announcement,
  type CatStop,
  canOpen,
  catInteractable,
  closePanel,
  enterRange,
  idleInteraction,
  keepAnnounced,
  type NpcStop,
  nearestInteractable,
  openPanel,
  promptVisible,
} from "./engine/interaction.ts";
import { type KeyAction, routeKey } from "./engine/keys.ts";
import {
  type Layout,
  layoutFor,
  type ResizeSizes,
  resizeWork,
  resolutionQuery,
  TOUCH_BAND_MIN,
  type Viewport,
} from "./engine/layout.ts";
import { activeStop, cameraForPlayer, jumpHeld, movementDirection, updateMovementKeys } from "./engine/movement.ts";
import { frameWork } from "./engine/pause.ts";
import { advancePlayer, clearControlIntent, createPlayer, interpolatedPosition, type PlayerState } from "./engine/physics.ts";
import { COMPUTER_SCREEN } from "./levels/office.ts";
import {
  HIDDEN_BOX_ID,
  isSkyEntryJump,
  OFFICE_ROOF_ID,
  RADIO_X,
  SIGN_LEFT,
  SIGN_RIGHT,
  SIGNPOST_X,
  STOP_RANGE,
  type Stop,
  shouldRevealHiddenBox,
  shouldTriggerRoofWarp,
  standingStart,
  startHeightFromSearch,
  WANDERER_X,
} from "./levels/outside.ts";
import {
  arrivalX,
  beginTransition,
  eligibleTreats,
  irisOpenness,
  LEVELS,
  resolveStopTarget,
  type SceneId,
  sceneAt,
  startFromSearch,
  stepTransition,
} from "./levels/scenes.ts";
import {
  createSkyRuntime,
  isSkyAscendJump,
  isSkyScene,
  SKY_FALL_Y,
  type SkyRuntime,
  solidSkyPlatforms,
  stepSkyRuntime,
} from "./levels/sky.ts";
import { startZoom, stepZoom, type Zoom, zoomFactor, zoomFactors, zoomOrigin } from "./levels/zoom.ts";
import {
  askMiso,
  isMockEnabled,
  type MisoAction,
  mockActionFromSearch,
  mockTreatsFromSearch,
  normalizeQuestion,
  validateAction,
} from "./miso-client.ts";
import {
  answerRecruiterQuiz,
  emptyQuests,
  loadQuests,
  npcGreetingLines,
  type QuestState,
  recordMetMiso,
  recordStopOpened,
  recruiterQuestionForDay,
  resetQuestsIfNewDay,
  saveQuests,
  talkToNpc,
} from "./quests.ts";
import { context2d, createCanvas } from "./render/canvas.ts";
import { drawIris } from "./render/iris.ts";
import { CREAM, ink, setPaletteInverted } from "./render/palette.ts";
import { spriteToCanvas, thinHalo } from "./render/sprite.ts";
import { createOfficeArt } from "./scenes/office.ts";
import { createOutsideArt } from "./scenes/outside.ts";
import { createRokeArt } from "./scenes/roke.ts";
import { createSkyArt } from "./scenes/sky.ts";
import type { SceneArt } from "./scenes/types.ts";
import { createBrowserTelemetry } from "./telemetry.ts";
import { setupTouchControls } from "./touch-controls.ts";
import {
  available,
  findPickedTreats,
  hasFound,
  loadTreats,
  localDay,
  pickUp,
  resetIfNewDay,
  saveTreats,
  shouldShowTreatCounter,
  spend,
  TREAT_COUNT,
  type TreatState,
} from "./treats.ts";

const HERO_HALF_W = 9;
const STRIDE = 5;
const BUBBLE_GUTTER = 16;
// Rows between the ground and the tip of the "E" prompt's pointer.
const PROMPT_TIP = 58;
// Rows between the hero's head and the prompt's pointer when the stop is on a platform.
const PROMPT_GAP = 3;
const REOPEN_GUARD_MS = 250;
// Wait this long after the last resize event before rebuilding the layers (mobile URL bars resize on every scroll).
const RESIZE_DEBOUNCE_MS = 100;
const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled])";

function mirrored(src: HTMLCanvasElement): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(src.width, src.height);
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return canvas;
}

// The hero's sprites carry a one pixel cream halo, so he reads over dithered scenery.
const heroSprite = (rows: string[]) => spriteToCanvas(rows, palette, thinHalo(CREAM));

function bothWays(rows: string[]) {
  const right = heroSprite(rows);
  return [right, mirrored(right)];
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// A link, button, field or other control that wants its own keys: the game leaves the keyboard to it.
function interactiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest("a, button, input, textarea, select, [contenteditable='true']"));
}

function isTextInput(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

// Keeps Tab inside `container`, whose focusable controls are `items` (engine/focus.ts decides where it goes).
function trapTab(event: KeyboardEvent, container: HTMLElement, items: HTMLElement[]) {
  const active = document.activeElement;
  const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
  const target = tabWrap(items.length, index, event.shiftKey, container.contains(active));
  if (target === null) return;
  event.preventDefault();
  items[target]?.focus();
}

export function startGame(canvas: HTMLCanvasElement, bubbles: HTMLElement[], panels: HTMLElement[]) {
  const ctx = context2d(canvas);
  const prompt = document.getElementById("controls");
  const plainSiteLink = document.getElementById("plain-site-link");
  const hud = document.querySelector<HTMLElement>(".hud");
  const treatCounter = document.getElementById("treat-counter");
  const touchRoot = document.getElementById("touch");
  // Where focus goes when a panel closes: the canvas is not focusable, so a hidden focusable region stands in for the game.
  const gameFocus = document.getElementById("game-focus") ?? document.body;
  // A polite live region: tells screen reader users which stop they are next to or when a treat is picked up.
  const gameStatus = document.getElementById("game-status");
  let announcedStopText = "";
  let announcedStop: Stop | CatStop | NpcStop | undefined;
  const mockMode = isMockEnabled(window.location.search, import.meta.env.DEV);
  const seededTreats = mockTreatsFromSearch(window.location.search, import.meta.env.DEV);
  const mockAction = mockActionFromSearch(window.location.search, import.meta.env.DEV);
  const storage = browserStorage();

  function initialTreatState(): TreatState {
    const today = localDay();
    if (seededTreats === null) return loadTreats(storage, today);
    return {
      day: today,
      found: Array.from({ length: seededTreats }, (_, i) => `mock-${i + 1}`),
      spent: 0,
    };
  }

  let treatState = initialTreatState();
  let foundSet = new Set(treatState.found);
  let quests: QuestState = seededTreats === null ? loadQuests(storage, treatState.day) : emptyQuests(treatState.day);
  let activeNpcBubble: { id: QuestNpcId; lines: readonly string[] } | null = null;

  function saveTreatState() {
    if (seededTreats === null) saveTreats(storage, treatState);
  }

  function saveQuestState() {
    if (seededTreats === null) saveQuests(storage, quests);
  }

  function updateTreatCounter() {
    if (!treatCounter) return;
    treatCounter.hidden = !shouldShowTreatCounter(treatState);
    treatCounter.textContent = treatCounterText(available(treatState));
  }

  function ensureCurrentDay() {
    const today = localDay();
    const resetTreats = resetIfNewDay(treatState, today);
    const resetQuests = resetQuestsIfNewDay(quests, today);
    if (resetTreats === treatState && !resetQuests.reset) return;
    if (resetTreats !== treatState) {
      treatState = resetTreats;
      foundSet = new Set();
      saveTreatState();
      updateTreatCounter();
      if (interaction.open === cat.id && !misoBusy) syncMisoLocked();
    }
    if (resetQuests.reset) {
      quests = resetQuests.state;
      saveQuestState();
      activeNpcBubble = null;
    }
    stale = true;
  }
  updateTreatCounter();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let themePref: ThemePreference = loadThemePreference(storage);
  let darkMode = resolveTheme(themePref) === "dark";

  function buildHeroSprites() {
    const walkingRight = walk.map(heroSprite);
    return {
      standing: bothWays(side),
      walking: [walkingRight, walkingRight.map(mirrored)],
      rising: bothWays(jumpRise),
      falling: bothWays(jumpFall),
    };
  }
  type HeroSprites = ReturnType<typeof buildHeroSprites>;
  const heroSpriteCache: Partial<Record<"light" | "dark", HeroSprites>> = {};
  function currentHeroSprites(): HeroSprites {
    const key = darkMode ? "dark" : "light";
    heroSpriteCache[key] ??= buildHeroSprites();
    return heroSpriteCache[key];
  }

  function applyTheme(markStale = true) {
    if (themePref === null) delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = themePref;
    darkMode = resolveTheme(themePref) === "dark";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", darkMode ? "#1b1b1b" : "#f2ead8");
    setPaletteInverted(darkMode);
    if (markStale) {
      if (layout.W > 0) art[level.id].resize(layout.W, layout.H, layout.H - (layout.artY + level.groundY));
      stale = true;
    }
  }
  applyTheme(false);

  const art: Record<SceneId, SceneArt> = {
    outside: createOutsideArt(),
    office: createOfficeArt(),
    sky: createSkyArt("sky"),
    sky2: createSkyArt("sky2"),
    sky3: createSkyArt("sky3"),
    roke: createRokeArt(),
  };
  const hiddenBox = LEVELS.outside.platforms.find((p) => p.id === HIDDEN_BOX_ID);
  const officeRoof = LEVELS.outside.platforms.find((p) => p.id === OFFICE_ROOF_ID);
  const keys = new Set<string>();

  let layout: Layout = { scale: 1, W: 0, H: 0, artY: 0 };
  const start = startFromSearch(window.location.search);
  let skyRuntime: SkyRuntime = createSkyRuntime(isSkyScene(start.scene) ? start.scene : "sky");
  const telemetry = createBrowserTelemetry(start.scene);
  let firstMoveTracked = false;
  let level = LEVELS[start.scene];
  let sceneState = sceneAt(start.scene);
  // ?y= (street only) starts on a platform; the spot is always on a platform or the ground, never inside the art.
  const height = start.scene === "outside" ? startHeightFromSearch(window.location.search) : null;
  const spot =
    level.startY !== undefined
      ? (() => {
          const under = level.platforms.find((p) => start.x >= p.x1 && start.x <= p.x2);
          return under
            ? { x: start.x, y: under.y, supportId: under.id }
            : { x: start.x, y: level.startY, supportId: level.startSupportId ?? "ground" };
        })()
      : standingStart(start.x, height, level.platforms, level.groundY);
  let player: PlayerState = { ...createPlayer(spot.x, spot.y), supportId: spot.supportId };
  let hiddenBoxRevealed = start.scene === "outside" && (spot.supportId === HIDDEN_BOX_ID || spot.supportId === OFFICE_ROOF_ID);
  let previousPlayer: PlayerState = player;
  const startX = player.x;
  let cameraX = 0;
  let facing: -1 | 1 = start.scene === "roke" ? -1 : 1;
  let walked = 0;
  let previousTime = 0;
  // Frame time not yet simulated: the physics runs in fixed steps (engine/fixed-step.ts).
  let stepRemainder = START_REMAINDER;
  let openStop: string | null = null;
  let interaction = idleInteraction;
  let closedAt = Number.NEGATIVE_INFINITY;
  let jumpPressed = false;
  let dropPressed = false;
  // The desktop on the office computer: zooming in or out, or open (the game is paused behind it).
  const desktop = document.getElementById("desktop");
  const snapshot = document.createElement("canvas");
  const snapshotCtx = context2d(snapshot);
  let zoom: Zoom | null = null;
  let desktopOpen = false;
  const audio = createAudioEngine();
  const muteButton = document.getElementById("mute-toggle");
  const misoSpot = catSpot();
  let radioPlaying = false;
  let prevCatAwake = start.scene === "office" && misoSpot !== undefined && catAwake(player, misoSpot);
  const touch = touchRoot ? setupTouchControls(touchRoot, open) : undefined;
  const coarsePointer = window.matchMedia("(pointer: coarse)");

  function syncMuteButton() {
    const muted = audio.isMuted();
    if (muteButton) {
      muteButton.classList.toggle("is-muted", muted);
      muteButton.setAttribute("aria-pressed", String(muted));
      muteButton.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
      muteButton.setAttribute("title", muted ? "Unmute sound (M)" : "Mute sound (M)");
    }
    desktop?.dispatchEvent(new CustomEvent("desktop:mute-sync", { detail: { muted } }));
  }

  function toggleMute(fromPointer = false) {
    audio.toggleMute();
    syncMuteButton();
    if (fromPointer && muteButton && document.activeElement === muteButton && !desktopOpen && interaction.open === null) {
      gameFocus.focus();
    }
  }

  // The window everything was built for, and the one the canvas covers (larger while a grown window waits to settle).
  let sizes: ResizeSizes = { baked: { w: 0, h: 0, dpr: 0 }, canvas: { w: 0, h: 0, dpr: 0 } };
  // While the game is paused (engine/pause.ts) a frame is drawn only when this is set, or when the camera moved.
  let stale = true;
  let drawnOffsetX = Number.NaN;

  function viewport(): Viewport {
    return { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 };
  }

  // Lays the level out for the window now and sizes the canvas to it, which clears it: the next frame draws, paused or not.
  function sizeCanvas(now: Viewport) {
    // The touch buttons (shown for a coarse pointer, see pages/index.astro) need room under the ground line.
    const minBand = touchRoot && coarsePointer.matches ? TOUCH_BAND_MIN * now.dpr : 0;
    layout = layoutFor(level, now.w * now.dpr, now.h * now.dpr, minBand);
    const { scale, W, H } = layout;
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${(W * scale) / now.dpr}px`;
    canvas.style.height = `${(H * scale) / now.dpr}px`;
    ctx.imageSmoothingEnabled = false;
    sizes = { ...sizes, canvas: now };
    cameraX = cameraForPlayer(player.x, facing, W, level.worldW, true, cameraX, 0);
    stale = true;
  }

  function resize(force = false) {
    const now = viewport();
    if (!force && !resizeWork(sizes, now, "settled").bake) return;
    sizeCanvas(now);
    sizes = { baked: now, canvas: now };
    const { scale, W, H, artY } = layout;
    const groundBand = H - (artY + level.groundY);
    // Only the scene on screen: the layout is this level's, and the other scene is resized when its door is used.
    art[level.id].resize(W, H, groundBand);
    // The touch buttons live in this band below the ground line (CSS pixels).
    document.documentElement.style.setProperty("--ground-band", `${Math.round((groundBand * scale) / now.dpr)}px`);
  }

  // Unrounded screen x of world x = 0; used to place the hero relative to the camera without double-rounding jitter.
  function worldOriginX() {
    return layout.W >= level.worldW ? Math.round((layout.W - level.worldW) / 2) : -cameraX;
  }

  // Whole-pixel screen x of world x = 0 for drawing the scene.
  function worldOffsetX() {
    return Math.round(worldOriginX());
  }

  // The bubbles' sizes, read when the browser has just laid them out (first layout, a resize, the web font arriving)
  // and never inside a frame, where a read after a style write would force a layout.
  const bubbleSizes = new Map<Element, { w: number; h: number }>();
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        // Only its natural size: a bubble narrowed to fit beside a head (below) is not measured.
        if (target instanceof HTMLElement && !target.style.width) {
          bubbleSizes.set(target, { w: target.offsetWidth, h: target.offsetHeight });
        }
      }
    });
    for (const bubble of bubbles) observer.observe(bubble);
  }
  // The last position written, so a bubble that has not moved costs no style work.
  let placed = "";
  const catBubble = bubbles.find((bubble) => bubble.dataset.stop === cat.id);
  const misoBubbleBody = catBubble?.querySelector<HTMLElement>("[data-miso-bubble-body]");
  const misoActionButton = catBubble?.querySelector<HTMLButtonElement>("[data-miso-action]") ?? null;
  type MisoBubbleMode = "greeting" | "no-treat" | "answer";
  let misoBubbleMode: MisoBubbleMode = "greeting";
  let misoAnswerText = "";
  let misoAction: MisoAction | null = null;
  let renderedMisoMode: MisoBubbleMode = "greeting";
  let renderedMisoText = "";
  let renderedMisoActionKey = "";
  const pinletBoard = LEVELS.outside.platforms.find((platform) => platform.id === "pinlet-board");
  const npcStops: readonly NpcStop[] = [
    { id: "fisherman", centerX: FISHERMAN_X, kind: "npc", label: questNpcs.fisherman.heading },
    { id: "recruiter", centerX: RECRUITER_X, kind: "npc", label: questNpcs.recruiter.heading },
    { id: "stagehand", centerX: STAGEHAND_X, kind: "npc", label: questNpcs.stagehand.heading },
    ...(pinletBoard
      ? [
          {
            id: "pig" as const,
            centerX: 900,
            kind: "npc" as const,
            label: questNpcs.pig.heading,
            y: pinletBoard.y,
            platformId: pinletBoard.id,
          },
        ]
      : []),
    { id: "warrior", centerX: WANDERER_X, kind: "npc", label: questNpcs.warrior.heading },
  ];

  function currentStops(changing: boolean): readonly (Stop | CatStop | NpcStop)[] {
    if (interaction.open !== null || changing) return level.stops;
    if (level.id === "outside") return [...level.stops, ...npcStops];
    if (level.id === "office") {
      const catStop = catInteractable(cat, misoSpot, catAwake(player, misoSpot));
      return catStop ? [...level.stops, catStop] : level.stops;
    }
    return level.stops;
  }

  function writeBubbleLines(bubble: HTMLElement, body: HTMLElement, lines: readonly string[]) {
    body.replaceChildren(
      ...lines.map((line) => {
        const p = document.createElement("p");
        p.textContent = line;
        return p;
      }),
    );
    bubble.style.width = "";
    bubbleSizes.delete(bubble);
    placed = "";
  }

  function setMisoBubble(lines: readonly string[]) {
    if (!catBubble || !misoBubbleBody) return;
    writeBubbleLines(catBubble, misoBubbleBody, lines);
  }

  const renderedNpcLines = new Map<string, readonly string[]>();

  function npcBubbleStopId(id: QuestNpcId): string {
    return id === "warrior" ? wanderer.id : id;
  }

  function syncNpcBubble(stopId: string, lines: readonly string[]) {
    const bubble = bubbles.find((item) => item.dataset.stop === stopId);
    const body = bubble?.querySelector<HTMLElement>("[data-npc-bubble-body]");
    if (!bubble || !body) return;
    const prev = renderedNpcLines.get(stopId);
    if (prev && prev.length === lines.length && prev.every((line, i) => line === lines[i])) return;
    renderedNpcLines.set(stopId, lines);
    writeBubbleLines(bubble, body, lines);
  }

  function syncMisoBubble() {
    const nextAction = misoBubbleMode === "answer" ? misoAction : null;
    const greetingKey = available(treatState) > 0 ? "treats" : "empty";
    const nextText = misoBubbleMode === "answer" ? misoAnswerText : misoBubbleMode === "greeting" ? greetingKey : "";
    const nextActionKey = nextAction ? `${nextAction.type}:${nextAction.target}` : "";
    if (renderedMisoMode === misoBubbleMode && renderedMisoText === nextText && renderedMisoActionKey === nextActionKey) {
      return;
    }
    renderedMisoMode = misoBubbleMode;
    renderedMisoText = nextText;
    renderedMisoActionKey = nextActionKey;
    if (misoActionButton) misoActionButton.hidden = !(misoBubbleMode === "answer" && misoAction !== null);
    const lines =
      misoBubbleMode === "no-treat"
        ? [miso.noTreat]
        : misoBubbleMode === "answer"
          ? [misoAnswerText]
          : available(treatState) > 0
            ? cat.hasTreatsLines
            : cat.lines;
    setMisoBubble(lines);
  }

  // All in screen art pixels. `avoid` holds the characters' boxes, which a bubble beside the head keeps clear of, and
  // `sideHead` is where such a bubble points if not at the head (see engine/bubble.ts).
  function updateBubbles(
    stopId: string | null,
    head: { x: number; y: number },
    avoid: readonly Rect[],
    sideHead: { x: number; y: number } = head,
  ) {
    if (stopId !== openStop) {
      for (const bubble of bubbles) bubble.classList.toggle("is-open", bubble.dataset.stop === stopId);
      if (stopId === "intro" || stopId === wanderer.id) audio.sfx.bubble(stopId === "intro" ? "intro" : "wanderer");
      openStop = stopId;
    }
    const bubble = bubbles.find((item) => item.dataset.stop === stopId);
    if (!bubble) return;

    const dpr = window.devicePixelRatio || 1;
    const css = (art: number) => (art * layout.scale) / dpr;
    // The signpost's boards in screen CSS pixels (only the street has one).
    let sign = null;
    if (level.id === "outside") {
      const board = signpostBounds(worldOffsetX() + SIGNPOST_X, layout.artY + level.groundY, SIGN_RIGHT, SIGN_LEFT);
      sign = { left: css(board.left), right: css(board.right), top: css(board.top), bottom: css(board.bottom) };
    }
    // Measured here only until the observer's first report (or in a browser without one). Cache natural size before
    // any narrowing `style.width` write below so ResizeObserver ignoring narrowed bubbles never causes per-frame reads.
    let size = bubbleSizes.get(bubble);
    if (!size) {
      size = { w: bubble.offsetWidth, h: bubble.offsetHeight };
      if (!bubble.style.width) bubbleSizes.set(bubble, size);
    }
    const place = bubblePlacement(
      { w: window.innerWidth, h: window.innerHeight },
      { x: css(head.x), y: css(head.y) },
      sign,
      size,
      BUBBLE_GUTTER,
      avoid.map((box) => ({ left: css(box.left), top: css(box.top), right: css(box.right), bottom: css(box.bottom) })),
      { x: css(sideHead.x), y: css(sideHead.y) },
    );
    const key = `${stopId} ${place.left} ${place.top} ${place.tail} ${place.side} ${place.width}`;
    if (key === placed) return;
    placed = key;
    bubble.style.left = `${place.left}px`;
    bubble.style.top = `${place.top}px`;
    bubble.style.width = place.width ? `${place.width}px` : "";
    bubble.style.setProperty("--tail", `${place.tail}px`);
    // Beside the head the tail points sideways (index.astro styles [data-side]).
    if (place.side) bubble.dataset.side = place.side;
    else delete bubble.dataset.side;
  }

  function frame(now: number) {
    const time = now / 1000;
    const delta = previousTime ? time - previousTime : 0;
    previousTime = time;
    // Mid-transition the player stands still and nothing can be pressed.
    const changing = sceneState.transition !== null || zoom !== null || desktopOpen;
    const keyboardDirection =
      interaction.open !== null || changing || interactiveTarget(document.activeElement) ? 0 : movementDirection(keys);
    const direction = keyboardDirection || (touch?.direction() ?? 0);
    if (keyboardDirection !== 0) telemetry.setInputMode("keyboard");
    else if (touch?.direction()) telemetry.setInputMode("touch");
    if (touch?.consumeJump() && !changing) jumpPressed = true;
    if (!firstMoveTracked && (direction !== 0 || jumpPressed)) {
      firstMoveTracked = true;
      telemetry.trackFirstMove(jumpPressed ? "jump" : direction < 0 ? "left" : "right");
    }
    ensureCurrentDay();
    const previousX = player.x;
    // Behind an open panel or the desktop the game is paused: no physics, and a frame only when something changed.
    const work = frameWork({
      panelOpen: interaction.open !== null,
      desktopOpen,
      zooming: zoom !== null,
      changingScene: sceneState.transition !== null,
      atRest: player.grounded && player.vx === 0,
      stale,
    });
    stale = false;
    let landedThisFrame = false;
    if (work === "play") {
      let activePlatforms = level.platforms;
      if (isSkyScene(level.id)) {
        const skyStep = stepSkyRuntime(skyRuntime, player, delta, reducedMotion.matches);
        skyRuntime = skyStep.runtime;
        if (skyStep.carry.dx !== 0 || skyStep.carry.dy !== 0) {
          player = {
            ...player,
            x: Math.min(level.playMax, Math.max(level.playMin, player.x + skyStep.carry.dx)),
            y: player.y + skyStep.carry.dy,
          };
        }
        if (skyStep.bounceVelocity !== null) {
          player = {
            ...player,
            vy: skyStep.bounceVelocity,
            grounded: false,
            supportId: null,
          };
          audio.sfx.jump();
        }
        if (skyStep.dissolvedUnderfoot) {
          player = { ...player, grounded: false, supportId: null };
          audio.sfx.drop();
        }
        if (skyStep.hazardKnockback) {
          player = {
            ...player,
            vx: skyStep.hazardKnockback.vx,
            vy: skyStep.hazardKnockback.vy,
            grounded: false,
            supportId: null,
          };
          audio.sfx.drop();
        }
        activePlatforms = solidSkyPlatforms(skyRuntime, reducedMotion.matches);
      }
      const advanced = advancePlayer(
        player,
        stepRemainder,
        { horizontal: direction, jumpPressed, jumpHeld: jumpHeld(keys) || (touch?.jumpHeld() ?? false), dropPressed },
        delta,
        activePlatforms,
        { minX: level.playMin, maxX: level.playMax },
        level.groundY,
      );
      if (advanced.previous) previousPlayer = advanced.previous;
      player = advanced.player;
      stepRemainder = advanced.remainder;
      if (advanced.events.dropped) audio.sfx.drop();
      if (advanced.events.landedSpeed > 0) {
        landedThisFrame = true;
        audio.sfx.land(surfaceFor(level.id, player.supportId, player.x), landingIntensity(advanced.events.landedSpeed));
      }
      if (advanced.events.jumped) audio.sfx.jump();
      if (level.id === "outside" && isSkyEntryJump(player)) {
        activeNpcBubble = null;
        goTo("sky");
      } else if (isSkyScene(level.id)) {
        const nextSky = isSkyAscendJump(level.id, player);
        if (nextSky) {
          goTo(nextSky);
        } else if (player.y > SKY_FALL_Y) {
          // Falling respawns cleanly at the start of the current sky level; use the exit post or Esc to leave.
          skyRuntime = createSkyRuntime(level.id);
          player = {
            ...createPlayer(level.startX, level.startY ?? level.groundY),
            supportId: level.startSupportId ?? "ground",
          };
          previousPlayer = player;
          facing = 1;
          stepRemainder = START_REMAINDER;
          cameraX = cameraForPlayer(player.x, facing, layout.W, level.worldW, true, 0, 0);
          audio.sfx.drop();
          stale = true;
        }
      }
      // A frame shorter than a step (screens over 120 Hz) runs none; the press waits for the next one.
      if (advanced.steps > 0) {
        jumpPressed = false;
        dropPressed = false;
      }
      if (level.id === "outside" && !changing) {
        if (!hiddenBoxRevealed && hiddenBox && shouldRevealHiddenBox(player, hiddenBox)) {
          hiddenBoxRevealed = true;
          stale = true;
          audio.sfx.copyFeedback(true);
        }
        if (officeRoof && shouldTriggerRoofWarp(player, direction, officeRoof.y)) {
          goTo("roke");
        }
      }
    } else {
      // Nothing pressed while paused may fire on resume, and the steps start over from a clean phase.
      jumpPressed = false;
      dropPressed = false;
      stepRemainder = START_REMAINDER;
      previousPlayer = player;
    }
    // A slow frame (the one that builds a scene, say) must not carry the iris or the zoom past frames nobody saw.
    const animationMs = clampFrame(delta) * 1000;
    if (zoom) {
      const wasIn = zoom.dir === "in";
      zoom = stepZoom(zoom, animationMs);
      if (!zoom && wasIn) showDesktop();
    }
    const previousScene = sceneState.scene;
    sceneState = stepTransition(sceneState, animationMs);
    if (sceneState.scene !== previousScene) enterScene(sceneState.scene, previousScene);
    if (level.id === "outside") telemetry.trackStreetX(player.x);

    let announcedPickupThisFrame = false;
    if (work === "play" && !changing && interaction.open === null) {
      const picked = findPickedTreats(player, eligibleTreats(level.treats, player.supportId), treatState);
      for (const spot of picked) {
        const next = pickUp(treatState, spot.id);
        if (!next.picked) continue;
        treatState = next.state;
        telemetry.trackTreatFound(spot.id);
        foundSet.add(spot.id);
        saveTreatState();
        updateTreatCounter();
        announcedPickupThisFrame = true;
        audio.sfx.copyFeedback(true);
        if (gameStatus) gameStatus.textContent = treatFoundAnnouncement(treatState.found.length, TREAT_COUNT);
      }
    }

    // The hint and counter stay out of the way during scene changes, the zoom and while the desktop is open.
    const busy = sceneState.transition !== null || zoom !== null || desktopOpen;
    prompt?.classList.toggle("is-busy", busy);
    plainSiteLink?.classList.toggle("is-busy", busy);
    hud?.classList.toggle("is-busy", busy);
    treatCounter?.classList.toggle("is-busy", busy);
    if (direction !== 0) facing = direction;
    const prevWalked = walked;
    walked += Math.abs(player.x - previousX);
    const step = footstepEvent(prevWalked, walked, player.grounded, player.vx);
    if (step && !landedThisFrame) audio.sfx.step(surfaceFor(level.id, player.supportId, player.x), step.foot);
    const nowCatAwake = level.id === "office" && misoSpot !== undefined && catAwake(player, misoSpot);
    if (!prevCatAwake && nowCatAwake) {
      audio.sfx.catWake();
      telemetry.trackMiso(available(treatState) > 0 ? "wake_treats" : "wake_empty");
    }
    prevCatAwake = nowCatAwake;
    if (radioPlaying) audio.updateRadioMix(radioMix(level.id, player.x, RADIO_X));
    if (Math.abs(player.x - startX) > 8 || !player.grounded) prompt?.classList.add("is-hidden");
    if (walked > 24 && plainSiteLink && !plainSiteLink.hidden) plainSiteLink.hidden = true;

    const renderPos =
      work === "play" ? interpolatedPosition(previousPlayer, player, stepRemainder) : { x: player.x, y: player.y };
    cameraX = cameraForPlayer(renderPos.x, facing, layout.W, level.worldW, reducedMotion.matches, cameraX, delta);
    const originX = worldOriginX();
    const offsetX = Math.round(originX);
    // Paused and nothing to show: the camera has settled and the last frame drawn still stands.
    if (work === "idle" && offsetX === drawnOffsetX) {
      requestAnimationFrame(frame);
      return;
    }
    drawnOffsetX = offsetX;
    const { artY } = layout;

    const view = {
      W: layout.W,
      H: layout.H,
      artY,
      offsetX,
      time,
      reducedMotion: reducedMotion.matches,
      player,
      foundTreats: foundSet,
      officeMug: {
        visible: true,
        warm: false,
      },
      radioPlaying,
      darkMode,
      sky: isSkyScene(level.id) ? skyRuntime : null,
      hiddenBoxRevealed,
    };
    art[level.id].draw(ctx, view);

    const { standing, walking, rising, falling } = currentHeroSprites();
    const facingIndex = facing === 1 ? 0 : 1;
    const frames = walking[facingIndex];
    const movingOnGround = player.grounded && Math.abs(player.vx) > 2;
    const sprite = !player.grounded
      ? player.vy < 0
        ? rising[facingIndex]
        : falling[facingIndex]
      : movingOnGround
        ? frames[Math.floor(walked / STRIDE) % frames.length]
        : standing[facingIndex];
    const heroX = Math.round(originX + renderPos.x - HERO_HALF_W);
    const feetY = Math.round(artY + renderPos.y);
    // The sprites carry a one pixel cream halo (one wider each side, one taller), so the hero reads over dithered scenery.
    const spriteH = sprite.height - 1;
    ctx.drawImage(sprite, heroX - 1, feetY - sprite.height);

    const stops = currentStops(changing);
    if (activeNpcBubble) {
      const npcStop = npcStops.find((stop) => stop.id === activeNpcBubble?.id);
      const outOfRange =
        level.id !== "outside" ||
        interaction.open !== null ||
        changing ||
        !npcStop ||
        Math.abs(player.x - npcStop.centerX) >= STOP_RANGE ||
        (npcStop.platformId !== undefined && player.grounded && player.supportId !== npcStop.platformId);
      if (outOfRange) activeNpcBubble = null;
    }
    interaction = enterRange(
      interaction,
      nearestInteractable(stops, player.x, STOP_RANGE, player.grounded ? player.y : null, level.groundY, player.supportId)?.id ??
        null,
    );
    const nearStop = stops.find((item) => item.id === interaction.near);
    const hideNpcPrompt = nearStop?.kind === "npc" && activeNpcBubble?.id === nearStop.id && nearStop.id !== "warrior";
    touch?.setPaused(interaction.open !== null || changing);
    touch?.setAction(promptVisible(interaction) && !changing && !hideNpcPrompt);
    const promptStop = nearStop && promptVisible(interaction) && !changing ? nearStop : undefined;
    // A jump does not clear what was announced: only walking out of range does.
    announcedStop = changing ? undefined : keepAnnounced(announcedStop, promptStop, player.grounded, player.x, STOP_RANGE);
    const heard = announcement(announcedStop, radioPlaying, darkMode);
    if (heard !== announcedStopText) {
      // Do not clear a fresh treat pickup announcement on this frame or when leaving a stop's range.
      if (!announcedPickupThisFrame && gameStatus && (heard !== "" || gameStatus.textContent === announcedStopText)) {
        gameStatus.textContent = heard;
      }
      announcedStopText = heard;
    }
    const catPrompt = nearStop?.kind === "cat" && promptVisible(interaction) && !changing ? catPromptSpot() : undefined;
    const npcSpot =
      nearStop?.kind === "npc" && promptVisible(interaction) && !changing && !hideNpcPrompt
        ? npcPromptSpot(nearStop.id)
        : undefined;
    const npcPrompt =
      npcSpot && nearStop?.kind === "npc"
        ? {
            x: npcSpot.x,
            y: nearStop.y === undefined ? Math.min(npcSpot.y, level.groundY - spriteH - PROMPT_GAP) : npcSpot.y,
          }
        : undefined;
    if (nearStop && promptVisible(interaction) && !changing) {
      const bob = reducedMotion.matches ? 0 : Math.floor(time * 2) % 2;
      if (nearStop.kind === "cat") {
        if (catPrompt) drawPrompt(ctx, offsetX + catPrompt.x, artY + catPrompt.y - bob);
      } else if (nearStop.kind === "npc") {
        if (npcPrompt) drawPrompt(ctx, offsetX + npcPrompt.x, artY + npcPrompt.y - bob);
      } else {
        // On the ground the prompt clears the stop's art; on a platform it sits just above the hero's head. A ground
        // stop used from on top of its art (the stage's podium) gets whichever of the two is higher.
        const overHead = player.y - spriteH - PROMPT_GAP;
        const tip =
          nearStop.y === undefined
            ? Math.min(level.groundY - Math.max(PROMPT_TIP, markerHeight(nearStop) + 6), overHead)
            : nearStop.y - spriteH - PROMPT_GAP;
        drawPrompt(ctx, offsetX + (nearStop.promptX ?? nearStop.centerX), artY + tip - bob);
      }
    }

    const bubbleStops = level.stops.filter((item) => item.kind === "bubble");
    const bubbleStop = interaction.open === null && !changing ? activeStop(bubbleStops, player.x, STOP_RANGE) : undefined;
    if (bubbleStop?.id === rokeMage.id) telemetry.trackQuest("sparrowhawk");
    // Miso speaks on the office floor once you walk right beside her; no ground bubble exists in the office.
    const catAwakeSpot = level.id === "office" ? catSpeaking(player) : undefined;
    const catHead = interaction.open === null && !changing ? catAwakeSpot : undefined;
    // Reset only when leaving the office or standing/landing outside Miso's wake distance (not mid-jump beside her,
    // and not while Ask Miso is open so cancelling with Esc preserves an existing bubble).
    if (level.id !== "office" || (player.grounded && !catAwakeSpot)) {
      misoBubbleMode = "greeting";
      misoAnswerText = "";
      misoAction = null;
      syncMisoBubble();
    }
    // A bubble beside a head keeps clear of the hero and of whoever speaks.
    const heroBox = { left: heroX, top: feetY - spriteH, right: heroX + 2 * HERO_HALF_W, bottom: feetY };
    const npcScreenBox = (id: QuestNpcId): Rect => {
      const box = npcBox(id);
      return { left: offsetX + box.left, top: artY + box.top, right: offsetX + box.right, bottom: artY + box.bottom };
    };
    const catAt = catHead && catBox();
    if (catHead && catAt) {
      syncMisoBubble();
      const left = offsetX + catAt.left;
      const top = artY + catAt.top;
      // Keep the sideways bubble clear of Miso's E prompt as well as Miso herself.
      const catScreen = {
        left,
        top: catPrompt ? Math.min(top, artY + catPrompt.y - 16) : top,
        right: offsetX + catAt.right,
        bottom: artY + catAt.bottom,
      };
      // Her bubble's head point is lifted above the hero; a bubble beside her points at her ears instead.
      const ears = { x: offsetX + catHead.x, y: top };
      updateBubbles(cat.id, { x: offsetX + catHead.x, y: artY + catHead.y }, [heroBox, catScreen], ears);
    } else if (activeNpcBubble && interaction.open === null && !changing) {
      const stopId = npcBubbleStopId(activeNpcBubble.id);
      syncNpcBubble(stopId, activeNpcBubble.lines);
      const head = npcHead(activeNpcBubble.id);
      const groundNpc = npcStops.find((stop) => stop.id === activeNpcBubble?.id)?.y === undefined;
      const aboveY = groundNpc ? Math.min(head.y, level.groundY - spriteH - 3) : head.y;
      updateBubbles(stopId, { x: offsetX + head.x, y: artY + aboveY }, [heroBox, npcScreenBox(activeNpcBubble.id)], {
        x: offsetX + head.x,
        y: artY + head.y,
      });
    } else if (bubbleStop?.id === rokeMage.id) {
      const box = sparrowhawkBox(level.groundY);
      const mageBox = { left: offsetX + box.left, top: artY + box.top, right: offsetX + box.right, bottom: artY + box.bottom };
      const head = sparrowhawkHead(level.groundY);
      const mageHead = { x: offsetX + head.x, y: artY + head.y };
      const aboveY = Math.min(head.y, level.groundY - spriteH - 3);
      updateBubbles(rokeMage.id, { x: offsetX + head.x, y: artY + aboveY }, [heroBox, mageBox], mageHead);
    } else {
      // Street NPCs holler automatically on approach within STOP_RANGE, giving progress-aware hints about what to do
      // or who to talk to next.
      let hollerNpc: QuestNpcId | null = null;
      if (level.id === "outside" && interaction.open === null && !changing) {
        let bestDist = STOP_RANGE;
        for (const stop of npcStops) {
          const dist = Math.abs(player.x - stop.centerX);
          if (dist < bestDist) {
            bestDist = dist;
            hollerNpc = stop.id;
          }
        }
      }
      if (hollerNpc) {
        const stopId = npcBubbleStopId(hollerNpc);
        const lines = npcGreetingLines(hollerNpc, quests, treatState);
        syncNpcBubble(stopId, lines);
        const box = npcScreenBox(hollerNpc);
        const head = npcHead(hollerNpc);
        const headScreen = { x: offsetX + head.x, y: artY + head.y };
        const prompt = nearStop?.id === hollerNpc ? npcPrompt : undefined;
        const groundNpc = npcStops.find((stop) => stop.id === hollerNpc)?.y === undefined;
        const baseY = groundNpc ? Math.min(head.y, level.groundY - spriteH - 3) : head.y;
        const aboveY = prompt ? Math.min(baseY, prompt.y - 16) : baseY;
        const avoidBox = prompt ? { ...box, top: Math.min(box.top, artY + prompt.y - 16) } : box;
        updateBubbles(stopId, { x: offsetX + head.x, y: artY + aboveY }, [heroBox, avoidBox], headScreen);
      } else {
        updateBubbles(bubbleStop?.id ?? null, { x: heroX + HERO_HALF_W, y: feetY - spriteH }, [heroBox]);
      }
    }
    drawIris(ctx, layout.W, layout.H, heroX + HERO_HALF_W, feetY - spriteH / 2, irisOpenness(sceneState));
    if (zoom) drawZoom(zoom, offsetX, artY);
    requestAnimationFrame(frame);
  }

  // Draws the finished frame again, scaled by a whole number around the computer's screen (nearest neighbor).
  function drawZoom(active: Zoom, offsetX: number, artY: number) {
    const { W, H } = layout;
    const max = Math.ceil(Math.max(W, H) / (COMPUTER_SCREEN.size - 4));
    const factors = zoomFactors(max);
    const k = zoomFactor(active, factors);
    if (k === 1) return;
    // Setting a canvas's size reallocates it, so only when the screen changed; the frame is opaque and covers the last.
    if (snapshot.width !== W || snapshot.height !== H) {
      snapshot.width = W;
      snapshot.height = H;
    }
    snapshotCtx.drawImage(canvas, 0, 0);
    const px = offsetX + COMPUTER_SCREEN.x;
    const py = artY + level.groundY - COMPUTER_SCREEN.above;
    const origin = zoomOrigin(px, py, W, H, k, factors[factors.length - 1]);
    ctx.fillStyle = ink();
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(snapshot, origin.x, origin.y, W * k, H * k);
  }

  // The computer: zoom into its screen, then show the HTML desktop (at once with reduced motion).
  function openDesktop() {
    clearKeys();
    touch?.clear();
    audio.sfx.computerZoom("in", reducedMotion.matches);
    if (reducedMotion.matches) showDesktop();
    else zoom = startZoom("in");
  }

  // While the desktop is open it is a modal dialog: everything else on the page is inert (the skip link and the
  // hidden panels included), and Tab stays inside it.
  const inerted: HTMLElement[] = [];

  function inertEverythingElse(keep: HTMLElement) {
    for (let node: HTMLElement = keep; node.parentElement; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          inerted.push(sibling);
        }
      }
    }
  }

  function restoreInert() {
    for (const element of inerted) element.inert = false;
    inerted.length = 0;
  }

  function showDesktop() {
    activeNpcBubble = null;
    desktopOpen = true;
    telemetry.trackDesktopOpen();
    stale = true;
    if (desktop) {
      desktop.setAttribute("role", "dialog");
      desktop.setAttribute("aria-modal", "true");
      desktop.setAttribute("aria-label", "Computer desktop");
      inertEverythingElse(desktop);
    }
    desktop?.classList.add("is-open");
    desktop?.dispatchEvent(new CustomEvent("desktop:show"));
    syncMuteButton();
  }

  // Tab wraps around the desktop's focusable controls (windows that are open take the focus themselves).
  function trapTabInDesktop(event: KeyboardEvent) {
    if (!desktopOpen || !desktop || event.key !== "Tab") return;
    const items = [...desktop.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
      (item) => item.tabIndex >= 0 && !item.closest("[inert], [hidden]"),
    );
    trapTab(event, desktop, items);
  }

  // Shut down: hide the desktop and zoom back out to the office, player still at the computer, focus on the game.
  function closeDesktop() {
    if (!desktopOpen) return;
    desktopOpen = false;
    stale = true;
    restoreInert();
    desktop?.removeAttribute("role");
    desktop?.removeAttribute("aria-modal");
    desktop?.removeAttribute("aria-label");
    desktop?.classList.remove("is-open");
    desktop?.dispatchEvent(new CustomEvent("desktop:hide"));
    closedAt = performance.now();
    gameFocus.focus();
    audio.sfx.computerZoom("out", reducedMotion.matches);
    zoom = reducedMotion.matches ? null : startZoom("out");
  }

  let pendingArrivalX: number | null = null;

  // Starts a door's scene change (at once with reduced motion).
  function goTo(to: SceneId) {
    const before = sceneState.scene;
    const next = beginTransition(sceneState, to, reducedMotion.matches);
    if (next === sceneState) return;
    sceneState = next;
    audio.sfx.door(to, reducedMotion.matches);
    if (sceneState.scene !== before) enterScene(sceneState.scene, before);
  }

  // The player arrives in the new scene: standing at the spot the old scene leads to, with the camera on them.
  function enterScene(to: SceneId, from: SceneId) {
    telemetry.trackScene(to);
    const arriveX = pendingArrivalX ?? arrivalX(from, to);
    pendingArrivalX = null;
    activeNpcBubble = null;
    if (isSkyScene(to)) skyRuntime = createSkyRuntime(to);
    level = LEVELS[to];
    // Each scene picks its own scale (the office is scaled to fit the room), so the layout is rebuilt here.
    resize(true);
    const arriveY = level.startY ?? level.groundY;
    player = { ...createPlayer(arriveX, arriveY), supportId: level.startSupportId ?? "ground" };
    previousPlayer = player;
    facing = to === "roke" ? -1 : 1;
    interaction = idleInteraction;
    prevCatAwake = to === "office" && misoSpot !== undefined && catAwake(player, misoSpot);
    cameraX = cameraForPlayer(player.x, facing, layout.W, level.worldW, true, 0, 0);
    stale = true;
    if (radioPlaying) audio.updateRadioMix(radioMix(to, player.x, RADIO_X));
  }

  function panelFor(id: string | null) {
    return panels.find((panel) => panel.dataset.panel === id);
  }

  const misoPanel = panelFor(cat.id);
  const misoForm = misoPanel?.querySelector<HTMLFormElement>("[data-miso-form]") ?? null;
  const misoInput = misoPanel?.querySelector<HTMLInputElement>("#ask-miso-input") ?? null;
  const misoCount = misoPanel?.querySelector<HTMLElement>("[data-miso-count]") ?? null;
  const misoTreats = misoPanel?.querySelector<HTMLElement>("[data-miso-treats]") ?? null;
  const misoLockedNote = misoPanel?.querySelector<HTMLElement>("[data-miso-locked-note]") ?? null;
  const misoSubmit = misoPanel?.querySelector<HTMLButtonElement>("[data-miso-submit]") ?? null;
  const misoSuggestions = misoPanel ? [...misoPanel.querySelectorAll<HTMLButtonElement>("[data-miso-suggestion]")] : [];
  let misoBusy = false;
  let misoAbort: AbortController | null = null;

  function syncMisoLocked() {
    const locked = available(treatState) === 0;
    misoPanel?.toggleAttribute("data-locked", locked);
    if (misoLockedNote) misoLockedNote.hidden = !locked;
    if (misoInput) {
      misoInput.disabled = locked;
      misoInput.readOnly = misoBusy;
    }
    if (misoSubmit) misoSubmit.disabled = locked || misoBusy;
    for (const chip of misoSuggestions) chip.disabled = locked || misoBusy;
    if (misoTreats) {
      const shown = misoBusy ? Math.max(0, available(treatState) - 1) : available(treatState);
      misoTreats.textContent = misoTreatsLeft(shown);
    }
  }

  function setMisoWaiting(waiting: boolean) {
    misoBusy = waiting;
    misoPanel?.toggleAttribute("data-waiting", waiting);
    syncMisoLocked();
  }

  const recruiterPanel = panelFor("recruiter");
  const quizQuestion = recruiterPanel?.querySelector<HTMLElement>("[data-quiz-question]") ?? null;
  const quizChoices = recruiterPanel ? [...recruiterPanel.querySelectorAll<HTMLButtonElement>("[data-quiz-choice]")] : [];
  const quizFeedback = recruiterPanel?.querySelector<HTMLElement>("[data-quiz-feedback]") ?? null;
  let quizRenderedDay = treatState.day;

  function populateRecruiterQuiz() {
    quizRenderedDay = treatState.day;
    const q = recruiterQuestionForDay(quizRenderedDay);
    if (quizQuestion) quizQuestion.textContent = q.prompt;
    quizChoices.forEach((button, index) => {
      button.textContent = q.choices[index] ?? "";
    });
    if (quizFeedback) {
      quizFeedback.hidden = true;
      quizFeedback.textContent = "";
    }
  }

  for (const button of quizChoices) {
    button.addEventListener("click", () => {
      if (interaction.open !== "recruiter") return;
      ensureCurrentDay();
      if (treatState.day !== quizRenderedDay) {
        populateRecruiterQuiz();
        return;
      }
      const idx = Number(button.dataset.quizChoice);
      const result = answerRecruiterQuiz(quests, treatState, treatState.day, idx);
      quests = result.quests;
      treatState = result.treats;
      foundSet = new Set(treatState.found);
      saveQuestState();
      saveTreatState();
      updateTreatCounter();
      if (!result.correct) {
        telemetry.trackQuest("recruiter_wrong");
        if (quizFeedback) {
          quizFeedback.textContent = result.lines[0] ?? "";
          quizFeedback.hidden = false;
        }
        audio.sfx.bubble("wanderer");
        return;
      }
      closePanelUi(false);
      telemetry.trackQuest("recruiter_right");
      if (result.rewardTreat) telemetry.trackTreatFound(questNpcs.recruiter.treatId);
      activeNpcBubble = { id: "recruiter", lines: result.lines };
      stale = true;
      if (result.rewardTreat) audio.sfx.copyFeedback(true);
      else audio.sfx.bubble("wanderer");
      const recruiterStop = npcStops.find((stop) => stop.id === "recruiter");
      announcedStop = recruiterStop;
      announcedStopText = announcement(recruiterStop, radioPlaying);
      if (gameStatus) {
        gameStatus.textContent = result.rewardTreat
          ? questAnnouncements.treatReward(questNpcs.recruiter.heading, available(treatState))
          : result.lines.join(" ");
      }
    });
  }

  function updateMisoCount() {
    if (!misoCount || !misoInput) return;
    misoCount.textContent = misoCharCount(misoInput.value.length, miso.maxLength);
  }

  function finishMisoBubble(mode: "no-treat" | "answer", text: string, action: MisoAction | null = null) {
    misoBubbleMode = mode;
    misoAnswerText = mode === "answer" ? text : "";
    misoAction = mode === "answer" ? action : null;
    syncMisoBubble();
    closePanelUi(false);
    audio.sfx.bubble("intro");
    // Preserve Miso's answer in #game-status across the next frame by syncing the current stop announcement first.
    announcedStop = catInteractable(cat, misoSpot, level.id === "office" && catAwake(player, misoSpot));
    announcedStopText = announcement(announcedStop, radioPlaying);
    if (gameStatus) gameStatus.textContent = text;
  }

  misoActionButton?.addEventListener("click", () => {
    if (sceneState.transition !== null || zoom !== null || desktopOpen || interaction.open !== null) return;
    const valid = validateAction(misoAction, MISO_ALLOWLIST);
    if (!valid) return;

    if (valid.type === "open_page") {
      telemetry.trackMiso("action_click");
      window.location.assign(valid.target);
      return;
    }

    const target = resolveStopTarget(valid.target);
    if (!target) return;
    telemetry.trackMiso("action_click");

    clearKeys();
    touch?.clear();
    misoBubbleMode = "greeting";
    misoAnswerText = "";
    misoAction = null;
    syncMisoBubble();
    for (const bubble of bubbles) bubble.classList.remove("is-open");
    openStop = null;
    gameFocus.focus({ preventScroll: true });

    if (target.scene !== level.id) {
      pendingArrivalX = target.x;
      goTo(target.scene);
      return;
    }

    player = createPlayer(target.x, level.groundY);
    previousPlayer = player;
    facing = 1;
    interaction = idleInteraction;
    cameraX = cameraForPlayer(player.x, facing, layout.W, level.worldW, true, 0, 0);
    announcedStop = undefined;
    announcedStopText = "";
    stale = true;
  });

  misoInput?.addEventListener("input", updateMisoCount);
  for (const chip of misoSuggestions) {
    chip.addEventListener("click", () => {
      if (misoBusy || !misoInput || misoInput.disabled) return;
      const suggestion = chip.dataset.misoSuggestion ?? "";
      if (!suggestion) return;
      misoInput.value = suggestion.slice(0, miso.maxLength);
      updateMisoCount();
      misoInput.focus();
      misoInput.setSelectionRange(misoInput.value.length, misoInput.value.length);
    });
  }
  misoInput?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing && !misoBusy) {
      event.preventDefault();
      misoForm?.requestSubmit();
    }
  });
  misoForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (misoBusy || !misoInput) return;
    ensureCurrentDay();
    if (available(treatState) === 0) {
      finishMisoBubble("no-treat", miso.noTreat);
      return;
    }
    const question = normalizeQuestion(misoInput.value);
    if (!question) {
      misoInput.focus();
      return;
    }
    const controller = new AbortController();
    telemetry.trackMiso("ask_sent");
    misoAbort = controller;
    misoAction = null;
    syncMisoBubble();
    setMisoWaiting(true);
    try {
      const result = await askMiso(question, { mock: mockMode, mockAction, signal: controller.signal });
      if (misoAbort !== controller || controller.signal.aborted) return;
      misoAbort = null;
      misoBusy = false;
      if (result.ok) {
        const next = spend(treatState);
        if (next.spent) {
          treatState = next.state;
          saveTreatState();
        }
        updateTreatCounter();
        const validAction = validateAction(result.action, MISO_ALLOWLIST) ?? null;
        finishMisoBubble("answer", result.answer, validAction);
      } else {
        updateTreatCounter();
        finishMisoBubble("answer", result.message, null);
      }
    } catch (error) {
      if (misoAbort !== controller || controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
        return;
      }
      misoAbort = null;
      misoBusy = false;
      finishMisoBubble("answer", miso.canned.napping, null);
    }
  });

  function open() {
    // The keypress that just closed a panel (Esc, or Enter on the close button) must not reopen it.
    if (performance.now() - closedAt < REOPEN_GUARD_MS) return;
    if (!canOpen({ transition: sceneState.transition !== null, zooming: zoom !== null, desktopOpen })) return;
    ensureCurrentDay();
    const next = openPanel(interaction);
    if (next.open === null) return;
    if (next.open === "radio") {
      radioPlaying = audio.toggleRadio(radioMix(level.id, player.x, RADIO_X));
      telemetry.trackRadio(radioPlaying);
      stale = true;
      const heard = announcement(announcedStop, radioPlaying, darkMode);
      if (heard !== announcedStopText) {
        announcedStopText = heard;
        if (gameStatus) gameStatus.textContent = heard;
      }
      return;
    }
    if (next.open === "lookfar") telemetry.trackQuest("lookfar");
    if (next.open === "light-switch") {
      const toggled = toggleTheme(themePref);
      themePref = toggled.preference;
      saveThemePreference(storage, themePref);
      applyTheme();
      audio.sfx.lightSwitch(darkMode);
      const heard = announcement(announcedStop, radioPlaying, darkMode);
      if (heard !== announcedStopText) {
        announcedStopText = heard;
        if (gameStatus) gameStatus.textContent = heard;
      }
      return;
    }
    if (next.open === "computer") {
      activeNpcBubble = null;
      openDesktop();
      return;
    }
    const door = level.doors[next.open];
    if (door) {
      activeNpcBubble = null;
      goTo(door);
      return;
    }
    const nearStop = currentStops(false).find((item) => item.id === next.open);
    if (nearStop?.kind === "npc") {
      if (nearStop.id === "fisherman") telemetry.trackQuest("fisherman");
      if (nearStop.id === "recruiter") telemetry.trackQuest("recruiter_start");
      if (nearStop.id === "pig") telemetry.trackQuest("pig");
      if (nearStop.id === "stagehand") telemetry.trackQuest("stagehand");
      if (nearStop.id === "warrior") telemetry.trackQuest("warrior_shortcut");
      if (nearStop.id === "recruiter" && !hasFound(treatState, questNpcs.recruiter.treatId)) {
        const quizPanel = panelFor("recruiter");
        if (quizPanel) {
          telemetry.trackStopOpen("recruiter");
          activeNpcBubble = null;
          interaction = next;
          populateRecruiterQuiz();
          stale = true;
          clearKeys();
          touch?.clear();
          quizPanel.classList.add("is-open");
          audio.sfx.panelOpen("recruiter");
          quizPanel.querySelector<HTMLElement>("[data-panel-title]")?.focus();
          return;
        }
      }
      if (activeNpcBubble?.id === nearStop.id && nearStop.id !== "warrior") return;
      const result = talkToNpc(nearStop.id, quests, treatState);
      quests = result.quests;
      treatState = result.treats;
      foundSet = new Set(treatState.found);
      saveQuestState();
      saveTreatState();
      updateTreatCounter();
      if (result.shortcutTo) {
        telemetry.trackQuest("warrior_shortcut");
        activeNpcBubble = null;
        if (gameStatus) gameStatus.textContent = questAnnouncements.warriorShortcut;
        goTo(result.shortcutTo);
        return;
      }
      activeNpcBubble = { id: nearStop.id, lines: result.lines };
      stale = true;
      if (result.rewardTreat) {
        audio.sfx.copyFeedback(true);
        if (nearStop.id === "pig" || nearStop.id === "stagehand") {
          telemetry.trackTreatFound(questNpcs[nearStop.id].treatId);
        }
      } else {
        audio.sfx.bubble("wanderer");
      }
      // Preserve NPC dialogue or treat reward in #game-status across the next frame by syncing the current stop announcement first.
      announcedStop = nearStop;
      announcedStopText = announcement(nearStop, radioPlaying);
      if (gameStatus) {
        if (result.rewardTreat) {
          gameStatus.textContent = questAnnouncements.treatReward(questNpcs[nearStop.id].heading, available(treatState));
        } else if (result.lines[0]) {
          gameStatus.textContent = result.lines.join(" ");
        }
      }
      return;
    }
    if (next.open === cat.id) {
      const met = recordMetMiso(quests);
      if (met.changed) {
        quests = met.state;
        saveQuestState();
      }
    }
    const panel = panelFor(next.open);
    if (!panel) return;
    activeNpcBubble = null;
    interaction = next;
    telemetry.trackStopOpen(next.open);
    if (next.open !== cat.id) {
      const recorded = recordStopOpened(quests, next.open);
      if (recorded.changed) {
        quests = recorded.state;
        saveQuestState();
      }
    }
    stale = true;
    clearKeys();
    touch?.clear();
    const openedStop = level.stops.find((stop) => stop.id === next.open);
    panel.classList.add("is-open");
    audio.sfx.panelOpen(openedStop?.content.type === "talk" ? "talk" : next.open);
    if (next.open === cat.id) {
      telemetry.trackMiso("open_dialog");
      setMisoWaiting(false);
      if (misoInput && available(treatState) > 0) {
        misoInput.value = "";
        updateMisoCount();
        misoInput.focus();
      } else {
        if (misoInput) {
          misoInput.value = "";
          updateMisoCount();
        }
        panel.querySelector<HTMLElement>("[data-panel-title]")?.focus();
      }
    } else {
      panel.querySelector<HTMLElement>("[data-panel-title]")?.focus();
    }
  }

  function closePanelUi(playSfx: boolean) {
    const closingId = interaction.open;
    const panel = panelFor(closingId);
    if (closingId === cat.id) {
      misoAbort?.abort();
      misoAbort = null;
      setMisoWaiting(false);
    }
    interaction = closePanel(interaction);
    closedAt = performance.now();
    panel?.classList.remove("is-open");
    if (playSfx && closingId !== null) audio.sfx.panelClose();
    gameFocus.focus();
  }

  function close() {
    closePanelUi(true);
  }

  // Keys while a panel is open: Esc closes, Tab stays inside, everything else (including game keys and E)
  // is left to the page, so arrows and space scroll the panel and nothing moves the character.
  function pressInPanel(event: KeyboardEvent) {
    const panel = panelFor(interaction.open);
    if (!panel) return;
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key === "Tab") {
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
        (item) => item.tabIndex >= 0 && !item.closest("[inert], [hidden]"),
      );
      trapTab(event, panel, items);
    }
  }

  function keyAction(event: KeyboardEvent, type: "down" | "up"): KeyAction {
    return routeKey(
      {
        type,
        key: event.key,
        repeat: event.repeat,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        defaultPrevented: event.defaultPrevented,
        interactiveTarget: interactiveTarget(event.target),
        textInput: isTextInput(event.target),
        held: keys.has(event.key.toLowerCase()),
      },
      {
        desktopOpen,
        zooming: zoom !== null,
        panelOpen: interaction.open !== null,
        scene: level.id,
        transition: sceneState.transition !== null,
      },
    );
  }

  function press(event: KeyboardEvent) {
    trapTabInDesktop(event);
    const action = keyAction(event, "down");
    switch (action.kind) {
      case "panel":
        pressInPanel(event);
        break;
      case "leave-office":
        event.preventDefault();
        goTo("outside");
        break;
      case "interact":
        event.preventDefault();
        open();
        break;
      case "mute":
        event.preventDefault();
        toggleMute(false);
        break;
      case "release-all":
        clearKeys();
        break;
      case "move":
        event.preventDefault();
        if (action.jump) jumpPressed = true;
        if (action.drop) dropPressed = true;
        updateMovementKeys(keys, event.key, true);
        break;
    }
  }

  function release(event: KeyboardEvent) {
    const action = keyAction(event, "up");
    if (action.kind === "release-all") clearKeys();
    if (action.kind !== "move") return;
    event.preventDefault();
    updateMovementKeys(keys, event.key, false);
  }

  function clearKeys() {
    player = clearControlIntent(keys, player);
    jumpPressed = false;
    dropPressed = false;
  }

  for (const panel of panels) {
    // Without the game the panels are plain sections of the page, so they only become dialogs here.
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.querySelector("[data-panel-close]")?.addEventListener("click", close);
  }

  desktop?.addEventListener("desktop:exit", closeDesktop);
  desktop?.addEventListener("desktop:telemetry", (event) => {
    const detail = (event as CustomEvent<{ kind?: string; target?: string }>).detail;
    if (!detail?.target) return;
    if (detail.kind === "window") telemetry.trackDesktopWindow(detail.target);
    else if (detail.kind === "blog_post") telemetry.trackDesktopBlogPost(detail.target);
    else if (detail.kind === "link") telemetry.trackDesktopLink(detail.target);
  });
  desktop?.addEventListener("desktop:mute-toggle", () => toggleMute(false));
  desktop?.addEventListener("desktop:sfx", (event) => {
    const detail = (event as CustomEvent<{ kind: string; open?: boolean; ok?: boolean }>).detail;
    if (!detail) return;
    if (detail.kind === "tick") audio.sfx.desktopTick();
    else if (detail.kind === "window") audio.sfx.desktopWindow(Boolean(detail.open));
    else if (detail.kind === "copy") audio.sfx.copyFeedback(Boolean(detail.ok));
  });
  muteButton?.addEventListener("click", (event) => toggleMute(event.detail > 0));
  syncMuteButton();
  const unlockEvents = ["keydown", "pointerdown", "touchend", "click"] as const;
  const unlockAudio = () => {
    audio.unlock();
    if (!audio.isRunning()) return;
    for (const type of unlockEvents) window.removeEventListener(type, unlockAudio, true);
  };
  for (const type of unlockEvents) window.addEventListener(type, unlockAudio, { capture: true });
  resize();
  // Later resizes wait for things to settle: a phone's URL bar fires one on every scroll, and each rebuilds the layers.
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  function resizeSoon() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, RESIZE_DEBOUNCE_MS);
  }
  // A window that grew would show a bare strip beside the old canvas until then. So the canvas takes the new size at
  // once and the scenes draw with the layers they have (behind a panel too); the resize above still rebuilds them, also
  // when the window is back at the baked size by then, because the canvas is not.
  function coverGrowth() {
    const now = viewport();
    if (resizeWork(sizes, now, "event").canvas) sizeCanvas(now);
  }
  window.addEventListener("resize", () => {
    coverGrowth();
    resizeSoon();
  });
  // The touch buttons come and go with a coarse pointer (a tablet's keyboard or mouse attached), and with them their band.
  coarsePointer.addEventListener("change", () => resize(true));
  // The pixel ratio can change with no resize event (another monitor, page zoom). The query is for one ratio, so it is
  // made again after each change.
  function watchPixelRatio() {
    const query = window.matchMedia(resolutionQuery(window.devicePixelRatio || 1));
    query.addEventListener(
      "change",
      () => {
        resizeSoon();
        watchPixelRatio();
      },
      { once: true },
    );
  }
  watchPixelRatio();
  window.addEventListener("keydown", press);
  window.addEventListener("keyup", release);
  window.addEventListener("blur", clearKeys);
  document.addEventListener("focusin", (event) => {
    if (!(event.target instanceof HTMLElement) || touchRoot?.contains(event.target)) return;
    if (interactiveTarget(event.target)) clearKeys();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearKeys();
    audio.setHidden(document.hidden);
  });
  prompt?.classList.remove("is-hidden");
  requestAnimationFrame(frame);
}
