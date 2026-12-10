// Voice Lab: turn a few seconds of the coach's voice into something ridiculous, entirely on the phone (Web Audio,
// no network, no AI service). The coach records once ("Get on the treadmill!") or reuses last week's clip, picks
// an effect, and publishes the result as the Monday Trail Dispatch; pupils can also replay the dispatch through
// the same effects for a laugh (playback only, nothing is saved or sent). To make the clip say NEW words in the
// coach's voice, an outside voice-cloning service is needed: make the clip there and choose it as a file.

export type Fx = 'chipmunk' | 'troll' | 'robot' | 'canyon' | 'jelly' | 'backwards' | 'stutter' | 'bonkers';

export const FX: { key: Fx; label: string }[] = [
  { key: 'chipmunk', label: '🐿 Chipmunk' },
  { key: 'troll', label: '🧌 Mountain troll' },
  { key: 'robot', label: '🤖 Robo-coach' },
  { key: 'canyon', label: '🏔 Echo canyon' },
  { key: 'jelly', label: '🍮 Wobbly jelly' },
  { key: 'backwards', label: '⏪ Backwards' },
  { key: 'stutter', label: '🎛 R-r-remix' },
  { key: 'bonkers', label: '🤪 Full bonkers' },
];

/** The clip played backwards. */
export function reverse(x: Float32Array): Float32Array {
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[x.length - 1 - i];
  return out;
}

/**
 * The DJ stutter: every `every`-th chunk of `chunk` seconds starts with its first `bit` seconds played `times`
 * times ("g-g-g-get on the treadmill"). Short fades stop the clicks.
 */
export function stutter(x: Float32Array, rate: number, chunk = 0.6, bit = 0.12, times = 3, every = 2): Float32Array {
  const c = Math.max(1, Math.round(chunk * rate));
  const b = Math.max(1, Math.round(bit * rate));
  const parts: Float32Array[] = [];
  for (let start = 0, n = 0; start < x.length; start += c, n++) {
    const piece = x.subarray(start, Math.min(x.length, start + c));
    if (n % every === 0 && piece.length > b) {
      const fade = Math.min(64, Math.floor(b / 4));
      for (let t = 0; t < times - 1; t++) {
        const rep = piece.slice(0, b);
        for (let i = 0; i < fade; i++) rep[b - 1 - i] *= i / fade;
        parts.push(rep);
      }
    }
    parts.push(piece);
  }
  const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function bufferFrom(ctx: BaseAudioContext, data: Float32Array, rate: number): AudioBuffer {
  const b = ctx.createBuffer(1, data.length, rate);
  b.getChannelData(0).set(data);
  return b;
}

function mono(b: AudioBuffer): Float32Array {
  if (b.numberOfChannels === 1) return b.getChannelData(0).slice();
  const out = new Float32Array(b.length);
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < out.length; i++) out[i] += d[i] / b.numberOfChannels;
  }
  return out;
}

/** How much longer (>1) or shorter the effect makes the clip. */
export function lengthFactor(fx: Fx): number {
  return fx === 'chipmunk' ? 1 / 1.6 : fx === 'troll' ? 1 / 0.68 : fx === 'canyon' ? 1.1 : fx === 'stutter' ? 1.25 : fx === 'bonkers' ? 1.05 : 1;
}

/**
 * Wire `fx` into `ctx` playing `src` (mono samples at `rate`) to the destination; returns the source to start.
 * Works for a live AudioContext (pupils' playback) and an OfflineAudioContext (the coach's render).
 */
