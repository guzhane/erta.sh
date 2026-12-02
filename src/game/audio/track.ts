import type { PartialSynthConfig } from "./synth-config.ts";

const SEMITONES: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export function noteToHz(note: string): number {
  const match = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(note.trim());
  if (!match) throw new Error(`Invalid note "${note}"`);
  const base = SEMITONES[match[1].toUpperCase()];
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return midiToHz((Number(match[3]) + 1) * 12 + base + accidental);
}

export type ChordEvent = { step: number; dur: number; notes: readonly string[] };
export type BassEvent = { step: number; dur: number; note: string };
export type LeadEvent = { step: number; dur: number; note: string; gain?: number; glide?: number };
export type RhythmHit = { offset: number; kind: "brush" | "rim" | "kick" | "snare"; gain: number };

export type ElectoneTrack = {
  bpm: number;
  stepsPerBar: number;
  stepsPerBeat?: number;
  totalSteps: number;
  chords: readonly ChordEvent[];
  bass: readonly BassEvent[];
  lead: readonly LeadEvent[];
  rhythm: readonly RhythmHit[];
  synth?: PartialSynthConfig;
};

const BPM = 131;
const STEPS_PER_BEAT = 4; // 1 step = 1 sixteenth note
const STEPS_PER_BAR = 16; // 4/4 bar = 16 sixteenth steps
const SECTION_BARS = 8;
const SECTION_STEPS = SECTION_BARS * STEPS_PER_BAR; // 128 steps (~14.65 s per section)
const TOTAL_SECTIONS = 4; // 32 bars (~58.6 s full loop)
const TOTAL_BARS = SECTION_BARS * TOTAL_SECTIONS;

// Core 8-bar phrase imported from local MIDI (Mac DeMarco - Chamber of Reflection).
const baseChords: readonly ChordEvent[] = [
  {
    step: 0,
    dur: 16,
    notes: ["G#2", "B3", "D#4", "F#4", "G#4", "B4"],
  },
  {
    step: 16,
    dur: 16,
    notes: ["A#2", "A#3", "C#4", "F4", "F#4", "A#4"],
  },
  {
    step: 32,
    dur: 32,
    notes: ["B2", "B3", "D#4", "F#4", "B4"],
  },
  {
    step: 58,
    dur: 6,
    notes: ["A#2", "B3", "D#4", "F#4", "B4"],
  },
  {
    step: 64,
    dur: 16,
    notes: ["G#2", "B3", "D#4", "F#4", "G#4", "B4"],
  },
  {
    step: 80,
    dur: 16,
    notes: ["A#2", "A#3", "C#4", "F4", "F#4", "A#4"],
  },
  {
    step: 96,
    dur: 32,
    notes: ["D#3", "A#3", "C#4", "D#4", "F#4"],
  },
  {
    step: 122,
    dur: 6,
    notes: ["C#3", "A#3", "C#4", "D#4", "F#4"],
  },
];

const baseBass: readonly BassEvent[] = [
  {
    step: 0,
    dur: 2,
    note: "G#1",
  },
  {
    step: 2,
    dur: 2,
    note: "G#1",
  },
  {
    step: 14,
    dur: 2,
    note: "G#1",
  },
  {
    step: 16,
    dur: 2,
    note: "A#1",
  },
  {
    step: 18,
    dur: 2,
    note: "A#1",
  },
  {
    step: 30,
    dur: 2,
    note: "A#1",
  },
  {
    step: 32,
    dur: 2,
    note: "B1",
  },
  {
    step: 34,
    dur: 2,
    note: "B1",
  },
  {
    step: 46,
    dur: 2,
    note: "B1",
  },
  {
    step: 48,
    dur: 4,
    note: "B1",
  },
  {
    step: 50,
    dur: 2,
    note: "B2",
  },
  {
    step: 54,
    dur: 2,
    note: "B1",
  },
  {
    step: 56,
    dur: 12,
    note: "B2",
  },
  {
    step: 58,
    dur: 10,
    note: "F#2",
  },
  {
    step: 64,
    dur: 2,
    note: "G#1",
  },
  {
    step: 66,
    dur: 2,
    note: "G#1",
  },
  {
    step: 78,
    dur: 2,
    note: "G#1",
  },
  {
    step: 80,
    dur: 2,
    note: "A#1",
  },
  {
    step: 82,
    dur: 2,
    note: "A#1",
  },
  {
    step: 94,
    dur: 6,
    note: "A#1",
  },
  {
    step: 96,
    dur: 2,
    note: "D#2",
  },
  {
    step: 98,
    dur: 2,
    note: "D#2",
  },
  {
    step: 114,
    dur: 2,
    note: "D#2",
  },
  {
    step: 120,
    dur: 2,
    note: "D#2",
  },
  {
    step: 122,
    dur: 10,
    note: "C#2",
  },
];

