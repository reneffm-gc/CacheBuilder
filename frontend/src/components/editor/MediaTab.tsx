import { useRef, useState } from 'react';
import { Image as ImageIcon, Link2, Music, Trash2, Upload } from 'lucide-react';
import { generateId, type GameDefinition, type MediaAsset } from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';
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
    reader.onerror = () => reject(new Error('read error'));
    reader.onload = () => {
      const src = String(reader.result);
      if (file.type === 'image/svg+xml') {
        resolve(src);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('decode error'));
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
    reader.onerror = () => reject(new Error('read error'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export function MediaTab({ game, updateGame }: MediaTabProps) {
  const { t } = useI18n();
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
      const isSvg =
        file.type.toLowerCase() === 'image/svg+xml' ||
        file.name.toLowerCase().endsWith('.svg');
      if ((!isImage && !isAudio) || isSvg) {
        setNotice(t('media.invalidType'));
        return;
      }

      if (gameRepository.uploadMedia) {
        setUploading(true);
        const uploaded = await gameRepository.uploadMedia(game.id, file);
        updateGame((g) => ({ ...g, media: [...g.media, uploaded] }));
        setNotice(t('media.uploaded'));
        return;
      }

      if (isAudio && file.size > AUDIO_WARN_BYTES) {
        setNotice(t('media.audioSizeWarn'));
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
      setNotice(t('media.processError'));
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
      label: urlLabel.trim() || (urlKind === 'image' ? t('common.image') : t('common.audio')),
      url: urlValue.trim(),
    };
    updateGame((g) => ({ ...g, media: [...g.media, asset] }));
    setUrlLabel('');
    setUrlValue('');
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">{t('media.title')}</h2>
        <p className="text-xs text-slate-500">
          {serverUploadAvailable ? t('media.subtitleServer') : t('media.subtitleLocal')}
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
              {serverUploadAvailable ? t('media.dropTitleServer') : t('media.dropTitleLocal')}
            </p>
            <p className="text-xs text-slate-500">{t('media.dropSubtitle')}</p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,audio/*"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {uploading ? t('media.uploading') : t('media.chooseFile')}
          </button>
        </div>

        <form
          onSubmit={handleAddUrl}
          className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Link2 className="h-4 w-4 text-slate-600" /> {t('media.addByUrl')}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={urlKind}
              onChange={(e) => setUrlKind(e.target.value as 'image' | 'audio')}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
            >
              <option value="image">{t('common.image')}</option>
              <option value="audio">{t('common.audio')}</option>
            </select>
            <input
              type="text"
              placeholder={t('common.label')}
              value={urlLabel}
              onChange={(e) => setUrlLabel(e.target.value)}
              className="col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="url"
              placeholder={t('media.urlPlaceholder')}
              value={urlValue}
              onChange={(e) => setUrlValue(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              {t('common.add')}
            </button>
          </div>
        </form>
      </div>

      {game.media.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          {t('media.empty')}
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
                  <img src={asset.url} alt={asset.label} className="h-full w-full object-contain p-1" />
                </div>
              ) : (
                <div className="h-28 bg-slate-900 text-white p-4 flex flex-col justify-center gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <Music className="h-4 w-4 text-emerald-400" /> {t('media.audioFile')}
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
