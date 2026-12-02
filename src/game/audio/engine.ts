// Browser audio lifecycle manager: lazy AudioContext creation & gesture unlock, localStorage mute persistence,
// tab-visibility suspend/resume, SFX gating, and spatial street radio control.

import { createRadioSynth, type RadioSynth } from "./radio.ts";
import { createSfx, type SfxPlayer } from "./sfx.ts";
import type { RadioMix } from "./spatial.ts";

const MUTE_KEY = "erta-muted";

export type AudioEngine = {
  unlock: () => void;
  isUnlocked: () => boolean;
  isRunning: () => boolean;
  isMuted: () => boolean;
  setMuted: (muted: boolean) => void;
  toggleMute: () => boolean;
  isRadioOn: () => boolean;
  toggleRadio: (mix: RadioMix) => boolean;
  updateRadioMix: (mix: RadioMix) => void;
  setHidden: (hidden: boolean) => void;
  sfx: SfxPlayer;
};

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean) {
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Ignore storage errors (private mode, blocked storage).
  }
}

function resolveAudioContext(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return window.AudioContext ?? (window as AudioWindow).webkitAudioContext ?? null;
}

/** Creates the procedural Web Audio engine used by main.ts. Safe no-op when AudioContext is unavailable. */
export function createAudioEngine(): AudioEngine {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let sfxPlayer: SfxPlayer | null = null;
  let radio: RadioSynth | null = null;
  let unlocked = false;
  let muted = readMuted();
  let hidden = false;
  let radioOn = false;
  let lastMix: RadioMix | null = null;

  function createContext(): AudioContext | null {
    const Ctor = resolveAudioContext();
    if (!Ctor) return null;
    try {
      return new Ctor();
    } catch {
      return null;
    }
  }

  function ensureContext(): boolean {
    if (ctx) return true;
    const created = createContext();
    if (!created) return false;
    ctx = created;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    sfxPlayer = createSfx(ctx, master);
    radio = createRadioSynth(ctx, master);
    return true;
  }

  function unlock() {
    if (!ensureContext() || !ctx) return;
    if (ctx.state !== "running" && ctx.state !== "closed" && !hidden) {
      ctx.resume().catch(() => {});
    }
    unlocked = true;
  }

  function syncMuteOutput() {
    if (ctx && master) {
      const now = ctx.currentTime;
      master.gain.setTargetAtTime(muted ? 0 : 1, now, 0.02);
    }
    radio?.setPaused(muted || hidden);
  }

  function setMuted(next: boolean) {
    if (muted === next) return;
    muted = next;
    writeMuted(muted);
    syncMuteOutput();
  }

  function toggleMute(): boolean {
    unlock();
    setMuted(!muted);
    return muted;
  }

  function mixChanged(a: RadioMix | null, b: RadioMix): boolean {
    if (!a) return true;
    return Math.abs(a.gain - b.gain) > 0.002 || Math.abs(a.filterHz - b.filterHz) > 8 || Math.abs(a.pan - b.pan) > 0.01;
  }

  function updateRadioMix(mix: RadioMix) {
    if (!radio || !radioOn || !mixChanged(lastMix, mix)) return;
    lastMix = mix;
    radio.setMix(mix, false);
  }

  function toggleRadio(mix: RadioMix): boolean {
    unlock();
    radioOn = !radioOn;
    if (sfxPlayer && !muted) sfxPlayer.radioToggle(radioOn);
    if (radio) {
      if (radioOn) {
        lastMix = mix;
        radio.setMix(mix, true);
        radio.setPaused(muted || hidden);
        radio.start();
      } else {
        radio.stop();
        lastMix = null;
      }
    }
    return radioOn;
  }

  function setHidden(nextHidden: boolean) {
    hidden = nextHidden;
    if (hidden) {
      radio?.setPaused(true);
      if (ctx && unlocked && ctx.state === "running") {
        ctx.suspend().catch(() => {});
      }
      return;
    }
    if (ctx && unlocked && ctx.state !== "running" && ctx.state !== "closed") {
      ctx.resume().catch(() => {});
    }
    radio?.setPaused(muted);
  }

  function runSfx<K extends keyof SfxPlayer>(key: K, ...args: Parameters<SfxPlayer[K]>) {
    if (!unlocked || muted || hidden || !sfxPlayer) return;
    const fn = sfxPlayer[key] as (...a: Parameters<SfxPlayer[K]>) => void;
    fn(...args);
  }

  const sfx: SfxPlayer = {
    jump: () => runSfx("jump"),
    drop: () => runSfx("drop"),
    land: (surface, intensity) => runSfx("land", surface, intensity),
    step: (surface, foot) => runSfx("step", surface, foot),
    panelOpen: (stopId) => runSfx("panelOpen", stopId),
    panelClose: () => runSfx("panelClose"),
    bubble: (id) => runSfx("bubble", id),
    catWake: () => runSfx("catWake"),
    door: (to, reducedMotion) => runSfx("door", to, reducedMotion),
    computerZoom: (dir, reducedMotion) => runSfx("computerZoom", dir, reducedMotion),
    desktopTick: () => runSfx("desktopTick"),
    desktopWindow: (open) => runSfx("desktopWindow", open),
    copyFeedback: (ok) => runSfx("copyFeedback", ok),
    radioToggle: (on) => runSfx("radioToggle", on),
    lightSwitch: (dark) => runSfx("lightSwitch", dark),
  };

  return {
    unlock,
    isUnlocked: () => unlocked,
    isRunning: () => ctx?.state === "running",
    isMuted: () => muted,
    setMuted,
    toggleMute,
    isRadioOn: () => radioOn,
    toggleRadio,
    updateRadioMix,
    setHidden,
    sfx,
  };
}
