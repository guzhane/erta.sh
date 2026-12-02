#!/usr/bin/env node
// Converts a local Standard MIDI File (.mid) into src/game/audio/track.ts for the procedural radio synth.
// Usage:
//   node scripts/midi-to-track.mjs <file.mid> \
//     --lead 4 --chords 5,6 --bass 3 --drums 7 \
//     --start-bar 4 --bars 16 --steps-per-beat 4 \
//     --out src/game/audio/track.ts

import fs from "node:fs";
import path from "node:path";

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

function midiToName(midi) {
  const name = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${name}${octave}`;
}

function parseArgs(argv) {
  const args = {
    file: "",
    lead: [],
    chords: [],
    bass: [],
    drums: [],
    startBar: 0,
    bars: 16,
    stepsPerBeat: 4,
    bpm: null,
    out: null,
  };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--lead") args.lead = next().split(",").map(Number);
    else if (a === "--chords") args.chords = next().split(",").map(Number);
    else if (a === "--bass") args.bass = next().split(",").map(Number);
    else if (a === "--drums") args.drums = next().split(",").map(Number);
    else if (a === "--start-bar") args.startBar = Number(next());
    else if (a === "--bars") args.bars = Number(next());
    else if (a === "--steps-per-beat") args.stepsPerBeat = Number(next());
    else if (a === "--bpm") args.bpm = Number(next());
    else if (a === "--out") args.out = next();
    else rest.push(a);
  }
  args.file = rest[0] ?? "";
  return args;
}

function parseMidi(buf) {
  let pos = 0;
  const readU32 = () => {
    const v = buf.readUInt32BE(pos);
    pos += 4;
    return v;
  };
  const readU16 = () => {
    const v = buf.readUInt16BE(pos);
    pos += 2;
    return v;
  };
  const readVLQ = () => {
    let v = 0;
    while (true) {
      const b = buf[pos++];
      v = (v << 7) | (b & 0x7f);
      if (!(b & 0x80)) return v;
    }
  };

  if (buf.toString("ascii", 0, 4) !== "MThd") throw new Error("Not a valid Standard MIDI File");
  pos = 4;
  const hdrLen = readU32();
  const format = readU16();
  const nTracks = readU16();
  const division = readU16();
  pos = 8 + hdrLen;

  let bpm = 120;
  const tracks = [];

  for (let t = 0; t < nTracks; t++) {
    if (buf.toString("ascii", pos, pos + 4) !== "MTrk") throw new Error(`Missing MTrk header at track ${t}`);
    pos += 4;
    const len = readU32();
    const end = pos + len;
    let tick = 0;
    let runningStatus = 0;
    let name = "";
    const notes = [];
    const active = new Map();

    while (pos < end) {
      tick += readVLQ();
      let status = buf[pos];
      if (status < 0x80) {
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }
      const type = status & 0xf0;
      const ch = status & 0x0f;

      if (status === 0xff) {
        const metaType = buf[pos++];
        const mlen = readVLQ();
        const data = buf.subarray(pos, pos + mlen);
        pos += mlen;
        if (metaType === 0x03) name = data.toString("utf8");
        if (metaType === 0x51 && mlen === 3) {
          const usPerQuarter = (data[0] << 16) | (data[1] << 8) | data[2];
          bpm = Math.round(60_000_000 / usPerQuarter);
        }
      } else if (status === 0xf0 || status === 0xf7) {
        pos += readVLQ();
      } else if (type === 0x90 || type === 0x80) {
        const note = buf[pos++];
        const vel = buf[pos++];
        const key = `${ch}:${note}`;
        if (type === 0x90 && vel > 0) {
          if (active.has(key)) {
            const prev = active.get(key);
            notes.push({ ...prev, dur: Math.max(1, tick - prev.start) });
          }
          active.set(key, { start: tick, note, vel, ch });
        } else if (active.has(key)) {
          const prev = active.get(key);
          active.delete(key);
          notes.push({ ...prev, dur: Math.max(1, tick - prev.start) });
        }
      } else if (type === 0xc0 || type === 0xd0) {
        pos += 1;
      } else {
        pos += 2;
      }
    }

    tracks.push({ index: t, name, notes });
  }

  return { format, division, bpm, tracks };
}

function mapDrumKind(midiNote) {
  if (midiNote === 35 || midiNote === 36) return { kind: "kick", scale: 0.85 };
  if (midiNote === 38 || midiNote === 40) return { kind: "snare", scale: 0.68 };
  if (midiNote === 37 || midiNote === 39) return { kind: "rim", scale: 0.35 };
  return { kind: "brush", scale: 0.24 };
}

const args = parseArgs(process.argv.slice(2));
if (!args.file) {
  console.error("Usage: node scripts/midi-to-track.mjs <file.mid> --lead 4 --chords 5,6 --bass 3 --drums 7");
  process.exit(1);
}

const midi = parseMidi(fs.readFileSync(args.file));
const stepsPerBeat = args.stepsPerBeat;
const stepsPerBar = stepsPerBeat * 4;
const totalSteps = args.bars * stepsPerBar;
const ticksPerStep = midi.division / stepsPerBeat;
const startTick = args.startBar * midi.division * 4;
const endTick = startTick + totalSteps * ticksPerStep;
const bpm = args.bpm ?? midi.bpm;

function collectNotes(trackIndices) {
  const out = [];
  for (const idx of trackIndices) {
    const tr = midi.tracks[idx];
    if (!tr) continue;
    for (const n of tr.notes) {
      if (n.start < startTick || n.start >= endTick) continue;
      const step = Math.round((n.start - startTick) / ticksPerStep);
      if (step < 0 || step >= totalSteps) continue;
      const dur = Math.max(1, Math.min(totalSteps - step, Math.round(n.dur / ticksPerStep)));
      out.push({ step, dur, note: n.note, vel: n.vel });
    }
  }
  return out.sort((a, b) => a.step - b.step || a.note - b.note);
}

// Group chord notes that start on the same step (or within 1 step) into ChordEvents
const rawChords = collectNotes(args.chords);
const chordBuckets = new Map();
for (const c of rawChords) {
  const bucket = chordBuckets.get(c.step) ?? [];
  bucket.push(c);
  chordBuckets.set(c.step, bucket);
}

// Ensure every chord event has >= 3 unique notes by carrying held notes from previous buckets if needed
const chordEvents = [];
const sortedChordSteps = [...chordBuckets.keys()].sort((a, b) => a - b);
for (const step of sortedChordSteps) {
  const hits = chordBuckets.get(step);
  const sustaining = rawChords.filter((c) => c.step < step && c.step + c.dur > step);
  const combined = [...hits, ...sustaining];
  const uniqueMidi = [...new Set(combined.map((c) => c.note))].sort((a, b) => a - b);
  if (uniqueMidi.length < 3) continue;
  const dur = Math.max(...hits.map((c) => c.dur));
  chordEvents.push({
    step,
    dur: Math.min(dur, totalSteps - step),
    notes: uniqueMidi.map(midiToName),
  });
}

// Bass events (monophonic: keep lowest note per step)
const rawBass = collectNotes(args.bass);
const bassByStep = new Map();
for (const b of rawBass) {
  const prev = bassByStep.get(b.step);
  if (!prev || b.note < prev.note) bassByStep.set(b.step, b);
}
const bassEvents = [...bassByStep.values()]
  .sort((a, b) => a.step - b.step)
  .map((b) => ({ step: b.step, dur: b.dur, note: midiToName(b.note) }));

// Lead events
const rawLead = collectNotes(args.lead);
const leadEvents = rawLead.map((l) => ({
  step: l.step,
  dur: l.dur,
  note: midiToName(l.note),
  gain: Number(Math.min(1, Math.max(0.55, (l.vel / 127) * 0.95)).toFixed(2)),
  glide: l.dur >= 4 ? 0.05 : 0.03,
}));

// Drum / rhythm hits (dedupe by offset + kind)
const rawDrums = collectNotes(args.drums);
const drumMap = new Map();
for (const d of rawDrums) {
  const { kind, scale } = mapDrumKind(d.note);
  const gain = Number(Math.min(1, Math.max(0.08, (d.vel / 127) * scale)).toFixed(2));
  const key = `${d.step}:${kind}`;
  const prev = drumMap.get(key);
  if (!prev || gain > prev.gain) drumMap.set(key, { offset: d.step, kind, gain });
}
const rhythmEvents = [...drumMap.values()].sort((a, b) => a.offset - b.offset || a.kind.localeCompare(b.kind));

const sourceName = path.basename(args.file);
const output = `import type { PartialSynthConfig } from "./synth-config.ts";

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
  const match = /^([A-Ga-g])([#b]?)(-?\\d+)$/.exec(note.trim());
  if (!match) throw new Error(\`Invalid note "\${note}"\`);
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

// Generated via scripts/midi-to-track.mjs from "${sourceName}" (bars ${args.startBar}-${args.startBar + args.bars - 1}).
const chords: readonly ChordEvent[] = ${JSON.stringify(chordEvents, null, 2)};

const bass: readonly BassEvent[] = ${JSON.stringify(bassEvents, null, 2)};

const lead: readonly LeadEvent[] = ${JSON.stringify(leadEvents, null, 2)};

const rhythm: readonly RhythmHit[] = ${JSON.stringify(rhythmEvents, null, 2)};

export const ELECTONE_TRACK: ElectoneTrack = {
  bpm: ${bpm},
  stepsPerBar: ${stepsPerBar},
  stepsPerBeat: ${stepsPerBeat},
  totalSteps: ${totalSteps},
  chords,
  bass,
  lead,
  rhythm,
  synth: {
    lead: {
      gain: 0.11,
      drawbars: {
        sub: 0.22,
        fundamental: 0.72,
        octave: 0.14,
        twelfth: 0.02,
      },
      analogBlend: 0.62,
      filterHz: 1450,
      filterQ: 2.1,
      glide: 0.055,
      attack: 0.045,
      release: 0.24,
      vibratoHz: 4.8,
      vibratoCents: 12,
      vibratoBloom: 0.2,
    },
    pad: {
      gain: 0.036,
      filterHz: 1100,
      detuneCents: 9,
      attack: 0.14,
      release: 0.34,
    },
    bass: {
      gain: 0.135,
      filterHz: 360,
      warmth: 0.45,
    },
    fx: {
      detuneCents: -26,
      tapeWarbleHz: 0.36,
      tapeWarbleCents: 9,
      chorusMix: 0.56,
      chorusHz: 0.55,
      chorusDepthMs: 4.4,
      reverbMix: 0.4,
      reverbDecay: 2.3,
      echoMix: 0.18,
      echoTime: 0.458,
      echoFeedback: 0.3,
      hissGain: 0.006,
    },
  },
};
`;

if (args.out) {
  fs.writeFileSync(args.out, output, "utf8");
  console.log(
    `Wrote ${args.out}: ${chordEvents.length} chords, ${bassEvents.length} bass, ${leadEvents.length} lead, ${rhythmEvents.length} rhythm hits (${bpm} BPM, ${totalSteps} steps).`,
  );
} else {
  process.stdout.write(output);
}
