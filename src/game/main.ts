// Starts the game: canvas, input, the loop, the speech bubbles over the character, and the stop panels (E to open).

import { drawLeftWall, drawShore } from "./art/boundaries.ts";
import { jumpFall, jumpRise, palette, side, walk } from "./art/character.ts";
import { drawMarker, markerHeight } from "./art/markers.ts";
import { drawPrompt } from "./art/prompt.ts";
import { CLOUD_BAND, CLOUDS, createGround, createScenery, GROUND_LIP, LAYER_MARGIN, skyWash } from "./art/scenery.ts";
import { drawSignpost } from "./art/signpost.ts";
import { closePanel, enterRange, idleInteraction, nearestInteractable, openPanel, promptVisible } from "./engine/interaction.ts";
import {
  activeStop,
  cameraForPlayer,
  isDropKey,
  isGameKey,
  isJumpKey,
  jumpHeld,
  movementDirection,
  pauseMovementForFocus,
  updateMovementKeys,
} from "./engine/movement.ts";
import { clearControlIntent, createPlayer, stepPlayer } from "./engine/physics.ts";
import {
  GROUND_Y,
  PLATFORMS,
  PLAY_MAX,
  PLAY_MIN,
  SIGN_LEFT,
  SIGN_RIGHT,
  SIGNPOST_X,
  STOP_RANGE,
  STOPS,
  startXFromSearch,
  WORLD_H,
  WORLD_W,
} from "./levels/outside.ts";
import { context2d } from "./render/canvas.ts";
import { CREAM } from "./render/palette.ts";
import { spriteToCanvas } from "./render/sprite.ts";
import { setupTouchControls } from "./touch-controls.ts";

const HERO_HALF_W = 9;
const STRIDE = 5;
const BUBBLE_GUTTER = 16;
// Art pixels the screen should show at least, so the scene reads on phones and desktops alike.
const MIN_VIEW_W = 160;
const MIN_VIEW_H = 200;
// Highest the ground line may sit on screen, as a fraction of screen height.
const GROUND_SCREEN_RATIO = 0.76;
// Rows between the ground and the tip of the "E" prompt's pointer.
const PROMPT_TIP = 58;
const REOPEN_GUARD_MS = 250;
const FOCUSABLE = "a[href], button:not([disabled])";

function mirrored(src: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = src.width;
  canvas.height = src.height;
  const ctx = context2d(canvas);
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return canvas;
}

function bothWays(rows: string[]) {
  const right = spriteToCanvas(rows, palette);
  return [right, mirrored(right)];
}

function interactiveTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest("a, button, input, textarea, select, [contenteditable='true']"));
}

