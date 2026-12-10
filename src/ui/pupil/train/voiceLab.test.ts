import { describe, expect, it } from 'vitest';
import { FX, lengthFactor, reverse, stutter, wav8 } from './voiceLab';
import { VOICE_CHARS, voiceLine } from './PlayMode';

describe('Voice Lab', () => {
  it('backwards is the clip reversed', () => {
    expect([...reverse(new Float32Array([1, 2, 3]))]).toEqual([3, 2, 1]);
  });
  it('the r-r-remix repeats the start of every other chunk', () => {
    const rate = 100;
    const x = new Float32Array(120).map((_, i) => i + 1); // two 0.6 s chunks
    const y = stutter(x, rate, 0.6, 0.1, 3, 2);
    expect(y.length).toBe(120 + 2 * 10);
    expect([...y.slice(20, 30)]).toEqual([...x.slice(0, 10)]); // the third "g-" is the real start
    expect([...y.slice(-60)]).toEqual([...x.slice(60)]);
  });
  it('packs a small 8-bit mono WAV the dispatch can hold', () => {
    const w = wav8(new Float32Array([0, 0.5, -0.5, 1]), 8000);
    expect(String.fromCharCode(...w.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...w.slice(8, 12))).toBe('WAVE');
    expect(new DataView(w.buffer).getUint32(24, true)).toBe(8000);
    expect(w.length).toBe(48);
    expect(w[44]).toBe(128);
    expect(w[47]).toBe(249);
  });
  it('every effect has a label and a sensible length', () => {
    expect(FX).toHaveLength(8);
    for (const f of FX) expect(lengthFactor(f.key)).toBeGreaterThan(0.5);
  });
});

describe('voice characters', () => {
  it('bend the words, never change what to do', () => {
    expect(VOICE_CHARS.map((v) => v.key)).toContain('troll');
    expect(voiceLine('coach', 'Rest 30 seconds.', 0)).toBe('Rest 30 seconds.');
    expect(voiceLine('troll', 'Rest 30 seconds.', 0)).toBe('Hrrrm. Rest 30 seconds.');
    expect(voiceLine('troll', 'Rest 30 seconds.', 1)).toBe('Rest 30 seconds.');
    expect(voiceLine('announcer', 'Squats.', 2)).toBe('Squats. What a performance!');
    for (const v of VOICE_CHARS) expect(voiceLine(v.key, 'Calf raises, 30 seconds.', 4)).toContain('Calf raises, 30 seconds.');
  });
});
