import type { PowChallenge, PowSolution } from './authClient';

function bufferToHex(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return bufferToHex(digest);
}

export async function solvePowChallenge(
  challenge: PowChallenge,
  signal?: AbortSignal
): Promise<PowSolution> {
  const target = challenge.challenge.toLowerCase();
  const max = challenge.maxNumber;
  const chunkSize = 400;

  for (let start = 0; start <= max; start += chunkSize) {
    if (signal?.aborted) {
      throw new Error('aborted');
    }
    const end = Math.min(max, start + chunkSize - 1);
    for (let n = start; n <= end; n++) {
      const hash = await sha256Hex(`${challenge.salt}${n}`);
      if (hash === target) {
        return {
          ...challenge,
          number: n,
        };
      }
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  throw new Error('Captcha challenge could not be solved.');
}
