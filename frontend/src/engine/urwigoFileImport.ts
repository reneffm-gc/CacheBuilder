import type { GameDefinition, MediaAsset } from './schema';
import {
  convertUrwigoXml,
  type UrwigoImportReport,
  type UrwigoMediaRef,
} from './urwigoImporter';
import { readZipEntries, type ZipEntry } from './zipReader';

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

const AUDIO_EXT_TO_MIME: Record<string, string> = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
};

function getExt(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 ? filename.slice(dot + 1).toLowerCase() : '';
}

function getBaseName(rawPath: string): string {
  const norm = rawPath.replace(/\\/g, '/');
  const slash = norm.lastIndexOf('/');
  return slash >= 0 ? norm.slice(slash + 1) : norm;
}

function isZipMagic(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function compressImageBytes(
  bytes: Uint8Array,
  mimeType: string,
  maxDim: number,
  quality: number,
  forceOnlyIfLargeBytes = 0
): Promise<{ bytes: Uint8Array; mimeType: string; ext: string }> {
  const origExt = getExt(mimeType.replace('image/', '.')) || (mimeType === 'image/jpeg' ? 'jpg' : 'png');
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return { bytes, mimeType, ext: origExt };
  }

  let bitmap: ImageBitmap | null = null;
  try {
    const blob = new Blob([toArrayBuffer(bytes)], { type: mimeType });
    bitmap = await createImageBitmap(blob);
    const longest = Math.max(bitmap.width, bitmap.height);

    if (
      forceOnlyIfLargeBytes > 0 &&
      bytes.byteLength <= forceOnlyIfLargeBytes &&
      longest <= maxDim
    ) {
      return { bytes, mimeType, ext: origExt };
    }

    const scale = longest > maxDim ? maxDim / longest : 1;
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { bytes, mimeType, ext: origExt };
    }

    // Solid white background so transparent PNGs do not turn black in JPEG
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);

    const outBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality)
    );
    if (!outBlob) {
      return { bytes, mimeType, ext: origExt };
    }

    const outBytes = new Uint8Array(await outBlob.arrayBuffer());
    return { bytes: outBytes, mimeType: 'image/jpeg', ext: 'jpg' };
  } catch {
    return { bytes, mimeType, ext: origExt };
  } finally {
    bitmap?.close();
  }
}

function remapGameMediaIds(game: GameDefinition, idMap: Map<string, string>): GameDefinition {
  const mapId = (id?: string) => (id ? idMap.get(id) : undefined);

  return {
    ...game,
    zones: game.zones.map((z) => ({ ...z, mediaId: mapId(z.mediaId) })),
    items: game.items.map((i) => ({ ...i, mediaId: mapId(i.mediaId) })),
    characters: game.characters.map((c) => ({ ...c, mediaId: mapId(c.mediaId) })),
    inputs: game.inputs.map((inp) => ({ ...inp, mediaId: mapId(inp.mediaId) })),
    dialogs: game.dialogs.map((d) => ({
      ...d,
      nodes: d.nodes.map((n) => ({ ...n, mediaId: mapId(n.mediaId) })),
    })),
    rules: game.rules.map((r) => ({
      ...r,
      actions: r.actions
        .map((act) => {
          if (act.type === 'showMessage') {
            return { ...act, mediaId: mapId(act.mediaId) };
          }
          if (act.type === 'playAudio') {
            const nextId = mapId(act.mediaId);
            return nextId ? { ...act, mediaId: nextId } : null;
          }
          return act;
        })
        .filter((a): a is NonNullable<typeof a> => a !== null),
    })),
  };
}

export interface UrwigoUploadOptions {
  saveGame: (game: GameDefinition) => Promise<GameDefinition>;
  uploadMedia?: (gameId: string, file: File) => Promise<MediaAsset>;
  onProgress?: (step: string) => void;
}

