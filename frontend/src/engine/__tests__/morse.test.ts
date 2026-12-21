import { describe, expect, it } from 'vitest';
import {
  encodeToMorse,
  morseToTimeline,
  morseToVibrationPattern,
  normalizeForMorse,
} from '../morse';

describe('morse utility', () => {
  it('normalizes umlauts, case, whitespace and unsupported chars', () => {
    expect(normalizeForMorse('  grüß öde  äpfel! 123 ')).toBe('GRUESS OEDE AEPFEL 123');
    expect(normalizeForMorse('!!!')).toBe('');
  });

  it('encodes letters, digits and multiple words correctly', () => {
    expect(encodeToMorse('SOS')).toBe('... --- ...');
    expect(encodeToMorse('EICHE')).toBe('. .. -.-. .... .');
    expect(encodeToMorse('HI 42')).toBe('.... .. / ....- ..---');
    expect(encodeToMorse('')).toBe('');
  });

  it('builds a valid timeline with standard 1:3:1:3:7 unit ratios', () => {
    const timeline = morseToTimeline('E T', 100);
    // E (.) [100 on], word gap [700 off], T (-) [300 on]
    expect(timeline).toEqual([
      { on: true, durationMs: 100 },
      { on: false, durationMs: 700 },
      { on: true, durationMs: 300 },
    ]);

    const ab = morseToTimeline('AB', 100);
    // A (.-): on 100, off 100, on 300; char gap: off 300; B (-...): on 300, off 100, on 100, off 100, on 100, off 100, on 100
    expect(ab).toEqual([
      { on: true, durationMs: 100 },
      { on: false, durationMs: 100 },
      { on: true, durationMs: 300 },
      { on: false, durationMs: 300 },
      { on: true, durationMs: 300 },
      { on: false, durationMs: 100 },
      { on: true, durationMs: 100 },
      { on: false, durationMs: 100 },
      { on: true, durationMs: 100 },
      { on: false, durationMs: 100 },
      { on: true, durationMs: 100 },
    ]);
  });

  it('returns an alternating vibration pattern starting with on duration', () => {
    expect(morseToVibrationPattern('A', 150)).toEqual([150, 150, 450]);
    expect(morseToVibrationPattern('')).toEqual([]);
  });
});