const baseLead: readonly LeadEvent[] = [
  {
    step: 8,
    dur: 4,
    note: "F#5",
    gain: 0.76,
    glide: 0.05,
  },
  {
    step: 12,
    dur: 20,
    note: "D#5",
    gain: 0.58,
    glide: 0.05,
  },
  {
    step: 16,
    dur: 6,
    note: "A#4",
    gain: 0.56,
    glide: 0.05,
  },
  {
    step: 22,
    dur: 1,
    note: "B4",
    gain: 0.61,
    glide: 0.03,
  },
  {
    step: 23,
    dur: 1,
    note: "A#4",
    gain: 0.58,
    glide: 0.03,
  },
  {
    step: 24,
    dur: 8,
    note: "G#4",
    gain: 0.62,
    glide: 0.05,
  },
  {
    step: 40,
    dur: 4,
    note: "A#4",
    gain: 0.65,
    glide: 0.05,
  },
  {
    step: 44,
    dur: 4,
    note: "B4",
    gain: 0.61,
    glide: 0.05,
  },
  {
    step: 48,
    dur: 6,
    note: "C#5",
    gain: 0.57,
    glide: 0.05,
  },
  {
    step: 54,
    dur: 26,
    note: "A#4",
    gain: 0.6,
    glide: 0.05,
  },
  {
    step: 56,
    dur: 8,
    note: "F4",
    gain: 0.57,
    glide: 0.05,
  },
  {
    step: 64,
    dur: 1,
    note: "D#4",
    gain: 0.64,
    glide: 0.03,
  },
  {
    step: 64,
    dur: 1,
    note: "E4",
    gain: 0.55,
    glide: 0.03,
  },
  {
    step: 65,
    dur: 6,
    note: "F4",
    gain: 0.55,
    glide: 0.05,
  },
  {
    step: 70,
    dur: 1,
    note: "F#4",
    gain: 0.56,
    glide: 0.03,
  },
  {
    step: 71,
    dur: 1,
    note: "F4",
    gain: 0.61,
    glide: 0.03,
  },
  {
    step: 72,
    dur: 8,
    note: "D#4",
    gain: 0.55,
    glide: 0.05,
  },
  {
    step: 94,
    dur: 2,
    note: "C#4",
    gain: 0.65,
    glide: 0.03,
  },
  {
    step: 96,
    dur: 8,
    note: "D#4",
    gain: 0.57,
    glide: 0.05,
  },
  {
    step: 98,
    dur: 6,
    note: "A#3",
    gain: 0.59,
    glide: 0.05,
  },
];

// Sparse dreamy Rhodes-style counter-notes for the first half of the Section 3 breakdown (bars 17-20, D# minor).
const breakdownLead: readonly LeadEvent[] = [
  { step: 8, dur: 6, note: "F#5", gain: 0.56, glide: 0.04 },
  { step: 16, dur: 4, note: "F5", gain: 0.52, glide: 0.04 },
  { step: 22, dur: 8, note: "C#5", gain: 0.56, glide: 0.05 },
  { step: 36, dur: 6, note: "D#5", gain: 0.58, glide: 0.04 },
  { step: 44, dur: 4, note: "F#5", gain: 0.54, glide: 0.04 },
  { step: 50, dur: 10, note: "B4", gain: 0.56, glide: 0.06 },
];

