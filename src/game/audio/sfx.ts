// Procedural Web Audio sound effects: warm early-80s Mac + handheld tones, filtered noise textures,
// and click-free envelopes. Zero external audio assets.

import type { SceneId } from "../levels/scenes.ts";
import type { Surface } from "./surface.ts";

export type SfxPlayer = {
  jump: () => void;
  drop: () => void;
  land: (surface: Surface, intensity: number) => void;
  step: (surface: Surface, foot: 0 | 1) => void;
  panelOpen: (stopId?: string | null) => void;
  panelClose: () => void;
  bubble: (id: "intro" | "wanderer") => void;
  catWake: () => void;
  door: (to: SceneId, reducedMotion: boolean) => void;
  computerZoom: (dir: "in" | "out", reducedMotion: boolean) => void;
  desktopTick: () => void;
  desktopWindow: (open: boolean) => void;
  copyFeedback: (ok: boolean) => void;
  radioToggle: (on: boolean) => void;
  lightSwitch: (dark: boolean) => void;
};

type LandPreset = { freq: number; end: number; filterHz: number; dur: number; gain: number; rustle?: boolean };

const LAND_PRESETS: Readonly<Record<Surface, LandPreset>> = {
  street: { freq: 115, end: 52, filterHz: 420, dur: 0.085, gain: 0.1 },
  forest: { freq: 92, end: 46, filterHz: 680, dur: 0.095, gain: 0.08, rustle: true },
  wood: { freq: 165, end: 78, filterHz: 850, dur: 0.09, gain: 0.1 },
  roof: { freq: 140, end: 68, filterHz: 950, dur: 0.085, gain: 0.095 },
  office: { freq: 145, end: 70, filterHz: 750, dur: 0.08, gain: 0.09 },
};

function createNoiseBuffer(ctx: AudioContext, seconds = 0.5): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function disconnectOnEnd(source: AudioScheduledSourceNode, nodes: readonly AudioNode[]) {
  source.onended = () => {
    source.onended = null;
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore already-disconnected nodes.
      }
    }
  };
}

