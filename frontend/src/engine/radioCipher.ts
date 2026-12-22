const NOISE_CHARS = '#%&*+~^:;=!?/\\|';

export function computeRadioSignalStrength(
  currentMhz: number,
  targetMhz: number,
  toleranceMhz = 0.2
): number {
  const diff = Math.abs(currentMhz - targetMhz);
  const tol = Math.max(0.05, toleranceMhz);
  if (diff <= tol) return 1;
  const maxSpread = 3.5;
  const ratio = Math.max(0, 1 - (diff - tol) / maxSpread);
  // Sanfte quadratische Kurve für realistisches Tuning-Gefühl
  return Math.round(ratio * ratio * 1000) / 1000;
}

export function scrambleTransmissionText(clearText: string, signalStrength: number): string {
  const s = Math.max(0, Math.min(1, signalStrength));
  if (s >= 0.98) return clearText;

  let out = '';
  for (let i = 0; i < clearText.length; i++) {
    const ch = clearText[i];
    if (ch === ' ' || ch === '\n' || ch === '\t') {
      out += ch;
      continue;
    }
    // Deterministisches Rauschen pro Zeichenposition -> kein Flackern beim Tippen
    const threshold = (((i * 37 + 13) % 97) + 1) / 98;
    if (s >= threshold) {
      out += ch;
    } else {
      out += NOISE_CHARS[(i * 7 + Math.floor(s * 19)) % NOISE_CHARS.length];
    }
  }
  return out;
}

export function caesarShift(text: string, shift: number): string {
  const norm = ((Math.round(shift) % 26) + 26) % 26;
  if (norm === 0) return text;

  let out = '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      out += String.fromCharCode(((code - 65 + norm) % 26) + 65);
    } else if (code >= 97 && code <= 122) {
      out += String.fromCharCode(((code - 97 + norm) % 26) + 97);
    } else {
      out += text[i];
    }
  }
  return out;
}
