export const MORSE_TABLE: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
};

export interface MorseStep {
  on: boolean;
  durationMs: number;
}

export function normalizeForMorse(text: string): string {
  const replaced = text
    .toUpperCase()
    .replace(/Ä/g, 'AE')
    .replace(/Ö/g, 'OE')
    .replace(/Ü/g, 'UE')
    .replace(/ß/g, 'SS');

  let out = '';
  for (const ch of replaced) {
    if (ch in MORSE_TABLE) {
      out += ch;
    } else if (/\s/.test(ch)) {
      out += ' ';
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function encodeToMorse(text: string): string {
  const normalized = normalizeForMorse(text);
  if (!normalized) return '';
  return normalized
    .split(' ')
    .map((word) =>
      word
        .split('')
        .map((ch) => MORSE_TABLE[ch])
        .join(' ')
    )
    .join(' / ');
}

export function morseToTimeline(text: string, unitMs = 180): MorseStep[] {
  const normalized = normalizeForMorse(text);
  if (!normalized) return [];
  const unit = Math.max(40, Math.round(unitMs));
  const steps: MorseStep[] = [];
  const words = normalized.split(' ');

  words.forEach((word, wIdx) => {
    const letters = word.split('');
    letters.forEach((letter, lIdx) => {
      const code = MORSE_TABLE[letter];
      if (!code) return;
      for (let sIdx = 0; sIdx < code.length; sIdx++) {
        const symbol = code[sIdx];
        steps.push({ on: true, durationMs: (symbol === '-' ? 3 : 1) * unit });
        if (sIdx < code.length - 1) {
          steps.push({ on: false, durationMs: unit });
        }
      }
      if (lIdx < letters.length - 1) {
        steps.push({ on: false, durationMs: 3 * unit });
      }
    });
    if (wIdx < words.length - 1) {
      steps.push({ on: false, durationMs: 7 * unit });
    }
  });

  return steps;
}

export function morseToVibrationPattern(text: string, unitMs = 180): number[] {
  const timeline = morseToTimeline(text, unitMs);
  // Start with an "on" step; alternate on/off cleanly
  const pattern: number[] = [];
  for (const step of timeline) {
    if (pattern.length === 0 && !step.on) continue;
    pattern.push(step.durationMs);
  }
  return pattern;
}