// 32-bar (~59 s) modern lo-fi composition:
// 1. Bars  1-8  (0-127):   Drums + chords intro (no lead yet), bass enters halfway through (bars 5-8), pickup fill on bar 8
// 2. Bars  9-16 (128-255): Main synth melody enters over the full lo-fi boom-bap groove & bass
// 3. Bars 17-24 (256-383): Chill breakdown — sparse Rhodes sparkle (bars 17-20), lead glides back (bars 21-24), half-bar drum pause
// 4. Bars 25-32 (384-511): Lush finale — full beat with extra bounce & full melody, breathing back into Bar 1's drums + chords

const chords: ChordEvent[] = Array.from({ length: TOTAL_SECTIONS }, (_, sec) =>
  baseChords.map((c) => ({ ...c, step: c.step + sec * SECTION_STEPS })),
).flat();

const bass: BassEvent[] = [
  // Section 1: bass joins halfway through the drums + chords intro (bars 5-8)
  ...baseBass.filter((b) => b.step >= 64).map((b) => ({ ...b })),
  // Sections 2, 3, 4: full bass groove (with a half-bar breath right before the finale drop)
  ...baseBass.map((b) => ({ ...b, step: b.step + SECTION_STEPS })),
  ...baseBass.filter((b) => b.step < 120).map((b) => ({ ...b, step: b.step + SECTION_STEPS * 2 })),
  ...baseBass.map((b) => ({ ...b, step: b.step + SECTION_STEPS * 3 })),
];

const lead: LeadEvent[] = [
  // Section 1 (bars 1-8): intentionally empty — lets the lo-fi drums + chords establish the groove first
  // Section 2 (bars 9-16): main synth melody enters in full
  ...baseLead.map((l) => ({ ...l, step: l.step + SECTION_STEPS })),
  // Section 3 (bars 17-24): 4-bar dreamy Rhodes sparkle breakdown, then second half of main lead returns
  ...breakdownLead.map((l) => ({ ...l, step: l.step + SECTION_STEPS * 2 })),
  ...baseLead.filter((l) => l.step >= 64).map((l) => ({ ...l, step: l.step + SECTION_STEPS * 2 })),
  // Section 4 (bars 25-32): full lush finale lead
  ...baseLead.map((l) => ({ ...l, step: l.step + SECTION_STEPS * 3 })),
];

