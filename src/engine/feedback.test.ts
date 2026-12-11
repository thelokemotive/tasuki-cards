// Pupil feedback: tidy and capped before sending, device line without identifiers, coach summary.
import { describe, expect, it } from 'vitest';
import { deviceSummary, feelByWorkout, NOTE_MAX, prepareFeedback, type Feedback } from './feedback';

const base = { appVersion: '2026-12-11', device: 'iOS Safari / 390x844' };

describe('prepareFeedback', () => {
  it('workout: keeps the feel and a trimmed, capped note; nothing said → null', () => {
    const f = prepareFeedback({ ...base, kind: 'workout', card: 'H1', workout: 'h-express', feel: 'tough', hurt: false, note: '  Rest   felt short ' + 'x'.repeat(400) })!;
    expect(f.feel).toBe('tough');
    expect(f.note!.startsWith('Rest felt short')).toBe(true);
    expect(f.note!.length).toBe(NOTE_MAX);
    expect(prepareFeedback({ ...base, kind: 'workout', card: 'H1', note: '   ' })).toBeNull();
  });

  it('app: drops empty boxes and unknown categories', () => {
    const f = prepareFeedback({ ...base, kind: 'app', category: 'music_chime', works: '', broken: 'Chime stopped my music', wish: ' ' })!;
    expect(f).toEqual({ ...base, kind: 'app', category: 'music_chime', broken: 'Chime stopped my music' });
    expect(prepareFeedback({ ...base, kind: 'app', category: 'nope' as never })).toBeNull();
  });
});

describe('deviceSummary', () => {
  it('reads system, browser and screen only', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
    expect(deviceSummary(iphone, 390, 844)).toBe('iOS Safari / 390x844');
    const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
    expect(deviceSummary(android, 412.4, 915)).toBe('Android Chrome / 412x915');
  });
});

describe('feelByWorkout', () => {
  it('counts feels per workout and ignores app feedback', () => {
    const fb = (feel: Feedback['feel'], workout = 'h-express', note?: string): Feedback => ({ ...base, id: Math.random().toString(), uid: 'u', kind: 'workout', workout, card: 'H1', feel, ...(note ? { note } : {}) });
    const rows = feelByWorkout([fb('tough'), fb('too_hard', 'h-express', 'lunges'), fb('just_right', 'a-1'), { ...base, id: 'x', uid: 'u', kind: 'app', broken: 'bug' }]);
    expect(rows[0]).toMatchObject({ workout: 'h-express', total: 2, notes: 1 });
    expect(rows[0].counts.tough).toBe(1);
    expect(rows).toHaveLength(2);
  });
});
