/**
 * Procedural engine sound using the Web Audio API.
 *
 * Simulates a high-revving flat-six-style engine: fundamental + harmonics modulated
 * by speed (RPM) and throttle. No external audio files.
 */
export class EngineAudio {
  readonly ctx: AudioContext;
  private masterGain: GainNode;
  private memoryFilter: BiquadFilterNode;
  private oscs: OscillatorNode[];
  private gainNodes: GainNode[];
  private running = false;
  private enabled = false;

  // Harmonics relative amplitudes for a flat-six timbre.
  private static readonly HARMONICS = [
    { mult: 1.0, amp: 0.55 },  // fundamental
    { mult: 2.0, amp: 0.35 },  // 2nd harmonic
    { mult: 3.0, amp: 0.18 },  // 3rd
    { mult: 4.0, amp: 0.09 },  // 4th
    { mult: 0.5, amp: 0.22 },  // sub-harmonic (growl)
  ];

  /** Speed → RPM mapping. 0 m/s = 900 RPM idle, 85 m/s ≈ 7400 RPM redline. */
  private static readonly SPEED_TO_RPM = 76.5;

  constructor() {
    this.ctx = new AudioContext();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0;
    this.memoryFilter = this.ctx.createBiquadFilter();
    this.memoryFilter.type = "lowpass";
    this.memoryFilter.frequency.value = 16000;
    this.memoryFilter.Q.value = 0.35;
    this.masterGain.connect(this.memoryFilter);
    this.memoryFilter.connect(this.ctx.destination);

    this.oscs = [];
    this.gainNodes = [];

    // Create oscillators per harmonic.
    for (const h of EngineAudio.HARMONICS) {
      const osc = this.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 40 * h.mult;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.masterGain);
      osc.connect(gain);

      this.oscs.push(osc);
      this.gainNodes.push(gain);
    }
  }

  /** Call every frame. `throttle` 0–1, `speedMs` in m/s (world velocity). */
  update(throttle: number, speedMs: number, _dt: number): void {
    // Browser audio must be unlocked by EngineAudio.start() from a real user
    // gesture. Silently wait instead of spamming resume() every render frame.
    if (this.ctx.state === "suspended") return;

    const absSpeed = Math.max(0, Math.abs(speedMs));
    const rpm = 900 + absSpeed * EngineAudio.SPEED_TO_RPM; // idle ~900, redline ~7400
    const rpmClamped = Math.min(rpm, 7800);
    const baseFreq = (rpmClamped * 3) / 60; // 6-cyl 4-stroke → 3 pulses / rev

    const volume = 0.07 + throttle * 0.13; // 0.07 idle, 0.20 full throttle

    this.enabled = absSpeed > 0.2 || throttle > 0.01;

    // Smooth target on the master gain.
    const targetGain = this.enabled ? volume : 0;
    const currentGain = this.masterGain.gain.value;
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setValueAtTime(currentGain, this.ctx.currentTime);
    this.masterGain.gain.linearRampToValueAtTime(targetGain, this.ctx.currentTime + 0.05);

    for (let i = 0; i < this.oscs.length; i++) {
      const h = EngineAudio.HARMONICS[i];
      const freq = baseFreq * h.mult;
      this.oscs[i].frequency.setValueAtTime(freq, this.ctx.currentTime);
      this.gainNodes[i].gain.setValueAtTime(h.amp * volume, this.ctx.currentTime);
    }
  }

  start(): void {
    if (!this.running) {
      for (const oscillator of this.oscs) oscillator.start();
      void this.ctx.resume();
      this.running = true;
    }
  }

  stop(): void {
    this.enabled = false;
    const now = this.ctx.currentTime;
    const currentGain = this.masterGain.gain.value;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(currentGain, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + 0.05);
  }

  setDreamIntensity(amount: number): void {
    const intensity = clamp01(amount);
    const now = this.ctx.currentTime;
    moveAudioParam(this.memoryFilter.frequency, 16000 - intensity * 14200, now, 0.12);
    moveAudioParam(this.memoryFilter.Q, 0.35 + intensity * 0.8, now, 0.16);
  }

  dispose(): void {
    if (this.running) {
      for (const oscillator of this.oscs) oscillator.stop();
    }
    this.masterGain.disconnect();
    this.memoryFilter.disconnect();
    this.ctx.close();
  }
}

export type DreamTrackId = "nop-signal" | "are-you-lost";

interface DreamTrack {
  id: DreamTrackId;
  label: string;
  bpm: number;
  lead: ReadonlyArray<number | null>;
  bass: ReadonlyArray<number | null>;
  chords: ReadonlyArray<ReadonlyArray<number>>;
}

