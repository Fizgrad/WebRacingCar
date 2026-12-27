/** Web Audio building blocks shared by the radio and the moving soundscape.
 * Use the audio clock (seconds), not animation frames, even on a slow GPU. */
export function gain(ctx: BaseAudioContext, value: number) {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q: number) {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = hz;
  node.Q.value = q;
  return node;
}

export function glide(param: AudioParam, target: number, now: number, seconds = 0.065) {
  param.setTargetAtTime(target, now, seconds);
}

export function oscillator(ctx: BaseAudioContext, hz: number, harmonics?: number[]) {
  const node = ctx.createOscillator();
  node.frequency.value = hz;
  if (harmonics) {
    node.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length + 1), [0, ...harmonics]));
  }
  return node;
}

// A seeded source, offset for each layer so wind, tyre scrub and tape
// never reinforce each other's transients.
export function noise(ctx: BaseAudioContext, seconds = 3.71) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let state = 0x534516;
  for (let i = 0; i < data.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = state / 2147483648 - 1;
  }
  return buffer;
}

/** Short early wall reflections opening into a long, dark, stereo tail.
 * An impulse made in memory, shared by all voices, with fixed wet levels. */
export function room(ctx: BaseAudioContext, sample: AudioBuffer) {
  const convolver = ctx.createConvolver();
  const rate = ctx.sampleRate;
  const impulse = ctx.createBuffer(2, Math.floor(2.96 * rate), rate);
  const source = sample.getChannelData(0);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    let blur = 0;
    for (let i = Math.ceil(0.043 * rate); i < data.length; i++) {
      const t = i / rate;
      const white = source[(i + channel * 27031) % source.length];
      blur += (white - blur) * 0.31;
      data[i] = blur * Math.exp(-2.52 * t) * (4.35 / Math.sqrt(rate));
    }
    for (const [time, amplitude] of [
      [0.028, 0.24],
      [0.059, -0.17],
      [0.108, 0.13],
      [0.181, 0.09],
    ]) {
      data[Math.floor((time + channel * 0.009) * rate)] += amplitude;
    }
  }
  convolver.normalize = false;
  convolver.buffer = impulse;
  return convolver;
}