export async function importUrwigoUpload(
  file: File,
  opts: UrwigoUploadOptions
): Promise<{ game: GameDefinition; report: UrwigoImportReport }> {
  const buffer = await file.arrayBuffer();
  const rawBytes = new Uint8Array(buffer);
  const lowerName = file.name.toLowerCase();
  const treatAsZip = lowerName.endsWith('.zip') || isZipMagic(rawBytes);

  let xmlText = '';
  const zipByPath = new Map<string, ZipEntry>();
  const zipByName = new Map<string, ZipEntry>();
  const extraWarnings: string[] = [];

  if (treatAsZip) {
    opts.onProgress?.('ZIP-Archiv wird entpackt…');
    const entries = await readZipEntries(rawBytes);
    const urwigoEntries = entries.filter((e) => e.name.toLowerCase().endsWith('.urwigo'));
    if (urwigoEntries.length === 0) {
      throw new Error('NO_URWIGO_IN_ZIP');
    }
    if (urwigoEntries.length > 1) {
      extraWarnings.push(
        `Im ZIP wurden ${urwigoEntries.length} .urwigo-Dateien gefunden. Es wurde „${urwigoEntries[0].name}“ importiert.`
      );
    }
    const chosen = urwigoEntries[0];
    xmlText = new TextDecoder('utf-8').decode(chosen.bytes);

    for (const entry of entries) {
      if (entry === chosen) continue;
      zipByPath.set(entry.path.toLowerCase(), entry);
      if (!zipByName.has(entry.name.toLowerCase())) {
        zipByName.set(entry.name.toLowerCase(), entry);
      }
    }
  } else {
    xmlText = new TextDecoder('utf-8').decode(rawBytes);
  }

  opts.onProgress?.('Urwigo-Projekt wird analysiert…');
  const { game: converted, mediaRefs, report } = convertUrwigoXml(xmlText);
  report.warnings.push(...extraWarnings);

  // Match referenced media files against ZIP contents
  const matched: Array<{ ref: UrwigoMediaRef; entry: ZipEntry; mimeType: string }> = [];
  const missingMedia: string[] = [];

  for (const ref of mediaRefs) {
    const ext = getExt(ref.filename);
    if (ext === 'svg') {
      report.warnings.push(
        `SVG-Datei „${ref.filename}“ wurde aus Sicherheitsgründen übersprungen.`
      );
      missingMedia.push(ref.filename);
      continue;
    }

    const normPath = ref.filename.replace(/\\/g, '/').toLowerCase();
    const baseName = getBaseName(ref.filename).toLowerCase();
    const entry = treatAsZip ? zipByPath.get(normPath) ?? zipByName.get(baseName) : undefined;

    if (!entry) {
      missingMedia.push(ref.filename);
      continue;
    }

    const mimeType =
      IMAGE_EXT_TO_MIME[ext] ??
      AUDIO_EXT_TO_MIME[ext] ??
      (ref.kind === 'audio' ? 'audio/mpeg' : 'image/jpeg');

    if (ref.kind === 'image' && !IMAGE_EXT_TO_MIME[ext]) {
      report.warnings.push(
        `Bildformat „.${ext}“ (${ref.filename}) wird nicht unterstützt und wurde übersprungen.`
      );
      missingMedia.push(ref.filename);
      continue;
    }
    if (ref.kind === 'audio' && !AUDIO_EXT_TO_MIME[ext]) {
      report.warnings.push(
        `Audioformat „.${ext}“ (${ref.filename}) wird nicht unterstützt und wurde übersprungen.`
      );
      missingMedia.push(ref.filename);
      continue;
    }

    matched.push({ ref, entry, mimeType });
  }

  report.missingMedia = missingMedia;

  // API mode: save draft first, then upload media via /media endpoint and remap IDs
  if (opts.uploadMedia) {
    opts.onProgress?.('Spiel-Entwurf wird angelegt…');
    const draftWithoutMedia = remapGameMediaIds(converted, new Map());
    const savedDraft = await opts.saveGame(draftWithoutMedia);

    const idMap = new Map<string, string>();
    const uploadedAssets: MediaAsset[] = [];

    for (let i = 0; i < matched.length; i++) {
      const { ref, entry, mimeType } = matched[i];
      opts.onProgress?.(`Medien hochladen (${i + 1}/${matched.length}): ${ref.label}…`);

      try {
        let uploadBytes = entry.bytes;
        let uploadMime = mimeType;
        let uploadExt = getExt(entry.name) || (ref.kind === 'audio' ? 'mp3' : 'jpg');

        if (ref.kind === 'image') {
          const compressed = await compressImageBytes(
            entry.bytes,
            mimeType,
            1280,
            0.82,
            1.5 * 1024 * 1024
          );
          uploadBytes = compressed.bytes;
          uploadMime = compressed.mimeType;
          uploadExt = compressed.ext;
        }

        const safeBase = ref.label.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || `media_${i + 1}`;
        const uploadFile = new File([toArrayBuffer(uploadBytes)], `${safeBase}.${uploadExt}`, {
          type: uploadMime,
        });
        const asset = await opts.uploadMedia(savedDraft.id, uploadFile);
        const finalAsset: MediaAsset = { ...asset, label: ref.label || asset.label };
        uploadedAssets.push(finalAsset);
        idMap.set(ref.placeholderId, finalAsset.id);
      } catch {
        report.warnings.push(`Upload fehlgeschlagen für „${ref.filename}“.`);
        if (!report.missingMedia.includes(ref.filename)) {
          report.missingMedia.push(ref.filename);
        }
      }
    }

    report.mediaImportedCount = uploadedAssets.length;
    const remapped = remapGameMediaIds(converted, idMap);
    const finalPayload: GameDefinition = {
      ...remapped,
      id: savedDraft.id,
      slug: savedDraft.slug,
      ownerId: savedDraft.ownerId,
      status: 'draft',
      media: uploadedAssets,
    };

    opts.onProgress?.('Spiel wird final gespeichert…');
    const finalGame = await opts.saveGame(finalPayload);
    return { game: finalGame, report };
  }

  // Local mode: embed compressed data URLs directly inside game.media
  const localAssets: MediaAsset[] = [];
  const idMap = new Map<string, string>();

  for (let i = 0; i < matched.length; i++) {
    const { ref, entry, mimeType } = matched[i];
    opts.onProgress?.(`Medien verarbeiten (${i + 1}/${matched.length}): ${ref.label}…`);

    if (ref.kind === 'audio') {
      if (entry.bytes.byteLength > 1.5 * 1024 * 1024) {
        report.warnings.push(
          `Audiodatei „${ref.filename}“ ist im lokalen Modus zu groß (> 1,5 MB) und wurde übersprungen.`
        );
        if (!report.missingMedia.includes(ref.filename)) {
          report.missingMedia.push(ref.filename);
        }
        continue;
      }
      localAssets.push({
        id: ref.placeholderId,
        kind: 'audio',
        label: ref.label,
        url: `data:${mimeType};base64,${bytesToBase64(entry.bytes)}`,
        mimeType,
      });
      idMap.set(ref.placeholderId, ref.placeholderId);
    } else {
      const compressed = await compressImageBytes(entry.bytes, mimeType, 720, 0.72);
      localAssets.push({
        id: ref.placeholderId,
        kind: 'image',
        label: ref.label,
        url: `data:${compressed.mimeType};base64,${bytesToBase64(compressed.bytes)}`,
        mimeType: compressed.mimeType,
      });
      idMap.set(ref.placeholderId, ref.placeholderId);
    }
  }

  report.mediaImportedCount = localAssets.length;
  const finalPayload: GameDefinition = {
    ...remapGameMediaIds(converted, idMap),
    media: localAssets,
  };

  opts.onProgress?.('Spiel wird gespeichert…');
  const finalGame = await opts.saveGame(finalPayload);
  return { game: finalGame, report };
}