export function wireFx(ctx: BaseAudioContext, src: Float32Array, rate: number, fx: Fx): AudioBufferSourceNode {
  let data = src;
  if (fx === 'backwards') data = reverse(data);
  if (fx === 'stutter' || fx === 'bonkers') data = stutter(data, rate);
  const node = ctx.createBufferSource();
  node.buffer = bufferFrom(ctx, data, rate);
  const out = ctx.createGain();
  out.connect(ctx.destination);
  let tail: AudioNode = node;
  if (fx === 'chipmunk' || fx === 'bonkers') node.playbackRate.value = fx === 'bonkers' ? 1.5 : 1.6;
  if (fx === 'troll') {
    node.playbackRate.value = 0.68;
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 220;
    low.gain.value = 9;
    tail.connect(low);
    tail = low;
  }
  if (fx === 'robot') {
    // Ring modulation at 55 Hz: the classic tin-can robot.
    const ring = ctx.createGain();
    ring.gain.value = 0;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = 55;
    osc.connect(ring.gain);
    osc.start();
    tail.connect(ring);
    tail = ring;
  }
  if (fx === 'jelly') {
    const d = ctx.createDelay(0.05);
    d.delayTime.value = 0.008;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 6;
    const depth = ctx.createGain();
    depth.gain.value = 0.006;
    lfo.connect(depth).connect(d.delayTime);
    lfo.start();
    tail.connect(d);
    tail = d;
  }
  tail.connect(out);
  if (fx === 'canyon' || fx === 'bonkers' || fx === 'troll') {
    const d = ctx.createDelay(1);
    d.delayTime.value = fx === 'troll' ? 0.18 : 0.32;
    const fb = ctx.createGain();
    fb.gain.value = fx === 'canyon' ? 0.45 : 0.25;
    tail.connect(d);
    d.connect(fb).connect(d);
    d.connect(out);
  }
  return node;
}

/** Decode any audio the browser can play into mono samples. */
export async function decodeMono(bytes: Uint8Array): Promise<{ data: Float32Array; rate: number }> {
  const Ctx = (globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)!;
  const ctx = new Ctx();
  try {
    const b = await ctx.decodeAudioData(bytes.slice().buffer);
    return { data: mono(b), rate: b.sampleRate };
  } finally {
    void ctx.close();
  }
}

/**
 * Render the effect and pack it as an 8-bit mono WAV small enough for the dispatch document: the sample rate
 * drops (16 kHz down to 8 kHz) for long clips so it stays under `maxBytes`.
 */
export async function renderFx(src: { data: Float32Array; rate: number }, fx: Fx, maxBytes = 680_000): Promise<{ wav: Uint8Array; sec: number; trimmed: boolean }> {
  const tail = fx === 'canyon' || fx === 'bonkers' || fx === 'troll' ? 1.2 : 0.1;
  // At the lowest rate (8 kHz, 1 byte a sample) the result must still fit: trim the clip if it would not.
  const maxIn = Math.floor((((maxBytes - 44) / 8000 - tail) / lengthFactor(fx)) * src.rate);
  const trimmed = src.data.length > maxIn;
  if (trimmed) src = { data: src.data.subarray(0, maxIn), rate: src.rate };
  const sec = (src.data.length / src.rate) * lengthFactor(fx) + tail;
  const rate = Math.max(8000, Math.min(16000, Math.floor((maxBytes - 44) / sec)));
  const ctx = new OfflineAudioContext(1, Math.ceil(sec * rate), rate);
  wireFx(ctx, src.data, src.rate, fx).start();
  const out = await ctx.startRendering();
  return { wav: wav8(out.getChannelData(0), rate), sec, trimmed };
}

/** 8-bit unsigned PCM WAV, normalised to the loudest sample. */
export function wav8(x: Float32Array, rate: number): Uint8Array {
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const k = peak > 0 ? 0.95 / peak : 1;
  const buf = new Uint8Array(44 + x.length);
  const v = new DataView(buf.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + x.length, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, 'data');
  v.setUint32(40, x.length, true);
  for (let i = 0; i < x.length; i++) buf[44 + i] = Math.max(0, Math.min(255, Math.round(128 + x[i] * k * 127)));
  return buf;
}

/** Play `bytes` through an effect, live (pupils' fun buttons). Returns a stop function. */
export async function playFx(bytes: Uint8Array, fx: Fx, onEnd?: () => void): Promise<() => void> {
  const src = await decodeMono(bytes);
  const Ctx = (globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)!;
  const ctx = new Ctx();
  const node = wireFx(ctx, src.data, src.rate, fx);
  node.onended = () => {
    setTimeout(() => void ctx.close(), 1500);
    onEnd?.();
  };
  node.start();
  return () => {
    try {
      node.stop();
    } catch {
      /* already stopped */
    }
  };
}
