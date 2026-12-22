export interface ZipEntry {
  path: string;
  name: string;
  bytes: Uint8Array;
}

const EOCD_SIGNATURE = 0x06054b50;
const CD_HEADER_SIGNATURE = 0x02014b50;
const LOCAL_HEADER_SIGNATURE = 0x04034b50;

const MAX_ENTRIES = 500;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 100 * 1024 * 1024; // 100 MB

// CP437 high-byte (0x80..0xFF) table so Windows ZIPs without UTF-8 flag preserve German umlauts etc.
const CP437_HIGH = [
  'Ç', 'ü', 'é', 'â', 'ä', 'à', 'å', 'ç', 'ê', 'ë', 'è', 'ï', 'î', 'ì', 'Ä', 'Å',
  'É', 'æ', 'Æ', 'ô', 'ö', 'ò', 'û', 'ù', 'ÿ', 'Ö', 'Ü', '¢', '£', '¥', '₧', 'ƒ',
  'á', 'í', 'ó', 'ú', 'ñ', 'Ñ', 'ª', 'º', '¿', '⌐', '¬', '½', '¼', '¡', '«', '»',
  '░', '▒', '▓', '│', '┤', '╡', '╢', '╖', '╕', '╣', '║', '╗', '╝', '╜', '╛', '┐',
  '└', '┴', '┬', '├', '─', '┼', '╞', '╟', '╚', '╔', '╩', '╦', '╠', '═', '╬', '╧',
  '╨', '╤', '╥', '╙', '╘', '╒', '╓', '╫', '╪', '┘', '┌', '█', '▄', '▌', '▐', '▀',
  'α', 'ß', 'Γ', 'π', 'Σ', 'σ', 'µ', 'τ', 'Φ', 'Θ', 'Ω', 'δ', '∞', 'φ', 'ε', '∩',
  '≡', '±', '≥', '≤', '⌠', '⌡', '÷', '≈', '°', '∙', '·', '√', 'ⁿ', '²', '■', '\u00a0',
];

function decodeCp437(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    out += b < 0x80 ? String.fromCharCode(b) : CP437_HIGH[b - 0x80];
  }
  return out;
}

function decodeFilename(bytes: Uint8Array, utf8Flag: boolean): string {
  if (utf8Flag) {
    return new TextDecoder('utf-8').decode(bytes);
  }
  return decodeCp437(bytes);
}

function findEocdOffset(view: DataView, byteLength: number): number {
  const minOffset = Math.max(0, byteLength - 65557);
  for (let i = byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === EOCD_SIGNATURE) {
      const commentLen = view.getUint16(i + 20, true);
      if (i + 22 + commentLen <= byteLength) {
        return i;
      }
    }
  }
  return -1;
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser does not support DecompressionStream for ZIP archives.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Zero-dependency ZIP reader supporting Stored (0) and Deflate (8) entries.
 * Always reads sizes and compression method from the Central Directory header.
 */
export async function readZipEntries(input: ArrayBuffer | Uint8Array): Promise<ZipEntry[]> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength < 22) {
    throw new Error('Invalid ZIP file (too short).');
  }

  const eocdOffset = findEocdOffset(view, bytes.byteLength);
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP file (End of Central Directory not found).');
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (cdOffset + cdSize > bytes.byteLength) {
    throw new Error('Invalid ZIP file (corrupt Central Directory bounds).');
  }
  if (entryCount > MAX_ENTRIES) {
    throw new Error(`ZIP archive contains too many entries (max ${MAX_ENTRIES}).`);
  }

  const entries: ZipEntry[] = [];
  let totalUncompressed = 0;
  let offset = cdOffset;

  for (let i = 0; i < entryCount; i++) {
    if (offset + 46 > bytes.byteLength) break;
    if (view.getUint32(offset, true) !== CD_HEADER_SIGNATURE) {
      throw new Error('Invalid ZIP file (corrupt Central Directory entry).');
    }

    const flags = view.getUint16(offset + 8, true);
    const compressionMethod = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLen = view.getUint16(offset + 28, true);
    const extraLen = view.getUint16(offset + 30, true);
    const commentLen = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);

    const nameStart = offset + 46;
    const nameBytes = bytes.subarray(nameStart, nameStart + nameLen);
    const rawPath = decodeFilename(nameBytes, (flags & 0x0800) !== 0).replace(/\\/g, '/');

    offset = nameStart + nameLen + extraLen + commentLen;

    // Skip directories and macOS metadata files
    if (!rawPath || rawPath.endsWith('/')) continue;
    const normalizedPath = rawPath.replace(/^\/+/, '');
    const slashIdx = normalizedPath.lastIndexOf('/');
    const baseName = slashIdx >= 0 ? normalizedPath.slice(slashIdx + 1) : normalizedPath;
    if (normalizedPath.startsWith('__MACOSX/') || baseName.startsWith('._')) continue;

    if ((flags & 0x0001) !== 0) {
      throw new Error(`Encrypted ZIP entry is not supported: ${baseName}`);
    }

    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('ZIP archive exceeds maximum allowed uncompressed size (100 MB).');
    }

    if (localHeaderOffset + 30 > bytes.byteLength) {
      throw new Error(`Corrupt local header offset for ZIP entry: ${baseName}`);
    }
    if (view.getUint32(localHeaderOffset, true) !== LOCAL_HEADER_SIGNATURE) {
      throw new Error(`Invalid local header signature for ZIP entry: ${baseName}`);
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;

    if (dataEnd > bytes.byteLength) {
      throw new Error(`Truncated ZIP entry data: ${baseName}`);
    }

    const compressedSlice = bytes.subarray(dataStart, dataEnd);
    let entryBytes: Uint8Array;

    if (compressionMethod === 0) {
      entryBytes = compressedSlice.slice();
    } else if (compressionMethod === 8) {
      entryBytes = await inflateRaw(compressedSlice);
    } else {
      // Skip unsupported compression methods gracefully
      continue;
    }

    if (entryBytes.byteLength > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error('ZIP entry exceeds maximum allowed uncompressed size.');
    }

    entries.push({
      path: normalizedPath,
      name: baseName,
      bytes: entryBytes,
    });
  }

  return entries;
}