/**
 * Original chiptune loops written for this game. The labels describe the two
 * requested dreamcore moods; the note patterns do not reproduce either song.
 */
export const DREAM_TRACKS: ReadonlyArray<DreamTrack> = [
  {
    id: "nop-signal",
    label: "NØP SIGNAL · original 8-bit",
    bpm: 74,
    lead: [
      72, null, 76, null, 79, null, 76, null,
      74, null, 77, null, 81, null, 77, null,
      69, null, 72, null, 76, null, 72, null,
      67, null, 71, null, 74, 76, 71, null,
    ],
    bass: [
      48, null, null, null, 48, null, 55, null,
      50, null, null, null, 50, null, 57, null,
      45, null, null, null, 45, null, 52, null,
      43, null, null, null, 43, null, 50, null,
    ],
    chords: [
      [60, 64, 67, 71],
      [62, 65, 69, 72],
      [57, 60, 64, 67],
      [55, 59, 62, 66],
    ],
  },
  {
    id: "are-you-lost",
    label: "ARE YOU LOST? · original 8-bit",
    bpm: 66,
    lead: [
      74, null, null, 77, 81, null, 84, null,
      72, null, 76, null, 79, null, null, 76,
      69, null, 72, 74, null, 77, null, 72,
      67, null, 71, null, 74, 72, null, null,
    ],
    bass: [
      38, null, null, null, 45, null, null, null,
      36, null, null, null, 43, null, null, null,
      33, null, null, null, 40, null, null, null,
      31, null, null, null, 38, null, null, null,
    ],
    chords: [
      [50, 53, 57, 60],
      [48, 52, 55, 59],
      [45, 48, 52, 55],
      [43, 47, 50, 54],
    ],
  },
];

/** Lightweight 8-bit dream radio rendered entirely with the Web Audio API. */
export class DreamRadio {
  private readonly ctx: AudioContext;
  private readonly musicGain: GainNode;
  private readonly lowPass: BiquadFilterNode;
  private readonly delay: DelayNode;
  private readonly feedback: GainNode;
  private readonly outputGain: GainNode;
  private readonly noiseSource: AudioBufferSourceNode;
  private readonly noiseFilter: BiquadFilterNode;
  private readonly noiseGain: GainNode;
  private readonly activeVoices = new Set<OscillatorNode>();
  private timer: number | null = null;
  private selectedId: DreamTrackId = "nop-signal";
  private stepIndex = 0;
  private nextStepTime = 0;
  private playing = false;
  private degradation = 0;
  private scheduleCounter = 0;

  constructor(audioCtx: AudioContext) {
    this.ctx = audioCtx;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0;

    this.lowPass = this.ctx.createBiquadFilter();
    this.lowPass.type = "lowpass";
    this.lowPass.frequency.value = 2300;
    this.lowPass.Q.value = 0.65;

    this.delay = this.ctx.createDelay(1);
    this.delay.delayTime.value = 0.31;
    this.feedback = this.ctx.createGain();
    this.feedback.gain.value = 0.19;

    this.outputGain = this.ctx.createGain();
    this.outputGain.gain.value = 1;

    this.noiseFilter = this.ctx.createBiquadFilter();
    this.noiseFilter.type = "bandpass";
    this.noiseFilter.frequency.value = 920;
    this.noiseFilter.Q.value = 0.55;
    this.noiseGain = this.ctx.createGain();
    this.noiseGain.gain.value = 0;
    this.noiseSource = this.ctx.createBufferSource();
    this.noiseSource.buffer = createRadioNoise(this.ctx, 2.4);
    this.noiseSource.loop = true;

    this.musicGain.connect(this.lowPass);
    this.musicGain.connect(this.delay);
    this.delay.connect(this.feedback);
    this.feedback.connect(this.delay);
    this.delay.connect(this.lowPass);
    this.noiseSource.connect(this.noiseFilter);
    this.noiseFilter.connect(this.noiseGain);
    this.noiseGain.connect(this.lowPass);
    this.lowPass.connect(this.outputGain);
    this.outputGain.connect(this.ctx.destination);
    this.noiseSource.start();
  }

