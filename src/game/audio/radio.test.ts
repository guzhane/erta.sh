import assert from "node:assert/strict";
import test from "node:test";
import { createRadioSynth } from "./radio.ts";

class FakeParam {
  value = 0;
  setValueAtTime(v: number) {
    this.value = v;
  }
  linearRampToValueAtTime(v: number) {
    this.value = v;
  }
  exponentialRampToValueAtTime(v: number) {
    this.value = v;
  }
  setTargetAtTime(v: number) {
    this.value = v;
  }
  cancelScheduledValues() {}
}

class FakeNode {
  connected = false;
  disconnectedCount = 0;
  connect() {
    this.connected = true;
  }
  disconnect() {
    this.connected = false;
    this.disconnectedCount++;
  }
}

class FakeSourceNode extends FakeNode {
  type = "sine";
  buffer: unknown = null;
  loop = false;
  frequency = new FakeParam();
  detune = new FakeParam();
  startedAt: number | null = null;
  stoppedAt: number | null = null;
  onended: (() => void) | null = null;

  start(when = 0) {
    this.startedAt = when;
  }
  stop(when = 0) {
    this.stoppedAt = when;
  }
}

function createFakeAudioContext() {
  const nodes: FakeNode[] = [];
  const sources: FakeSourceNode[] = [];
  const intervals: (() => void)[] = [];

  const ctx = {
    currentTime: 0,
    sampleRate: 48000,
    createBuffer(channels: number, length: number) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: (ch: number) => data[ch] };
    },
    createGain() {
      const node = Object.assign(new FakeNode(), { gain: new FakeParam() });
      nodes.push(node);
      return node;
    },
    createBiquadFilter() {
      const node = Object.assign(new FakeNode(), {
        type: "lowpass",
        frequency: new FakeParam(),
        Q: new FakeParam(),
      });
      nodes.push(node);
      return node;
    },
    createDelay() {
      const node = Object.assign(new FakeNode(), { delayTime: new FakeParam() });
      nodes.push(node);
      return node;
    },
    createStereoPanner() {
      const node = Object.assign(new FakeNode(), { pan: new FakeParam() });
      nodes.push(node);
      return node;
    },
    createConvolver() {
      const node = Object.assign(new FakeNode(), { buffer: null });
      nodes.push(node);
      return node;
    },
    createOscillator() {
      const src = new FakeSourceNode();
      nodes.push(src);
      sources.push(src);
      return src;
    },
    createBufferSource() {
      const src = new FakeSourceNode();
      nodes.push(src);
      sources.push(src);
      return src;
    },
  };

  function flushEnded(upToTime: number) {
    for (const src of sources) {
      if (src.stoppedAt !== null && src.stoppedAt <= upToTime && src.onended) {
        src.onended();
      }
    }
  }

  return { ctx: ctx as unknown as AudioContext, rawCtx: ctx, nodes, sources, intervals, flushEnded };
}

test("radio synth disconnects all voice and hiss nodes when sources end", () => {
  const { ctx, rawCtx, nodes, flushEnded } = createFakeAudioContext();
  const dest = new FakeNode() as unknown as AudioNode;
  const radio = createRadioSynth(ctx, dest);

  const persistentCount = nodes.length;
  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;
  const scheduler: { pump: (() => void) | null } = { pump: null };
  globalThis.setInterval = ((fn: () => void) => {
    scheduler.pump = fn;
    return 1 as unknown as ReturnType<typeof setInterval>;
  }) as typeof setInterval;
  globalThis.clearInterval = (() => {
    scheduler.pump = null;
  }) as typeof clearInterval;

  try {
    radio.start();
    assert.ok(scheduler.pump, "scheduler registered");

    // Advance 20 seconds in 50ms ticks (covers chords, rhythm, bass, and lead).
    for (let i = 0; i < 400; i++) {
      rawCtx.currentTime += 0.05;
      scheduler.pump();
      flushEnded(rawCtx.currentTime);
    }

    radio.stop();
    // Flush remaining tails and stopped hiss source.
    rawCtx.currentTime += 10;
    flushEnded(rawCtx.currentTime);

    const transientNodes = nodes.slice(persistentCount);
    assert.ok(transientNodes.length > 200, `expected > 200 transient nodes, got ${transientNodes.length}`);
    const stillConnected = transientNodes.filter((n) => n.connected);
    assert.equal(stillConnected.length, 0, `${stillConnected.length} transient nodes remained connected after ending`);
  } finally {
    radio.stop();
    globalThis.setInterval = origSetInterval;
    globalThis.clearInterval = origClearInterval;
  }
});

test("radio scheduler resyncs instead of scheduling overdue steps in the past", () => {
  const { ctx, rawCtx, sources } = createFakeAudioContext();
  const dest = new FakeNode() as unknown as AudioNode;
  const radio = createRadioSynth(ctx, dest);

  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;
  const scheduler: { pump: (() => void) | null } = { pump: null };
  globalThis.setInterval = ((fn: () => void) => {
    scheduler.pump = fn;
    return 1 as unknown as ReturnType<typeof setInterval>;
  }) as typeof setInterval;
  globalThis.clearInterval = (() => {
    scheduler.pump = null;
  }) as typeof clearInterval;

  try {
    radio.start();
    assert.ok(scheduler.pump);

    // Simulate a 350ms timer stall (previously fell between 160ms and 500ms and scheduled notes in the past).
    const beforeCount = sources.length;
    rawCtx.currentTime = 0.65;
    scheduler.pump();
    // Advance across the next few beats to guarantee rhythm hits are scheduled.
    for (let i = 0; i < 6; i++) {
      rawCtx.currentTime += 0.05;
      scheduler.pump();
    }

    const newlyScheduled = sources.slice(beforeCount);
    assert.ok(newlyScheduled.length > 0, "expected steps to be scheduled after stall");
    for (const src of newlyScheduled) {
      assert.ok(src.startedAt !== null && src.startedAt >= 0.65, `expected start time >= 0.65, got ${src.startedAt}`);
    }
  } finally {
    radio.stop();
    globalThis.setInterval = origSetInterval;
    globalThis.clearInterval = origClearInterval;
  }
});
