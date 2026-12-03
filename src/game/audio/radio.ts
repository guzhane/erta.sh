// Procedural 1975-style Japanese Electone synthesizer and lookahead loop scheduler for the street radio.
// Routes lead/pad through tape warble, stereo chorus, vintage reverb and tape echo, then through
// fadeGain -> spatial lowpass -> optional StereoPanner -> spatialGain so distance and office muffling stay smooth.

import type { RadioMix } from "./spatial.ts";
import { buildRhythmSchedule, groupByStep, mergeSynthConfig, stepDurationSeconds } from "./synth-config.ts";
import { ELECTONE_TRACK, noteToHz, type RhythmHit } from "./track.ts";

export type RadioSynth = {
  start: () => void;
  stop: () => void;
  setMix: (mix: RadioMix, immediate?: boolean) => void;
  setPaused: (paused: boolean) => void;
};

const LOOKAHEAD_MS = 50;
const SCHEDULE_AHEAD_SEC = 0.25;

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

function createHissBuffer(ctx: AudioContext, seconds = 1.5): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    // Slight warm tilt for gentle analog tape/radio floor.
    last = last * 0.4 + white * 0.6;
    data[i] = last;
  }
  return buffer;
}

function createReverbImpulse(ctx: AudioContext, decaySeconds: number): AudioBuffer {
  const duration = Math.max(0.25, decaySeconds);
  const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const env = (1 - i / len) ** 2.4;
      const white = Math.random() * 2 - 1;
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * env;
    }
  }
  return buffer;
}