  get currentTrack(): DreamTrackId {
    return this.selectedId;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  get degradationLevel(): number {
    return this.degradation;
  }

  setTrack(id: DreamTrackId): void {
    if (this.selectedId === id) return;
    this.stopActiveVoices();
    this.selectedId = id;
    this.stepIndex = 0;
    this.nextStepTime = this.ctx.currentTime + 0.06;
  }

  start(): void {
    if (this.playing) return;
    void this.ctx.resume();
    this.playing = true;
    this.stepIndex = 0;
    this.scheduleCounter = 0;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
    this.musicGain.gain.linearRampToValueAtTime(0.075, now + 1.2);
    this.timer = window.setInterval(() => this.scheduleAhead(), 40);
    this.scheduleAhead();
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.stopActiveVoices();
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
    this.musicGain.gain.linearRampToValueAtTime(0, now + 0.45);
    moveAudioParam(this.noiseGain.gain, 0, now, 0.04);
  }

  toggle(): boolean {
    if (this.playing) this.stop();
    else this.start();
    return this.playing;
  }

  updateDreamState(amount: number, elapsedSeconds: number): void {
    this.degradation = clamp01(amount);
    const now = this.ctx.currentTime;
    const flutter = Math.sin(elapsedSeconds * 2.3) * this.degradation;
    const dropoutCell = Math.floor(elapsedSeconds * 2.1);
    const dropoutActive = hash01(dropoutCell * 97 + 41) < this.degradation * 0.12;
    const dropout = dropoutActive ? this.degradation * 0.52 : 0;
    const lowPassTarget = 2450 - this.degradation * 1730 + flutter * 110;

    moveAudioParam(this.lowPass.frequency, Math.max(540, lowPassTarget), now, 0.1);
    moveAudioParam(this.lowPass.Q, 0.65 + this.degradation * 1.1, now, 0.12);
    moveAudioParam(this.delay.delayTime, 0.31 + this.degradation * 0.095, now, 0.16);
    moveAudioParam(this.feedback.gain, 0.19 + this.degradation * 0.17, now, 0.16);
    moveAudioParam(this.outputGain.gain, Math.max(0.42, 1 - dropout), now, 0.035);
    moveAudioParam(
      this.noiseGain.gain,
      this.playing ? 0.0008 + this.degradation * 0.011 : 0,
      now,
      0.08,
    );
    moveAudioParam(this.noiseFilter.frequency, 920 + flutter * 210, now, 0.12);
  }

  dispose(): void {
    this.stop();
    try { this.noiseSource.stop(); } catch { /* already stopped */ }
    this.musicGain.disconnect();
    this.delay.disconnect();
    this.feedback.disconnect();
    this.lowPass.disconnect();
    this.outputGain.disconnect();
    this.noiseSource.disconnect();
    this.noiseFilter.disconnect();
    this.noiseGain.disconnect();
  }

  private scheduleAhead(): void {
    if (!this.playing) return;
    const track = this.track();
    const stepDuration = 60 / track.bpm / 2;
    const horizon = this.ctx.currentTime + 0.18;
    while (this.nextStepTime < horizon) {
      this.scheduleStep(track, this.stepIndex, this.nextStepTime, stepDuration);
      this.stepIndex = (this.stepIndex + 1) % track.lead.length;
      this.nextStepTime += stepDuration;
    }
  }

  private scheduleStep(
    track: DreamTrack,
    step: number,
    when: number,
    stepDuration: number,
  ): void {
    const scheduleId = this.scheduleCounter++;
    const omitLead =
      this.degradation > 0.34 &&
      hash01(scheduleId * 131 + step * 17) < this.degradation * 0.085;
    const lead = track.lead[step];
    if (lead !== null && !omitLead) {
      this.note(lead, when, stepDuration * 0.82, "square", 0.18, step);
      if (step % 8 === 4) this.note(lead + 12, when, stepDuration * 0.34, "square", 0.055, step + 3);
    }

    const bass = track.bass[step];
    if (bass !== null) this.note(bass, when, stepDuration * 1.7, "triangle", 0.25, step);

    if (step % 8 === 0) {
      const chord = track.chords[Math.floor(step / 8) % track.chords.length];
      for (let i = 0; i < chord.length; i++) {
        this.note(chord[i], when, stepDuration * 7.25, "triangle", 0.035, step + i);
      }
    }

    if (step % 4 === 0) this.kick(when);
  }

  private note(
    midi: number,
    when: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    wobbleSeed: number,
  ): void {
    const oscillator = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(midiToFrequency(midi), when);
    const detuneDepth = 5 + this.degradation * 19;
    oscillator.detune.setValueAtTime(
      Math.sin((wobbleSeed + this.scheduleCounter * 0.13) * 1.91) * detuneDepth,
      when,
    );
    envelope.gain.setValueAtTime(0.0001, when);
    envelope.gain.exponentialRampToValueAtTime(volume, when + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + Math.max(0.04, duration));
    oscillator.connect(envelope);
    envelope.connect(this.musicGain);
    this.activeVoices.add(oscillator);
    oscillator.start(when);
    oscillator.stop(when + Math.max(0.06, duration) + 0.02);
    oscillator.addEventListener("ended", () => {
      this.activeVoices.delete(oscillator);
      oscillator.disconnect();
      envelope.disconnect();
    }, { once: true });
  }

  private kick(when: number): void {
    const oscillator = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(92, when);
    oscillator.frequency.exponentialRampToValueAtTime(43, when + 0.12);
    envelope.gain.setValueAtTime(0.12, when);
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
    oscillator.connect(envelope);
    envelope.connect(this.musicGain);
    this.activeVoices.add(oscillator);
    oscillator.start(when);
    oscillator.stop(when + 0.16);
    oscillator.addEventListener("ended", () => {
      this.activeVoices.delete(oscillator);
      oscillator.disconnect();
      envelope.disconnect();
    }, { once: true });
  }

  private track(): DreamTrack {
    return DREAM_TRACKS.find((track) => track.id === this.selectedId) ?? DREAM_TRACKS[0];
  }

  private stopActiveVoices(): void {
    for (const oscillator of this.activeVoices) {
      try {
        oscillator.stop(this.ctx.currentTime + 0.015);
      } catch {
        // A voice may already have reached its scheduled stop time.
      }
    }
    this.activeVoices.clear();
  }
}

function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function createRadioNoise(ctx: AudioContext, durationSeconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSeconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = 0x51f15e;
  let previous = 0;
  for (let i = 0; i < data.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const white = (state / 4294967296) * 2 - 1;
    previous = previous * 0.82 + white * 0.18;
    data[i] = previous;
  }
  return buffer;
}

function moveAudioParam(
  parameter: AudioParam,
  target: number,
  now: number,
  timeConstant: number,
): void {
  parameter.cancelScheduledValues(now);
  parameter.setTargetAtTime(target, now, timeConstant);
}

function hash01(seed: number): number {
  const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Tire screech synthesised from band-passed white noise.
 *
 * `slip` — 0–1 measure of lateral tyre scrub (0 = grip, 1 = fully sliding).
 * `speedMs` — vehicle speed in m/s (controls pitch and intensity).
 */
export class TireScreech {
  private ctx: AudioContext;
  private noiseNode: AudioBufferSourceNode | null = null;
  private bandPass: BiquadFilterNode;
  private gainNode: GainNode;

  constructor(audioCtx: AudioContext) {
    this.ctx = audioCtx;
    this.gainNode = this.ctx.createGain();
    this.gainNode.gain.value = 0;

    this.bandPass = this.ctx.createBiquadFilter();
    this.bandPass.type = "bandpass";
    this.bandPass.frequency.value = 800;
    this.bandPass.Q.value = 1.2;

    this.bandPass.connect(this.gainNode);
    this.gainNode.connect(this.ctx.destination);
  }

  update(slip: number, speedMs: number): void {
    if (this.ctx.state === "suspended") return;

    const absSpeed = Math.abs(speedMs);
    const active = slip > 0.1 && absSpeed > 1.0;

    if (!active) {
      if (this.noiseNode) {
        try { this.noiseNode.stop(); } catch { /* already stopped */ }
        this.noiseNode = null;
      }
      this.gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
      return;
    }

    // Re-create noise buffer periodically (AudioBufferSourceNode is one-shot).
    if (!this.noiseNode) {
      this.startNoise();
    }

    // Pitch: higher speed → higher tire squeal.
    const pitch = 400 + slip * 1400 + absSpeed * 18;
    this.bandPass.frequency.setValueAtTime(Math.min(pitch, 4000), this.ctx.currentTime);

    // Volume: slip × speed intensity.
    const vol = Math.min(0.22, slip * 0.25 * Math.min(1, absSpeed / 25));
    this.gainNode.gain.setValueAtTime(vol, this.ctx.currentTime);
  }

  stop(): void {
    if (this.noiseNode) {
      try { this.noiseNode.stop(); } catch { /* already stopped */ }
      this.noiseNode = null;
    }
    this.gainNode.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
  }

  private startNoise(): void {
    const sampleRate = this.ctx.sampleRate;
    const duration = 2.0; // seconds — longer than a frame, we recreate on expiry
    const length = sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.bandPass);
    src.start();
    this.noiseNode = src;
  }

  dispose(): void {
    this.stop();
    this.bandPass.disconnect();
    this.gainNode.disconnect();
  }
}
