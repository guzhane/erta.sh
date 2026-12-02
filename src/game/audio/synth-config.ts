// Pure tunable synthesizer configuration and track schedule helpers for the procedural Electone radio.
// No DOM or Web Audio globals so unit tests run directly under node --test.

export type LeadSynthConfig = {
  gain: number;
  /** Organ drawbar levels relative to fundamental: 16' sub (0.5x), 8' fundamental (1x), 4' octave (2x), 2-2/3' twelfth (3x). */
  drawbars: {
    sub: number;
    fundamental: number;
    octave: number;
    twelfth: number;
  };
  /** Warm analog sawtooth layer mixed under the drawbars. */
  analogBlend: number;
  filterHz: number;
  filterQ: number;
  /** Monophonic portamento glide time in seconds for legato/step transitions. */
  glide: number;
  attack: number;
  release: number;
  vibratoHz: number;
  vibratoCents: number;
  vibratoBloom: number;
};

export type PadSynthConfig = {
  gain: number;
  filterHz: number;
  detuneCents: number;
  attack: number;
  release: number;
};

export type BassSynthConfig = {
  gain: number;
  filterHz: number;
  warmth: number;
  attack: number;
  release: number;
};

export type EffectsConfig = {
  /** Global vintage tuning offset in cents (e.g. -10 gives a warm slightly flat tape feel). */
  detuneCents: number;
  tapeWarbleHz: number;
  tapeWarbleCents: number;
  chorusMix: number;
  chorusHz: number;
  chorusDepthMs: number;
  reverbMix: number;
  reverbDecay: number;
  echoMix: number;
  echoTime: number;
  echoFeedback: number;
  hissGain: number;
  rhythmGain: number;
};

export type SynthConfig = {
  lead: LeadSynthConfig;
  pad: PadSynthConfig;
  bass: BassSynthConfig;
  fx: EffectsConfig;
};

export type PartialSynthConfig = {
  lead?: Omit<Partial<LeadSynthConfig>, "drawbars"> & { drawbars?: Partial<LeadSynthConfig["drawbars"]> };
  pad?: Partial<PadSynthConfig>;
  bass?: Partial<BassSynthConfig>;
  fx?: Partial<EffectsConfig>;
};

export const DEFAULT_SYNTH_CONFIG: SynthConfig = {
  lead: {
    gain: 0.115,
    drawbars: {
      sub: 0.14,
      fundamental: 1,
      octave: 0.28,
      twelfth: 0.08,
    },
    analogBlend: 0.24,
    filterHz: 2200,
    filterQ: 1.4,
    glide: 0.04,
    attack: 0.035,
    release: 0.18,
    vibratoHz: 5.4,
    vibratoCents: 11,
    vibratoBloom: 0.14,
  },
  pad: {
    gain: 0.032,
    filterHz: 1350,
    detuneCents: 6,
    attack: 0.12,
    release: 0.28,
  },
  bass: {
    gain: 0.12,
    filterHz: 420,
    warmth: 0.4,
    attack: 0.025,
    release: 0.12,
  },
  fx: {
    detuneCents: -10,
    tapeWarbleHz: 0.42,
    tapeWarbleCents: 6.5,
    chorusMix: 0.38,
    chorusHz: 0.65,
    chorusDepthMs: 3.2,
    reverbMix: 0.34,
    reverbDecay: 1.9,
    echoMix: 0.16,
    echoTime: 0.36,
    echoFeedback: 0.28,
    hissGain: 0.0045,
    rhythmGain: 1,
  },
};

/** Merges partial overrides onto DEFAULT_SYNTH_CONFIG without mutating defaults. */
export function mergeSynthConfig(override?: PartialSynthConfig): SynthConfig {
  return {
    lead: {
      ...DEFAULT_SYNTH_CONFIG.lead,
      ...override?.lead,
      drawbars: {
        ...DEFAULT_SYNTH_CONFIG.lead.drawbars,
        ...override?.lead?.drawbars,
      },
    },
    pad: {
      ...DEFAULT_SYNTH_CONFIG.pad,
      ...override?.pad,
    },
    bass: {
      ...DEFAULT_SYNTH_CONFIG.bass,
      ...override?.bass,
    },
    fx: {
      ...DEFAULT_SYNTH_CONFIG.fx,
      ...override?.fx,
    },
  };
}

/** Computes one step's duration in seconds from BPM and bar/beat subdivision. */
export function stepDurationSeconds(bpm: number, stepsPerBar: number, stepsPerBeat?: number): number {
  const perBeat = stepsPerBeat ?? stepsPerBar / 4;
  if (bpm <= 0 || perBeat <= 0) throw new Error(`Invalid tempo (${bpm} bpm, ${perBeat} steps/beat)`);
  return 60 / (bpm * perBeat);
}

export type RhythmSchedule<T> = {
  mode: "bar" | "song";
  byStep: Map<number, T[]>;
};

/**
 * Normalizes rhythm hits to either a repeating single-bar pattern ("bar", when all offsets < stepsPerBar)
 * or a song-wide step map ("song", when any offset >= stepsPerBar).
 */
export function buildRhythmSchedule<T extends { offset: number }>(
  rhythm: readonly T[],
  stepsPerBar: number,
  totalSteps: number,
): RhythmSchedule<T> {
  const mode: "bar" | "song" = rhythm.some((hit) => hit.offset >= stepsPerBar) ? "song" : "bar";
  const limit = mode === "bar" ? stepsPerBar : totalSteps;
  const byStep = new Map<number, T[]>();
  for (const hit of rhythm) {
    if (hit.offset < 0 || hit.offset >= limit) continue;
    const list = byStep.get(hit.offset);
    if (list) list.push(hit);
    else byStep.set(hit.offset, [hit]);
  }
  return { mode, byStep };
}

/** Groups note or chord events by their start step while preserving multiple events on the same step. */
export function groupByStep<T extends { step: number }>(events: readonly T[]): Map<number, T[]> {
  const grouped = new Map<number, T[]>();
  for (const event of events) {
    const list = grouped.get(event.step);
    if (list) list.push(event);
    else grouped.set(event.step, [event]);
  }
  return grouped;
}