// Modern lo-fi hip-hop drum kit pattern across 32 bars (half-time boom-bap feel at 131 BPM).
const rhythm: RhythmHit[] = Array.from({ length: TOTAL_BARS }, (_, bar): RhythmHit[] => {
  const barStart = bar * STEPS_PER_BAR;
  const section = Math.floor(bar / SECTION_BARS); // 0=intro, 1=melody, 2=breakdown, 3=finale
  const barInSection = bar % SECTION_BARS;
  const isEvenBar = bar % 2 === 1;
  const hits: RhythmHit[] = [];

  // Bar 8 (end of drums + chords intro): 2-beat snare/kick pickup fill leading into the melody entrance
  if (section === 0 && barInSection === 7) {
    hits.push(
      { offset: barStart + 0, kind: "kick", gain: 0.9 },
      { offset: barStart + 0, kind: "brush", gain: 0.52 },
      { offset: barStart + 4, kind: "brush", gain: 0.3 },
      { offset: barStart + 8, kind: "snare", gain: 0.72 },
      { offset: barStart + 11, kind: "kick", gain: 0.7 },
      { offset: barStart + 12, kind: "snare", gain: 0.78 },
      { offset: barStart + 14, kind: "snare", gain: 0.9 },
    );
    return hits;
  }

  // Bar 24 (end of breakdown): classic half-bar lo-fi drum dropout + dusty snare pickup
  if (section === 2 && barInSection === 7) {
    hits.push(
      { offset: barStart + 0, kind: "kick", gain: 0.88 },
      { offset: barStart + 0, kind: "brush", gain: 0.5 },
      { offset: barStart + 4, kind: "brush", gain: 0.3 },
      { offset: barStart + 12, kind: "rim", gain: 0.65 },
      { offset: barStart + 14, kind: "snare", gain: 0.82 },
    );
    return hits;
  }

  // Bar 32 (end of finale): gentle pull-back so the 1-minute loop breathes back into Bar 1
  if (section === 3 && barInSection === 7) {
    hits.push(
      { offset: barStart + 0, kind: "kick", gain: 0.84 },
      { offset: barStart + 0, kind: "brush", gain: 0.48 },
      { offset: barStart + 4, kind: "brush", gain: 0.28 },
      { offset: barStart + 8, kind: "snare", gain: 0.74 },
      { offset: barStart + 8, kind: "brush", gain: 0.4 },
      { offset: barStart + 12, kind: "brush", gain: 0.26 },
    );
    return hits;
  }

  // Full modern lo-fi boom-bap groove from bar 1 onward, with subtle dynamics per section
  const isIntro = section === 0;
  const isBreakdown = section === 2;
  const isFinale = section === 3;
  const kickScale = isBreakdown ? 0.84 : isFinale ? 1.0 : isIntro ? 0.9 : 0.94;
  const snareScale = isBreakdown ? 0.76 : isFinale ? 0.92 : isIntro ? 0.82 : 0.88;

  // Swung/accented lo-fi closed hi-hat
  hits.push(
    { offset: barStart + 0, kind: "brush", gain: 0.58 },
    { offset: barStart + 4, kind: "brush", gain: 0.32 },
    { offset: barStart + 8, kind: "brush", gain: 0.52 },
    { offset: barStart + 12, kind: "brush", gain: 0.34 },
  );
  if (!isBreakdown && !(isIntro && barInSection < 4)) {
    hits.push({ offset: barStart + 14, kind: "brush", gain: 0.26 });
  }

  // Kick pattern (syncopated half-time head-nod)
  hits.push({ offset: barStart + 0, kind: "kick", gain: kickScale });
  if (isEvenBar) {
    hits.push({ offset: barStart + 10, kind: "kick", gain: Number((kickScale * 0.78).toFixed(2)) });
  } else {
    hits.push({ offset: barStart + 6, kind: "kick", gain: Number((kickScale * 0.65).toFixed(2)) });
    hits.push({ offset: barStart + 14, kind: "kick", gain: Number((kickScale * 0.74).toFixed(2)) });
  }

  // Dusty backbeat snare on beat 3 (step 8) + ghost snares / wooden rim accents
  hits.push({ offset: barStart + 8, kind: "snare", gain: snareScale });
  if (isEvenBar && !isBreakdown) {
    hits.push({ offset: barStart + 15, kind: "snare", gain: 0.36 });
  }
  if ((isFinale || (isIntro && barInSection >= 4)) && !isEvenBar) {
    hits.push({ offset: barStart + 12, kind: "rim", gain: 0.5 });
  }

  return hits;
}).flat();

export const ELECTONE_TRACK: ElectoneTrack = {
  bpm: BPM,
  stepsPerBar: STEPS_PER_BAR,
  stepsPerBeat: STEPS_PER_BEAT,
  totalSteps: TOTAL_BARS * STEPS_PER_BAR,
  chords,
  bass,
  lead,
  rhythm,
  synth: {
    lead: {
      gain: 0.064,
      drawbars: {
        sub: 0.22,
        fundamental: 0.72,
        octave: 0.14,
        twelfth: 0.02,
      },
      analogBlend: 0.62,
      filterHz: 1400,
      filterQ: 2.0,
      glide: 0.055,
      attack: 0.045,
      release: 0.24,
      vibratoHz: 4.8,
      vibratoCents: 12,
      vibratoBloom: 0.2,
    },
    pad: {
      gain: 0.019,
      filterHz: 1050,
      detuneCents: 9,
      attack: 0.14,
      release: 0.34,
    },
    bass: {
      gain: 0.082,
      filterHz: 360,
      warmth: 0.48,
    },
    fx: {
      detuneCents: -26,
      tapeWarbleHz: 0.36,
      tapeWarbleCents: 8.5,
      chorusMix: 0.54,
      chorusHz: 0.55,
      chorusDepthMs: 4.2,
      reverbMix: 0.38,
      reverbDecay: 2.2,
      echoMix: 0.17,
      echoTime: 0.458,
      echoFeedback: 0.28,
      hissGain: 0.005,
      rhythmGain: 1.25,
    },
  },
};