export function startGame(canvas: HTMLCanvasElement, bubbles: HTMLElement[], panels: HTMLElement[]) {
  const ctx = context2d(canvas);
  const prompt = document.getElementById("controls");
  const touchRoot = document.getElementById("touch");
  // Where focus goes when a panel closes: the canvas is not focusable, so a hidden focusable region stands in for the game.
  const gameFocus = document.getElementById("game-focus") ?? document.body;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const standing = bothWays(side);
  const walkingRight = walk.map((rows) => spriteToCanvas(rows, palette));
  const walking = [walkingRight, walkingRight.map(mirrored)];
  const rising = bothWays(jumpRise);
  const falling = bothWays(jumpFall);
  const scenery = createScenery();
  // Sized to the screen, so rebuilt on resize.
  let sky = skyWash(1);
  let ground = createGround(1);
  const keys = new Set<string>();

  let layout = { scale: 1, W: 0, H: 0, artY: 0 };
  let player = createPlayer(startXFromSearch(window.location.search), GROUND_Y);
  const startX = player.x;
  let cameraX = 0;
  let facing: -1 | 1 = 1;
  let walked = 0;
  let previousTime = 0;
  let openStop: string | null = null;
  let interaction = idleInteraction;
  let closedAt = Number.NEGATIVE_INFINITY;
  let jumpPressed = false;
  let dropPressed = false;
  const touch = touchRoot ? setupTouchControls(touchRoot, open) : undefined;

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const deviceW = window.innerWidth * dpr;
    const deviceH = window.innerHeight * dpr;
    const scale = Math.max(1, Math.floor(Math.min(deviceW / MIN_VIEW_W, deviceH / MIN_VIEW_H)));
    const W = Math.ceil(deviceW / scale);
    const H = Math.ceil(deviceH / scale);
    // On tall screens (phones) lift the ground off the bottom so the scene isn't squashed under a huge sky.
    const artY = H > WORLD_H ? Math.min(H - WORLD_H, Math.round(H * GROUND_SCREEN_RATIO) - GROUND_Y) : H - WORLD_H;
    layout = { scale, W, H, artY };

    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${(W * scale) / dpr}px`;
    canvas.style.height = `${(H * scale) / dpr}px`;
    ctx.imageSmoothingEnabled = false;
    sky = skyWash(W);
    const groundBand = H - (artY + GROUND_Y);
    ground = createGround(Math.max(8, groundBand));
    // The touch buttons live in this band below the ground line (CSS pixels).
    document.documentElement.style.setProperty("--ground-band", `${Math.round((groundBand * scale) / dpr)}px`);
    cameraX = cameraForPlayer(player.x, facing, W, WORLD_W, true, cameraX);
  }

  // Screen x of world x = 0.
  function worldOffsetX() {
    return layout.W >= WORLD_W ? Math.round((layout.W - WORLD_W) / 2) : -Math.round(cameraX);
  }

  function updateBubbles(stopId: string | null, headX: number, headY: number) {
    if (stopId !== openStop) {
      for (const bubble of bubbles) bubble.classList.toggle("is-open", bubble.dataset.stop === stopId);
      openStop = stopId;
    }
    const bubble = bubbles.find((item) => item.dataset.stop === stopId);
    if (!bubble) return;

    const dpr = window.devicePixelRatio || 1;
    const x = (headX * layout.scale) / dpr;
    const y = (headY * layout.scale) / dpr;
    const width = bubble.offsetWidth;
    const left = Math.min(window.innerWidth - width - BUBBLE_GUTTER, Math.max(BUBBLE_GUTTER, x - width / 2));
    bubble.style.left = `${Math.round(left)}px`;
    bubble.style.top = `${Math.round(Math.max(BUBBLE_GUTTER, y - bubble.offsetHeight - 24))}px`;
    bubble.style.setProperty("--tail", `${Math.round(Math.min(width - 20, Math.max(20, x - left)))}px`);
  }

  function drawBackground(offsetX: number, time: number) {
    const { W, H, artY } = layout;
    ctx.fillStyle = CREAM;
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(sky, 0, 0);

    // Screen-left edge in world x; parallax layers move by a fraction of it.
    const viewX = -offsetX;
    ctx.drawImage(scenery.sun, Math.round(W * 0.72 - viewX * 0.05), artY + 30);
    const band = CLOUD_BAND;
    for (const [x, y, speed] of CLOUDS) {
      const drift = reducedMotion.matches ? 0 : time * speed;
      const cx = ((((x + drift - viewX * 0.1) % band) + band) % band) - LAYER_MARGIN;
      ctx.drawImage(scenery.cloud, Math.round(cx), artY + y);
    }
    for (const layer of scenery.layers) {
      ctx.drawImage(layer.canvas, Math.round(-LAYER_MARGIN - viewX * layer.speed), artY);
    }
  }

  function frame(now: number) {
    const time = now / 1000;
    const delta = previousTime ? time - previousTime : 0;
    previousTime = time;
    const keyboardDirection =
      interaction.open !== null || interactiveTarget(document.activeElement) ? 0 : movementDirection(keys);
    const direction = keyboardDirection || (touch?.direction() ?? 0);
    if (touch?.consumeJump()) jumpPressed = true;
    const previousX = player.x;
    player = stepPlayer(
      player,
      { horizontal: direction, jumpPressed, jumpHeld: jumpHeld(keys) || (touch?.jumpHeld() ?? false), dropPressed },
      delta,
      PLATFORMS,
      {
        minX: PLAY_MIN,
        maxX: PLAY_MAX,
      },
    );
    jumpPressed = false;
    dropPressed = false;

    if (direction !== 0) facing = direction;
    walked += Math.abs(player.x - previousX);
    if (Math.abs(player.x - startX) > 8 || !player.grounded) prompt?.classList.add("is-hidden");

    cameraX = cameraForPlayer(player.x, facing, layout.W, WORLD_W, reducedMotion.matches, cameraX);
    const offsetX = worldOffsetX();
    const { artY } = layout;

    drawBackground(offsetX, time);
    drawSignpost(ctx, offsetX + SIGNPOST_X, artY + GROUND_Y, SIGN_RIGHT, SIGN_LEFT);
    ctx.drawImage(ground, offsetX - LAYER_MARGIN, artY + GROUND_Y - GROUND_LIP);
    drawLeftWall(ctx, offsetX, artY + GROUND_Y);
    drawShore(ctx, offsetX, artY + GROUND_Y);
    for (const stop of STOPS) drawMarker(ctx, stop, offsetX + stop.centerX, artY + GROUND_Y);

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
    const heroX = Math.round(offsetX + player.x - HERO_HALF_W);
    const feetY = Math.round(artY + player.y);
    ctx.drawImage(sprite, heroX, feetY - sprite.height);

    interaction = enterRange(interaction, nearestInteractable(STOPS, player.x, STOP_RANGE)?.id ?? null);
    touch?.setPaused(interaction.open !== null);
    touch?.setAction(promptVisible(interaction));
    const nearStop = STOPS.find((item) => item.id === interaction.near);
    if (nearStop && promptVisible(interaction)) {
      const bob = reducedMotion.matches ? 0 : Math.floor(time * 2) % 2;
      drawPrompt(ctx, offsetX + nearStop.centerX, artY + GROUND_Y - Math.max(PROMPT_TIP, markerHeight(nearStop) + 6) - bob);
    }

    const bubbleStops = STOPS.filter((item) => item.kind === "bubble");
    const bubbleStop = interaction.open === null ? activeStop(bubbleStops, player.x, STOP_RANGE) : undefined;
    updateBubbles(bubbleStop?.id ?? null, heroX + HERO_HALF_W, feetY - sprite.height);
    requestAnimationFrame(frame);
  }

  function panelFor(id: string | null) {
    return panels.find((panel) => panel.dataset.panel === id);
  }

  function open() {
    // The keypress that just closed a panel (Esc, or Enter on the close button) must not reopen it.
    if (performance.now() - closedAt < REOPEN_GUARD_MS) return;
    const next = openPanel(interaction);
    const panel = panelFor(next.open);
    if (!panel) return;
    interaction = next;
    clearKeys();
    touch?.clear();
    panel.classList.add("is-open");
    panel.querySelector<HTMLElement>("h2")?.focus();
  }

  function close() {
    const panel = panelFor(interaction.open);
    interaction = closePanel(interaction);
    closedAt = performance.now();
    panel?.classList.remove("is-open");
    gameFocus.focus();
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
    if (event.key !== "Tab") return;
    const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const active = document.activeElement;
    const index = active instanceof HTMLElement ? items.indexOf(active) : -1;
    const last = items.length - 1;
    if (event.shiftKey && index <= 0) {
      event.preventDefault();
      items[last]?.focus();
    } else if (!event.shiftKey && (index === last || !panel.contains(active))) {
      event.preventDefault();
      items[0]?.focus();
    }
  }

  function press(event: KeyboardEvent) {
    if (interaction.open !== null) {
      pressInPanel(event);
      return;
    }
    const interact = event.key === "Enter" || event.key.toLowerCase() === "e";
    if (interact && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && !interactiveTarget(event.target)) {
      open();
      return;
    }
    if (!isGameKey(event.key) || interactiveTarget(event.target)) return;
    event.preventDefault();
    const wasHeld = keys.has(event.key.toLowerCase());
    if (!event.repeat && !wasHeld && isJumpKey(event.key)) jumpPressed = true;
    if (!event.repeat && !wasHeld && isDropKey(event.key)) dropPressed = true;
    updateMovementKeys(keys, event.key, true);
  }

  function release(event: KeyboardEvent) {
    if (interaction.open !== null || !isGameKey(event.key)) return;
    event.preventDefault();
    updateMovementKeys(keys, event.key, false);
  }

  function clearKeys() {
    player = clearControlIntent(keys, player);
    jumpPressed = false;
    dropPressed = false;
  }

  for (const panel of panels) {
    panel.querySelector("[data-panel-close]")?.addEventListener("click", close);
  }

  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", press);
  window.addEventListener("keyup", release);
  window.addEventListener("blur", clearKeys);
  document.addEventListener("focusin", (event) => {
    if (!(event.target instanceof HTMLElement) || touchRoot?.contains(event.target)) return;
    if (pauseMovementForFocus(keys, event.target.tagName, event.target.isContentEditable)) clearKeys();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearKeys();
  });
  prompt?.classList.remove("is-hidden");
  requestAnimationFrame(frame);
}