/** Creates a procedural SFX synthesizer bound to `ctx` and outputting into `dest`. */
export function createSfx(ctx: AudioContext, dest: AudioNode): SfxPlayer {
  const noise = createNoiseBuffer(ctx);

  function tone(
    type: OscillatorType,
    start: number,
    dur: number,
    freqStart: number,
    freqEnd: number,
    peakGain: number,
    attack = 0.004,
    filterHz?: number,
  ) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), start);
    if (freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), start + Math.min(attack, dur * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    const nodes: AudioNode[] = [osc, gain];
    if (filterHz !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(filterHz, start);
      osc.connect(filter);
      filter.connect(gain);
      nodes.push(filter);
    } else {
      osc.connect(gain);
    }
    gain.connect(dest);
    disconnectOnEnd(osc, nodes);
    osc.start(start);
    osc.stop(start + dur + 0.015);
  }

  function noiseBurst(
    start: number,
    dur: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    peakGain: number,
  ) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, start);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), start);
    if (freqEnd !== freqStart) filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), start + Math.min(0.006, dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    disconnectOnEnd(src, [src, filter, gain]);
    src.start(start);
    src.stop(start + dur + 0.015);
  }

  return {
    jump() {
      const now = ctx.currentTime;
      tone("triangle", now, 0.09, 220, 440, 0.085, 0.005);
    },

    drop() {
      const now = ctx.currentTime;
      tone("triangle", now, 0.075, 300, 140, 0.06, 0.004);
      noiseBurst(now, 0.055, "bandpass", 900, 420, 1.2, 0.022);
    },

    land(surface, intensity) {
      const now = ctx.currentTime;
      const preset = LAND_PRESETS[surface];
      const scale = Math.min(1, Math.max(0.25, intensity));
      tone("triangle", now, preset.dur, preset.freq, preset.end, preset.gain * scale, 0.003);
      noiseBurst(now, preset.dur * 0.85, "bandpass", preset.filterHz, preset.filterHz * 0.65, 1.1, 0.042 * scale);
      if (preset.rustle) noiseBurst(now + 0.01, 0.08, "bandpass", 1900, 1200, 1.4, 0.022 * scale);
    },

    step(surface, foot) {
      const now = ctx.currentTime;
      const pitch = foot === 0 ? 1 : 0.92;
      switch (surface) {
        case "forest":
          noiseBurst(now, 0.032, "bandpass", 1650 * pitch, 1150 * pitch, 1.5, 0.022);
          break;
        case "wood":
          tone("triangle", now, 0.028, 190 * pitch, 120 * pitch, 0.022, 0.002);
          noiseBurst(now, 0.02, "bandpass", 900 * pitch, 700 * pitch, 1.6, 0.014);
          break;
        case "roof":
          tone("triangle", now, 0.025, 240 * pitch, 160 * pitch, 0.02, 0.002);
          break;
        case "office":
          tone("triangle", now, 0.026, 165 * pitch, 108 * pitch, 0.02, 0.002);
          break;
        case "street":
          noiseBurst(now, 0.022, "bandpass", 720 * pitch, 480 * pitch, 1.4, 0.02);
          break;
      }
    },

    panelOpen(stopId) {
      const now = ctx.currentTime;
      let delay = 0;
      if (stopId === "pinlet") {
        tone("triangle", now, 0.024, 1100, 760, 0.035, 0.002);
        delay = 0.018;
      } else if (stopId === "pergamon") {
        noiseBurst(now, 0.032, "bandpass", 1800, 1100, 1.3, 0.026);
        delay = 0.02;
      } else if (stopId === "talk") {
        tone("sine", now, 0.03, 155, 95, 0.04, 0.002);
        delay = 0.018;
      }
      tone("triangle", now + delay, 0.06, 659.25, 659.25, 0.065, 0.004);
      tone("triangle", now + delay + 0.048, 0.085, 987.77, 987.77, 0.07, 0.004);
    },

    panelClose() {
      const now = ctx.currentTime;
      tone("triangle", now, 0.05, 783.99, 783.99, 0.05, 0.004);
      tone("triangle", now + 0.042, 0.075, 587.33, 587.33, 0.055, 0.004);
    },

    bubble(id) {
      const now = ctx.currentTime;
      if (id === "intro") {
        tone("sine", now, 0.055, 480, 620, 0.05, 0.005);
        return;
      }
      tone("triangle", now, 0.055, 195, 220, 0.058, 0.004);
      tone("triangle", now + 0.065, 0.065, 185, 210, 0.052, 0.004);
    },

    catWake() {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(560, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.045);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.085);
      osc.frequency.exponentialRampToValueAtTime(940, now + 0.14);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.01);
      gain.gain.linearRampToValueAtTime(0.032, now + 0.06);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

      osc.connect(gain);
      gain.connect(dest);
      disconnectOnEnd(osc, [osc, gain]);
      osc.start(now);
      osc.stop(now + 0.17);
    },

    door(to, reducedMotion) {
      const now = ctx.currentTime;
      tone("triangle", now, 0.045, 240, 120, 0.065, 0.002);
      noiseBurst(now, 0.025, "bandpass", 1300, 800, 1.5, 0.03);
      if (reducedMotion) return;
      const startHz = to === "office" ? 520 : 240;
      const endHz = to === "office" ? 200 : 640;
      noiseBurst(now + 0.03, 0.31, "bandpass", startHz, endHz, 1.8, 0.03);
    },

    computerZoom(dir, reducedMotion) {
      const now = ctx.currentTime;
      if (dir === "in") {
        // Early-80s single-chord boot chime + gentle CRT hum rise during zoom.
        tone("triangle", now, 0.24, 659.25, 659.25, 0.055, 0.006);
        tone("sine", now, 0.26, 987.77, 987.77, 0.045, 0.008);
        if (!reducedMotion) tone("sine", now + 0.02, 0.38, 110, 220, 0.025, 0.04);
      } else {
        const dur = reducedMotion ? 0.14 : 0.28;
        tone("triangle", now, dur, 520, 110, 0.055, 0.006);
      }
    },

    desktopTick() {
      const now = ctx.currentTime;
      tone("square", now, 0.018, 880, 660, 0.03, 0.002, 1400);
    },

    desktopWindow(open) {
      const now = ctx.currentTime;
      tone("triangle", now, 0.055, open ? 440 : 540, open ? 660 : 340, 0.05, 0.004);
    },

    copyFeedback(ok) {
      const now = ctx.currentTime;
      if (ok) {
        tone("triangle", now, 0.055, 880, 880, 0.055, 0.004);
        tone("triangle", now + 0.045, 0.085, 1318.51, 1318.51, 0.06, 0.004);
      } else {
        tone("triangle", now, 0.1, 165, 108, 0.06, 0.004);
      }
    },

    radioToggle(on) {
      const now = ctx.currentTime;
      tone("square", now, 0.02, on ? 720 : 540, on ? 1040 : 320, 0.032, 0.002, 1600);
      noiseBurst(now, 0.016, "bandpass", 1800, 1100, 1.4, 0.028);
      if (on) noiseBurst(now + 0.015, 0.11, "bandpass", 1200, 1450, 1.3, 0.04);
    },

    lightSwitch(dark) {
      const now = ctx.currentTime;
      // Snappy mechanical wall-switch clack: brief filtered click + subtle rocker body thump.
      noiseBurst(now, 0.014, "bandpass", dark ? 1500 : 2100, dark ? 900 : 1400, 1.6, 0.05);
      tone("square", now + 0.006, 0.018, dark ? 420 : 620, dark ? 240 : 880, 0.03, 0.002, 1800);
    },
  };
}
