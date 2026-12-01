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
export type RhythmHit = { offset: number; kind: "brush" | "rim"; gain: number };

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

const STEPS_PER_BEAT = 8; // 1 step = 1 thirty-second note
const STEPS_PER_BAR = 32; // 4/4 bar = 32 thirty-second steps
const TOTAL_BARS = 16;
const PHRASE_BARS = 4;
const PHRASE_STRIDE_STEPS = PHRASE_BARS * STEPS_PER_BAR;
const PHRASE_REPEATS = TOTAL_BARS / PHRASE_BARS;

// Melody — FIX: the held G4 in bar 3 (step 72) becomes F#4, the 3rd of the D chord
// underneath, so the line reads A4 B4 A4 F#4 and resolves on a chord tone.
const scorePhrase: readonly LeadEvent[] = [
  // Bar 1
  { step: 8, dur: 4, note: "G5", gain: 0.94, glide: 0.02 },
  { step: 12, dur: 4, note: "E5", gain: 0.9, glide: 0.02 },
  { step: 16, dur: 6, note: "B4", gain: 0.88, glide: 0.02 },
  { step: 22, dur: 1, note: "C5", gain: 0.84, glide: 0.01 },
  { step: 23, dur: 1, note: "B4", gain: 0.84, glide: 0.01 },
  { step: 24, dur: 8, note: "A4", gain: 0.88, glide: 0.03 },

  // Bar 2
  { step: 40, dur: 4, note: "B4", gain: 0.86, glide: 0.02 },
  { step: 44, dur: 4, note: "C5", gain: 0.88, glide: 0.02 },
  { step: 48, dur: 6, note: "D5", gain: 0.92, glide: 0.02 },
  { step: 54, dur: 2, note: "B4", gain: 0.85, glide: 0.02 },
  { step: 56, dur: 8, note: "G4", gain: 0.88, glide: 0.03 },

  // Bar 3
  { step: 64, dur: 6, note: "A4", gain: 0.88, glide: 0.02 },
  { step: 70, dur: 1, note: "B4", gain: 0.84, glide: 0.01 },
  { step: 71, dur: 1, note: "A4", gain: 0.84, glide: 0.01 },
  { step: 72, dur: 8, note: "F#4", gain: 0.88, glide: 0.03 }, // was G4 — now 3rd of D chord
  { step: 94, dur: 2, note: "E4", gain: 0.82, glide: 0.02 },

  // Bar 4
  { step: 96, dur: 2, note: "G4", gain: 0.86, glide: 0.02 },
  { step: 98, dur: 6, note: "D4", gain: 0.85, glide: 0.04 },
];

// Chords — UNCHANGED from your version (D/F# still ties through bar 3 beats 1-2).
const scoreChords: readonly ChordEvent[] = [
  { step: 0, dur: 16, notes: ["E2", "B2", "D3", "G3"] },
  { step: 16, dur: 16, notes: ["F#2", "A2", "D3", "F#3"] },
  { step: 32, dur: 28, notes: ["G2", "B2", "D3", "E3"] },
  { step: 60, dur: 20, notes: ["F#2", "A2", "D3", "F#3"] },
  { step: 80, dur: 16, notes: ["G2", "B2", "D3", "G3"] },
  { step: 96, dur: 16, notes: ["G2", "D3", "G3"] },
];

const lead: LeadEvent[] = Array.from({ length: PHRASE_REPEATS }, (_, repeat) =>
  scorePhrase.map((event) => ({ ...event, step: event.step + repeat * PHRASE_STRIDE_STEPS })),
).flat();

const chords: ChordEvent[] = Array.from({ length: PHRASE_REPEATS }, (_, repeat) =>
  scoreChords.map((event) => ({ ...event, step: event.step + repeat * PHRASE_STRIDE_STEPS })),
).flat();

const bass: BassEvent[] = chords.map((chord) => ({
  step: chord.step,
  dur: chord.dur,
  note: chord.notes[0],
}));

const rhythm: RhythmHit[] = Array.from({ length: TOTAL_BARS }, (_, bar): RhythmHit[] => {
  const barStart = bar * STEPS_PER_BAR;
  return [
    { offset: barStart, kind: "brush", gain: 0.12 },
    { offset: barStart + 16, kind: "rim", gain: 0.1 },
  ];
}).flat();

export const ELECTONE_TRACK: ElectoneTrack = {
  bpm: 66,
  stepsPerBar: STEPS_PER_BAR,
  stepsPerBeat: STEPS_PER_BEAT,
  totalSteps: TOTAL_BARS * STEPS_PER_BAR,
  chords,
  bass,
  lead,
  rhythm,
};