/** Creates the Web Audio Electone radio player connected into `dest`. */
export function createRadioSynth(ctx: AudioContext, dest: AudioNode): RadioSynth {
  const cfg = mergeSynthConfig(ELECTONE_TRACK.synth);
  const stepSec = stepDurationSeconds(ELECTONE_TRACK.bpm, ELECTONE_TRACK.stepsPerBar, ELECTONE_TRACK.stepsPerBeat);

  const melodicBus = ctx.createGain();
  const warbleBus = ctx.createGain();
  const musicSum = ctx.createGain();
  const fadeGain = ctx.createGain();
  fadeGain.gain.value = 0.0001;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.Q.value = 0.7;
  lowpass.frequency.value = 14000;

  const panner = typeof ctx.createStereoPanner === "function" ? ctx.createStereoPanner() : null;
  const spatialGain = ctx.createGain();
  spatialGain.gain.value = 1;

  // Melodic instruments (lead + pad) share tape warble with bass, plus chorus/reverb/echo tails of their own.
  melodicBus.connect(warbleBus);

  const warbleDelay = ctx.createDelay(0.1);
  warbleDelay.delayTime.value = 0.015;
  if (cfg.fx.tapeWarbleCents > 0 && cfg.fx.tapeWarbleHz > 0) {
    const depthSec = Math.min(0.004, (cfg.fx.tapeWarbleCents / 1200) * (Math.LN2 / (2 * Math.PI * cfg.fx.tapeWarbleHz)));
    const warbleLfo = ctx.createOscillator();
    warbleLfo.type = "sine";
    warbleLfo.frequency.value = cfg.fx.tapeWarbleHz;
    const warbleDepth = ctx.createGain();
    warbleDepth.gain.value = depthSec;
    warbleLfo.connect(warbleDepth);
    warbleDepth.connect(warbleDelay.delayTime);
    warbleLfo.start();
  }
  warbleBus.connect(warbleDelay);
  warbleDelay.connect(musicSum);

  if (cfg.fx.chorusMix > 0) {
    const chorusDelay = ctx.createDelay(0.1);
    chorusDelay.delayTime.value = 0.022;
    const chorusLfo = ctx.createOscillator();
    chorusLfo.type = "sine";
    chorusLfo.frequency.value = Math.max(0.05, cfg.fx.chorusHz);
    const chorusDepth = ctx.createGain();
    chorusDepth.gain.value = Math.min(0.01, Math.max(0, cfg.fx.chorusDepthMs / 1000));
    const chorusWet = ctx.createGain();
    chorusWet.gain.value = cfg.fx.chorusMix;
    chorusLfo.connect(chorusDepth);
    chorusDepth.connect(chorusDelay.delayTime);
    chorusLfo.start();
    melodicBus.connect(chorusDelay);
    chorusDelay.connect(chorusWet);
    chorusWet.connect(musicSum);
  }

  if (cfg.fx.reverbMix > 0 && typeof ctx.createConvolver === "function") {
    const convolver = ctx.createConvolver();
    convolver.buffer = createReverbImpulse(ctx, cfg.fx.reverbDecay);
    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = "lowpass";
    reverbFilter.frequency.value = 2600;
    const reverbWet = ctx.createGain();
    reverbWet.gain.value = cfg.fx.reverbMix;
    melodicBus.connect(convolver);
    convolver.connect(reverbFilter);
    reverbFilter.connect(reverbWet);
    reverbWet.connect(musicSum);
  }

  if (cfg.fx.echoMix > 0 && cfg.fx.echoTime > 0) {
    const echoDelay = ctx.createDelay(2);
    echoDelay.delayTime.value = Math.min(1.5, Math.max(0.02, cfg.fx.echoTime));
    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = "lowpass";
    echoFilter.frequency.value = 1700;
    const echoFeedback = ctx.createGain();
    echoFeedback.gain.value = Math.min(0.6, Math.max(0, cfg.fx.echoFeedback));
    const echoWet = ctx.createGain();
    echoWet.gain.value = cfg.fx.echoMix;
    melodicBus.connect(echoDelay);
    echoDelay.connect(echoFilter);
    echoFilter.connect(echoFeedback);
    echoFeedback.connect(echoDelay);
    echoFilter.connect(echoWet);
    echoWet.connect(musicSum);
  }

  musicSum.connect(fadeGain);
  fadeGain.connect(lowpass);
  if (panner) {
    lowpass.connect(panner);
    panner.connect(spatialGain);
  } else {
    lowpass.connect(spatialGain);
  }
  spatialGain.connect(dest);

  const hissBuffer = createHissBuffer(ctx);
  const chordMap = groupByStep(ELECTONE_TRACK.chords);
  const bassMap = groupByStep(ELECTONE_TRACK.bass);
  const leadMap = groupByStep(ELECTONE_TRACK.lead);
  const rhythmSchedule = buildRhythmSchedule(ELECTONE_TRACK.rhythm, ELECTONE_TRACK.stepsPerBar, ELECTONE_TRACK.totalSteps);

  let running = false;
  let paused = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stepIndex = 0;
  let nextStepTime = 0;
  let hissSource: AudioBufferSourceNode | null = null;
  let hissFilter: BiquadFilterNode | null = null;
  let hissGain: GainNode | null = null;
  let lastLeadFreq: number | null = null;
  let lastLeadEndTime = Number.NEGATIVE_INFINITY;

  function startHiss() {
    if (hissSource || cfg.fx.hissGain <= 0) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = hissBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.setValueAtTime(0.7, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(cfg.fx.hissGain, now + 0.18);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(musicSum);
    src.start(now);
    hissSource = src;
    hissFilter = filter;
    hissGain = gain;
  }

  function stopHiss() {
    if (!hissSource || !hissFilter || !hissGain) return;
    const now = ctx.currentTime;
    const src = hissSource;
    const filter = hissFilter;
    const gain = hissGain;
    hissSource = null;
    hissFilter = null;
    hissGain = null;
    disconnectOnEnd(src, [src, filter, gain]);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
    gain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
    src.stop(now + 0.1);
  }

  function playLead(freq: number, time: number, durSec: number, level: number, glideOverride?: number) {
    const glideSec = glideOverride ?? cfg.lead.glide;
    const startFreq = lastLeadFreq !== null && glideSec > 0 && time - lastLeadEndTime <= stepSec * 1.5 ? lastLeadFreq : freq;
    lastLeadFreq = freq;
    lastLeadEndTime = time + durSec;

    const voiceFilter = ctx.createBiquadFilter();
    voiceFilter.type = "lowpass";
    voiceFilter.Q.setValueAtTime(cfg.lead.filterQ, time);
    voiceFilter.frequency.setValueAtTime(Math.max(200, cfg.lead.filterHz * 0.45), time);
    voiceFilter.frequency.exponentialRampToValueAtTime(Math.max(250, cfg.lead.filterHz), time + Math.min(0.09, durSec * 0.45));
    voiceFilter.frequency.setTargetAtTime(Math.max(220, cfg.lead.filterHz * 0.72), time + Math.min(0.12, durSec * 0.5), 0.14);

    const env = ctx.createGain();
    const peak = cfg.lead.gain * level;
    const attack = Math.min(cfg.lead.attack, durSec * 0.35);
    const release = Math.min(cfg.lead.release, durSec * 0.45);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, peak), time + attack);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, peak * 0.88), Math.max(time + attack, time + durSec - release));
    env.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.05);

    const vibOsc = ctx.createOscillator();
    vibOsc.frequency.setValueAtTime(cfg.lead.vibratoHz, time);
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0, time);
    vibDepth.gain.linearRampToValueAtTime(cfg.lead.vibratoCents, time + Math.min(cfg.lead.vibratoBloom, durSec * 0.6));
    vibOsc.connect(vibDepth);

    const nodes: AudioNode[] = [voiceFilter, env, vibOsc, vibDepth];
    const stopAt = time + durSec + 0.08;
    const drawbars: readonly [number, number][] = [
      [0.5, cfg.lead.drawbars.sub],
      [1, cfg.lead.drawbars.fundamental],
      [2, cfg.lead.drawbars.octave],
      [3, cfg.lead.drawbars.twelfth],
    ];
    for (const [mult, weight] of drawbars) {
      if (weight <= 0) continue;
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(startFreq * mult, time);
      if (startFreq !== freq) osc.frequency.exponentialRampToValueAtTime(freq * mult, time + Math.min(glideSec, durSec * 0.6));
      osc.detune.setValueAtTime(cfg.fx.detuneCents, time);
      vibDepth.connect(osc.detune);

      const barGain = ctx.createGain();
      barGain.gain.setValueAtTime(weight, time);
      osc.connect(barGain);
      barGain.connect(voiceFilter);
      osc.start(time);
      osc.stop(stopAt);
      nodes.push(osc, barGain);
    }

    if (cfg.lead.analogBlend > 0) {
      const saw = ctx.createOscillator();
      saw.type = "sawtooth";
      saw.frequency.setValueAtTime(startFreq, time);
      if (startFreq !== freq) saw.frequency.exponentialRampToValueAtTime(freq, time + Math.min(glideSec, durSec * 0.6));
      saw.detune.setValueAtTime(cfg.fx.detuneCents + 4, time);
      vibDepth.connect(saw.detune);

      const sawGain = ctx.createGain();
      sawGain.gain.setValueAtTime(cfg.lead.analogBlend, time);
      saw.connect(sawGain);
      sawGain.connect(voiceFilter);
      saw.start(time);
      saw.stop(stopAt);
      nodes.push(saw, sawGain);
    }

    voiceFilter.connect(env);
    env.connect(melodicBus);

    disconnectOnEnd(vibOsc, nodes);
    vibOsc.start(time);
    vibOsc.stop(stopAt);
  }

  function playChord(notes: readonly string[], time: number, durSec: number) {
    if (notes.length === 0) return;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.setValueAtTime(cfg.pad.filterHz, time);

    const env = ctx.createGain();
    const peak = cfg.pad.gain;
    const attack = Math.min(cfg.pad.attack, durSec * 0.35);
    const release = Math.min(cfg.pad.release, durSec * 0.4);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, peak), time + attack);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, peak * 0.85), Math.max(time + attack, time + durSec - release));
    env.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.06);

    padFilter.connect(env);
    env.connect(melodicBus);

    const nodes: AudioNode[] = [padFilter, env];
    let lastOsc: OscillatorNode | null = null;
    const halfDetune = cfg.pad.detuneCents / 2;
    const stopAt = time + durSec + 0.08;
    for (const note of notes) {
      const freq = noteToHz(note);
      for (const [type, detune] of [
        ["triangle", -halfDetune],
        ["sine", halfDetune],
      ] as const) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime(cfg.fx.detuneCents + detune, time);
        osc.connect(padFilter);
        osc.start(time);
        osc.stop(stopAt);
        nodes.push(osc);
        lastOsc = osc;
      }
    }
    if (lastOsc) disconnectOnEnd(lastOsc, nodes);
  }

  function playBass(freq: number, time: number, durSec: number) {
    const env = ctx.createGain();
    const peak = cfg.bass.gain;
    const attack = Math.min(cfg.bass.attack, durSec * 0.3);
    const release = Math.min(cfg.bass.release, durSec * 0.4);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, peak), time + attack);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, peak * 0.82), Math.max(time + attack, time + durSec - release));
    env.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.05);

    const sine = ctx.createOscillator();
    sine.type = "sine";
    sine.frequency.setValueAtTime(freq, time);
    sine.detune.setValueAtTime(cfg.fx.detuneCents, time);
    sine.connect(env);

    const nodes: AudioNode[] = [env, sine];
    const stopAt = time + durSec + 0.07;

    if (cfg.bass.warmth > 0) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(cfg.bass.filterHz, time);

      const tri = ctx.createOscillator();
      tri.type = "triangle";
      tri.frequency.setValueAtTime(freq, time);
      tri.detune.setValueAtTime(cfg.fx.detuneCents, time);
      const triGain = ctx.createGain();
      triGain.gain.setValueAtTime(cfg.bass.warmth, time);
      tri.connect(triGain);
      triGain.connect(filter);
      filter.connect(env);
      tri.start(time);
      tri.stop(stopAt);
      nodes.push(filter, tri, triGain);
    }

    env.connect(warbleBus);
    disconnectOnEnd(sine, nodes);
    sine.start(time);
    sine.stop(stopAt);
  }

  function playRhythm(hit: RhythmHit, time: number) {
    if (cfg.fx.rhythmGain <= 0) return;
    const level = hit.gain * cfg.fx.rhythmGain;

    if (hit.kind === "kick") {
      // Punchy modern lo-fi kick: warm sub thump + upper-bass knock so it cuts cleanly through the pads.
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(155, time);
      osc.frequency.exponentialRampToValueAtTime(48, time + 0.085);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(360, time);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, 0.34 * level), time + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.21);

      osc.connect(filter);
      filter.connect(env);
      env.connect(musicSum);
      disconnectOnEnd(osc, [osc, filter, env]);
      osc.start(time);
      osc.stop(time + 0.23);

      const click = ctx.createOscillator();
      click.type = "triangle";
      click.frequency.setValueAtTime(360, time);
      click.frequency.exponentialRampToValueAtTime(100, time + 0.022);

      const clickEnv = ctx.createGain();
      clickEnv.gain.setValueAtTime(0.0001, time);
      clickEnv.gain.linearRampToValueAtTime(Math.max(0.0002, 0.11 * level), time + 0.002);
      clickEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.028);

      click.connect(clickEnv);
      clickEnv.connect(musicSum);
      disconnectOnEnd(click, [click, clickEnv]);
      click.start(time);
      click.stop(time + 0.035);
      return;
    }

    if (hit.kind === "snare") {
      // Dusty lo-fi snare: crisp band-passed noise crack + warm woody body.
      const src = ctx.createBufferSource();
      src.buffer = hissBuffer;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.setValueAtTime(1850, time);
      band.Q.setValueAtTime(0.75, time);

      const noiseEnv = ctx.createGain();
      noiseEnv.gain.setValueAtTime(0.0001, time);
      noiseEnv.gain.linearRampToValueAtTime(Math.max(0.0002, 0.22 * level), time + 0.003);
      noiseEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);

      src.connect(band);
      band.connect(noiseEnv);
      noiseEnv.connect(musicSum);
      disconnectOnEnd(src, [src, band, noiseEnv]);
      src.start(time);
      src.stop(time + 0.15);

      const body = ctx.createOscillator();
      body.type = "triangle";
      body.frequency.setValueAtTime(220, time);
      body.frequency.exponentialRampToValueAtTime(130, time + 0.055);

      const bodyEnv = ctx.createGain();
      bodyEnv.gain.setValueAtTime(0.0001, time);
      bodyEnv.gain.linearRampToValueAtTime(Math.max(0.0002, 0.13 * level), time + 0.002);
      bodyEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.075);

      body.connect(bodyEnv);
      bodyEnv.connect(musicSum);
      disconnectOnEnd(body, [body, bodyEnv]);
      body.start(time);
      body.stop(time + 0.085);
      return;
    }

    if (hit.kind === "brush") {
      // Dusty lo-fi closed hi-hat (warm band-limited tick).
      const src = ctx.createBufferSource();
      src.buffer = hissBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(4000, time);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(9000, time);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(Math.max(0.0002, 0.095 * level), time + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

      src.connect(hp);
      hp.connect(lp);
      lp.connect(env);
      env.connect(musicSum);
      disconnectOnEnd(src, [src, hp, lp, env]);
      src.start(time);
      src.stop(time + 0.065);
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(840, time);
    osc.frequency.exponentialRampToValueAtTime(530, time + 0.028);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, 0.09 * level), time + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.038);

    osc.connect(env);
    env.connect(musicSum);
    disconnectOnEnd(osc, [osc, env]);
    osc.start(time);
    osc.stop(time + 0.045);
  }

  function scheduleStep(step: number, time: number) {
    const chords = chordMap.get(step);
    if (chords) for (const chord of chords) playChord(chord.notes, time, chord.dur * stepSec);

    const basses = bassMap.get(step);
    if (basses) for (const bass of basses) playBass(noteToHz(bass.note), time, bass.dur * stepSec);

    const leads = leadMap.get(step);
    if (leads) for (const lead of leads) playLead(noteToHz(lead.note), time, lead.dur * stepSec, lead.gain ?? 1, lead.glide);

    const rhythmKey = rhythmSchedule.mode === "bar" ? step % ELECTONE_TRACK.stepsPerBar : step;
    const hits = rhythmSchedule.byStep.get(rhythmKey);
    if (hits) for (const hit of hits) playRhythm(hit, time);
  }

  function pump() {
    if (!running || paused) return;
    if (nextStepTime < ctx.currentTime) {
      nextStepTime = ctx.currentTime + 0.04;
    }
    const horizon = ctx.currentTime + SCHEDULE_AHEAD_SEC;
    while (nextStepTime < horizon) {
      scheduleStep(stepIndex, nextStepTime);
      nextStepTime += stepSec;
      stepIndex = (stepIndex + 1) % ELECTONE_TRACK.totalSteps;
    }
  }

  function startScheduler() {
    if (timer !== undefined) return;
    nextStepTime = ctx.currentTime + 0.06;
    pump();
    timer = setInterval(pump, LOOKAHEAD_MS);
  }

  function stopScheduler() {
    if (timer === undefined) return;
    clearInterval(timer);
    timer = undefined;
  }

  function fadeIn() {
    const now = ctx.currentTime;
    fadeGain.gain.cancelScheduledValues(now);
    fadeGain.gain.setValueAtTime(Math.max(0.0001, fadeGain.gain.value), now);
    fadeGain.gain.linearRampToValueAtTime(1, now + 0.14);
  }

  function fadeOut(dur = 0.1) {
    const now = ctx.currentTime;
    fadeGain.gain.cancelScheduledValues(now);
    fadeGain.gain.setValueAtTime(Math.max(0.0001, fadeGain.gain.value), now);
    fadeGain.gain.linearRampToValueAtTime(0.0001, now + dur);
  }

  return {
    start() {
      if (running) return;
      running = true;
      stepIndex = 0;
      lastLeadFreq = null;
      lastLeadEndTime = Number.NEGATIVE_INFINITY;
      if (!paused) {
        startHiss();
        fadeIn();
        startScheduler();
      }
    },

    stop() {
      if (!running) return;
      running = false;
      lastLeadFreq = null;
      lastLeadEndTime = Number.NEGATIVE_INFINITY;
      stopScheduler();
      stopHiss();
      fadeOut(0.1);
    },

    setMix(mix, immediate = false) {
      const now = ctx.currentTime;
      const clampedGain = Math.min(1, Math.max(0, mix.gain));
      const clampedHz = Math.min(20000, Math.max(80, mix.filterHz));
      const clampedPan = Math.min(1, Math.max(-1, mix.pan));
      spatialGain.gain.cancelScheduledValues(now);
      lowpass.frequency.cancelScheduledValues(now);
      panner?.pan.cancelScheduledValues(now);
      if (immediate) {
        spatialGain.gain.setValueAtTime(clampedGain, now);
        lowpass.frequency.setValueAtTime(clampedHz, now);
        panner?.pan.setValueAtTime(clampedPan, now);
      } else {
        spatialGain.gain.setTargetAtTime(clampedGain, now, 0.06);
        lowpass.frequency.setTargetAtTime(clampedHz, now, 0.06);
        panner?.pan.setTargetAtTime(clampedPan, now, 0.06);
      }
    },

    setPaused(nextPaused) {
      if (paused === nextPaused) return;
      paused = nextPaused;
      if (!running) return;
      if (paused) {
        lastLeadFreq = null;
        lastLeadEndTime = Number.NEGATIVE_INFINITY;
        stopScheduler();
        stopHiss();
        fadeOut(0.06);
      } else {
        startHiss();
        fadeIn();
        startScheduler();
      }
    },
  };
}
