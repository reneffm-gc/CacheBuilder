import { useRef, useState } from 'react';
import { Image as ImageIcon, Link2, Music, Trash2, Upload } from 'lucide-react';
import { generateId, type GameDefinition, type MediaAsset } from '../../engine/schema';
import { gameRepository } from '../../storage/repository';

interface MediaTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

const MAX_IMAGE_DIM = 800;
const AUDIO_WARN_BYTES = 1.5 * 1024 * 1024;

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    reader.onload = () => {
      const src = String(reader.result);
      if (file.type === 'image/svg+xml') {
        resolve(src);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Bild konnte nicht dekodiert werden.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM) {
          if (width >= height) {
            height = Math.round((height * MAX_IMAGE_DIM) / width);
            width = MAX_IMAGE_DIM;
          } else {
            width = Math.round((width * MAX_IMAGE_DIM) / height);
            height = MAX_IMAGE_DIM;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export function MediaTab({ game, updateGame }: MediaTabProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [urlKind, setUrlKind] = useState<'image' | 'audio'>('image');
  const [urlLabel, setUrlLabel] = useState('');
  const [urlValue, setUrlValue] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const serverUploadAvailable = Boolean(gameRepository.uploadMedia);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setNotice(null);

    try {
      const isImage = file.type.startsWith('image/');
      const isAudio = file.type.startsWith('audio/');
      if (!isImage && !isAudio) {
        setNotice('Bitte wähle eine Bild- oder Audio-Datei aus.');
        return;
      }

      if (gameRepository.uploadMedia) {
        setUploading(true);
        const uploaded = await gameRepository.uploadMedia(game.id, file);
        updateGame((g) => ({ ...g, media: [...g.media, uploaded] }));
        setNotice('Datei erfolgreich auf den Server hochgeladen.');
        return;
      }

      if (isAudio && file.size > AUDIO_WARN_BYTES) {
        setNotice(
          'Hinweis: Diese Audio-Datei ist größer als 1,5 MB. Für große Dateien im Browser-Speicher empfiehlt sich später eine URL (z. B. /storage/... auf cachebuilder.de).'
        );
      }

      const dataUrl = isImage
        ? await compressImageToDataUrl(file)
        : await readFileAsDataUrl(file);

      const asset: MediaAsset = {
        id: generateId('media'),
        kind: isImage ? 'image' : 'audio',
        label: file.name.replace(/\.[^.]+$/, ''),
        url: dataUrl,
        mimeType: file.type,
      };
      updateGame((g) => ({ ...g, media: [...g.media, asset] }));
    } catch {
      setNotice('Die Datei konnte leider nicht verarbeitet oder hochgeladen werden.');
    } finally {
      setUploading(false);
    }
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlValue.trim()) return;
    const asset: MediaAsset = {
      id: generateId('media'),
      kind: urlKind,
      label: urlLabel.trim() || (urlKind === 'image' ? 'Bild' : 'Audio'),
      url: urlValue.trim(),
    };
    updateGame((g) => ({ ...g, media: [...g.media, asset] }));
    setUrlLabel('');
    setUrlValue('');
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">Medien (Bilder &amp; Audio)</h2>
        <p className="text-xs text-slate-500">
          {serverUploadAvailable
            ? 'Dateien werden direkt auf den CacheBuilder-Server hochgeladen (bis 10 MB pro Datei).'
            : 'Lade Bilder (werden automatisch auf max. 800 px komprimiert) oder Audio-Dateien lokal ein – oder binde externe URLs ein.'}
        </p>
      </div>

      {notice && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          {notice}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 flex flex-col items-center justify-center text-center gap-3">
          <Upload className="h-7 w-7 text-emerald-600" />
          <div>
            <p className="text-sm font-semibold text-slate-800">
              {serverUploadAvailable ? 'Datei auf Server hochladen' : 'Datei lokal einbetten'}
            </p>
            <p className="text-xs text-slate-500">
              Bilder (JPG, PNG, WebP, SVG) oder Audio (MP3, WAV, OGG, M4A)
            </p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*,audio/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {uploading ? 'Wird hochgeladen…' : 'Datei auswählen'}
          </button>
        </div>

        <form
          onSubmit={handleAddUrl}
          className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Link2 className="h-4 w-4 text-slate-600" /> Medium per URL hinzufügen
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={urlKind}
              onChange={(e) => setUrlKind(e.target.value as 'image' | 'audio')}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            >
              <option value="image">Bild</option>
              <option value="audio">Audio</option>
            </select>
            <input
              type="text"
              placeholder="Bezeichnung"
              value={urlLabel}
              onChange={(e) => setUrlLabel(e.target.value)}
              className="col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="url"
              placeholder="https://… oder /storage/…"
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Hinzufügen
            </button>
          </div>
        </form>
      </div>

      {game.media.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Noch keine Medien vorhanden.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {game.media.map((asset) => (
            <div
              key={asset.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm"
            >
              {asset.kind === 'image' ? (
                <div className="h-40 bg-slate-100 flex items-center justify-center overflow-hidden">
                  <img src={asset.url} alt={asset.label} className="h-full w-full object-cover" />
                </div>
              ) : (
                <div className="h-28 bg-slate-900 text-white p-4 flex flex-col justify-center gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <Music className="h-4 w-4 text-emerald-400" /> Audio-Datei
                  </div>
                  <audio controls src={asset.url} className="w-full h-8" />
                </div>
              )}
              <div className="p-3 flex items-center gap-2">
                <span className="text-slate-400">
                  {asset.kind === 'image' ? (
                    <ImageIcon className="h-4 w-4" />
                  ) : (
                    <Music className="h-4 w-4" />
                  )}
                </span>
                <input
                  type="text"
                  value={asset.label}
                  onChange={(e) =>
                    updateGame((g) => ({
                      ...g,
                      media: g.media.map((m) =>
                        m.id === asset.id ? { ...m, label: e.target.value } : m
                      ),
                    }))
                  }
                  className="flex-1 min-w-0 rounded border border-slate-200 px-2 py-1 text-xs font-medium"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateGame((g) => ({
                      ...g,
                      media: g.media.filter((m) => m.id !== asset.id),
                    }))
                  }
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
