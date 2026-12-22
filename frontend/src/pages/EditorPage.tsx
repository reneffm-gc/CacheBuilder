import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Backpack,
  CheckCircle2,
  CheckSquare,
  Clock,
  Code2,
  Crosshair,
  Download,
  FileText,
  Gamepad2,
  GitBranch,
  Globe,
  Image as ImageIcon,
  Languages,
  MapPin,
  MessageSquare,
  Move,
  Play,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  Settings2,
  Share2,
  Trash2,
  Undo2,
  Users,
  Variable,
  Workflow,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Layout } from '../components/Layout';
import { MapCanvas } from '../components/MapCanvas';
import { QrCodeDisplay } from '../components/QrCodeDisplay';
import { ReviewerDocModal } from '../components/ReviewerDocModal';
import { ShareGameModal } from '../components/ShareGameModal';
import { CharactersTab } from '../components/editor/CharactersTab';
import { FlowchartTab } from '../components/editor/FlowchartTab';
import { InputsTab } from '../components/editor/InputsTab';
import { ItemsTab } from '../components/editor/ItemsTab';
import { LuaTab } from '../components/editor/LuaTab';
import { MediaTab } from '../components/editor/MediaTab';
import { MinigamesTab } from '../components/editor/MinigamesTab';
import { RulesTab } from '../components/editor/RulesTab';
import { SimulatorTab } from '../components/editor/SimulatorTab';
import { TimersTab } from '../components/editor/TimersTab';
import { TranslationsTab } from '../components/editor/TranslationsTab';
import {
  formatGcCoordinates,
  getZoneCenter,
  insertPolygonVertex,
  moveZoneToCenter,
  parseCoordinates,
  removePolygonVertex,
  updatePolygonVertex,
} from '../engine/geo';
import { usePageSeo } from '../hooks/usePageSeo';
import {
  generateId,
  generateQrCodeValue,
  normalizeGameDefinition,
  slugifyTitle,
  type GameDefinition,
  type GameTask,
  type LatLng,
  type QrCodeDef,
  type TaskStatus,
  type VariableDef,
  type VariableType,
  type VariableValue,
  type Zone,
} from '../engine/schema';
import { useI18n } from '../i18n/I18nContext';
import { gameRepository } from '../storage/repository';

type EditorTab =
  | 'overview'
  | 'zones'
  | 'items'
  | 'characters'
  | 'tasks'
  | 'inputs'
  | 'minigames'
  | 'qrcodes'
  | 'timers'
  | 'variables'
  | 'media'
  | 'lua'
  | 'rules'
  | 'flowchart'
  | 'translations'
  | 'simulator';

const ZONE_COLORS = ['#059669', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const { locale, t } = useI18n();
  const [game, setGame] = useState<GameDefinition | null>(null);

  usePageSeo({
    title: game ? `${game.meta.title} – ${t('seo.editorTitle')}` : t('seo.editorTitle'),
    description: t('seo.homeDescription'),
    canonicalPath: id ? `/editor/${id}` : '/editor',
    robots: 'noindex, nofollow',
  });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<EditorTab>('overview');
  const [dirty, setDirty] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showReviewerModal, setShowReviewerModal] = useState(false);

  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [zoneDrawMode, setZoneDrawMode] = useState<'none' | 'circle' | 'polygon' | 'move'>('none');
  const [draftPolygonPoints, setDraftPolygonPoints] = useState<LatLng[]>([]);
  const [zoneLatInput, setZoneLatInput] = useState('');
  const [zoneLngInput, setZoneLngInput] = useState('');
  const [zoneCoordPaste, setZoneCoordPaste] = useState('');
  const [zoneCoordError, setZoneCoordError] = useState<string | null>(null);
  const [zonePanTarget, setZonePanTarget] = useState<{ pos: LatLng; seq: number } | null>(null);

  const taskStatusLabels: Record<TaskStatus, string> = {
    inactive: t('taskStatus.inactive'),
    active: t('taskStatus.active'),
    completed: t('taskStatus.completed'),
    failed: t('taskStatus.failed'),
  };

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    gameRepository.getGame(id).then((loaded) => {
      const normalized = loaded ? normalizeGameDefinition(loaded) : null;
      setGame(normalized);
      if (normalized?.zones[0]) {
        setSelectedZoneId(normalized.zones[0].id);
      }
      setLoading(false);
    });
  }, [id]);

  const updateGame = (updater: (prev: GameDefinition) => GameDefinition) => {
    setGame((prev) => {
      if (!prev) return prev;
      setDirty(true);
      return updater(prev);
    });
  };

  const handleSave = async () => {
    if (!game) return;
    const saved = await gameRepository.saveGame(game);
    setGame(normalizeGameDefinition(saved));
    setDirty(false);
    setSaveNotice(t('common.saved'));
    window.setTimeout(() => setSaveNotice(null), 2200);
  };

  const handleExport = () => {
    if (!game) return;
    const blob = new Blob([JSON.stringify(game, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${game.slug || game.id}.cachebuilder.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedZone = useMemo(
    () => game?.zones.find((z) => z.id === selectedZoneId) ?? null,
    [game, selectedZoneId]
  );

  const selectedZoneCenter = useMemo(
    () => (selectedZone ? getZoneCenter(selectedZone) : null),
    [selectedZone]
  );

  useEffect(() => {
    setZoneCoordError(null);
    if (!selectedZoneId && zoneDrawMode === 'move') {
      setZoneDrawMode('none');
    }
  }, [selectedZoneId, zoneDrawMode]);

  useEffect(() => {
    if (!selectedZoneCenter) {
      setZoneLatInput('');
      setZoneLngInput('');
      return;
    }
    setZoneLatInput((prev) => {
      const parsed = Number(prev.trim().replace(',', '.'));
      if (prev.trim() !== '' && Number.isFinite(parsed) && Math.abs(parsed - selectedZoneCenter.lat) < 1e-9) {
        return prev;
      }
      return selectedZoneCenter.lat.toFixed(6);
    });
    setZoneLngInput((prev) => {
      const parsed = Number(prev.trim().replace(',', '.'));
      if (prev.trim() !== '' && Number.isFinite(parsed) && Math.abs(parsed - selectedZoneCenter.lng) < 1e-9) {
        return prev;
      }
      return selectedZoneCenter.lng.toFixed(6);
    });
  }, [selectedZoneId, selectedZoneCenter?.lat, selectedZoneCenter?.lng]);

  const panZoneMapTo = (pos: LatLng) => {
    setZonePanTarget((prev) => ({ pos, seq: (prev?.seq ?? 0) + 1 }));
  };

  const handleZoneMove = (zoneId: string, newCenter: LatLng) => {
    updateGame((g) => ({
      ...g,
      zones: g.zones.map((z) => (z.id === zoneId ? moveZoneToCenter(z, newCenter) : z)),
    }));
  };

  const handleZoneVertexMove = (zoneId: string, vertexIndex: number, pos: LatLng) => {
    updateGame((g) => ({
      ...g,
      zones: g.zones.map((z) =>
        z.id === zoneId ? updatePolygonVertex(z, vertexIndex, pos) : z
      ),
    }));
  };

  const handleZoneVertexInsert = (zoneId: string, afterIndex: number, pos: LatLng) => {
    updateGame((g) => ({
      ...g,
      zones: g.zones.map((z) =>
        z.id === zoneId ? insertPolygonVertex(z, afterIndex, pos) : z
      ),
    }));
  };

  const handleZoneVertexDelete = (zoneId: string, vertexIndex: number) => {
    updateGame((g) => ({
      ...g,
      zones: g.zones.map((z) =>
        z.id === zoneId ? removePolygonVertex(z, vertexIndex) : z
      ),
    }));
  };

  const handleApplyCoordPaste = () => {
    if (!selectedZone) return;
    const parsed = parseCoordinates(zoneCoordPaste);
    if (!parsed) {
      setZoneCoordError(t('editor.zones.coordParseError'));
      return;
    }
    handleZoneMove(selectedZone.id, parsed);
    panZoneMapTo(parsed);
    setZoneCoordPaste('');
    setZoneCoordError(null);
  };

  const handleZoneMapClick = (pos: LatLng) => {
    if (!game) return;
    if (zoneDrawMode === 'move' && selectedZone) {
      handleZoneMove(selectedZone.id, pos);
      setZoneDrawMode('none');
      return;
    }
    if (zoneDrawMode === 'circle') {
      const newZone: Zone = {
        id: generateId('zone'),
        name: `${t('common.zone')} ${game.zones.length + 1}`,
        description: '',
        shape: { type: 'circle', center: pos, radiusMeters: 30 },
        active: true,
        visible: true,
        showOnMap: true,
        color: ZONE_COLORS[game.zones.length % ZONE_COLORS.length],
      };
      updateGame((g) => ({ ...g, zones: [...g.zones, newZone] }));
      setSelectedZoneId(newZone.id);
      setZoneDrawMode('none');
      return;
    }
    if (zoneDrawMode === 'polygon') {
      setDraftPolygonPoints((pts) => [...pts, pos]);
    }
  };

  const finalizePolygon = () => {
    if (!game || draftPolygonPoints.length < 3) return;
    const newZone: Zone = {
      id: generateId('zone'),
      name: `Polygon ${game.zones.length + 1}`,
      description: '',
      shape: { type: 'polygon', points: draftPolygonPoints },
      active: true,
      visible: true,
      showOnMap: true,
      color: ZONE_COLORS[game.zones.length % ZONE_COLORS.length],
    };
    updateGame((g) => ({ ...g, zones: [...g.zones, newZone] }));
    setSelectedZoneId(newZone.id);
    setDraftPolygonPoints([]);
    setZoneDrawMode('none');
  };

  const handlePrintAllQrCodes = async () => {
    if (!game || game.qrCodes.length === 0) return;
    const entries = await Promise.all(
      game.qrCodes.map(async (qr) => ({
        qr,
        dataUrl: await QRCode.toDataURL(qr.code || ' ', { width: 240, margin: 2 }),
      }))
    );
    const win = window.open('', '_blank', 'width=820,height=900');
    if (!win) return;
    const safeTitle = game.meta.title.replace(/</g, '&lt;');
    const sheetTitle = t('editor.qr.printSheetTitle');
    const cardsHtml = entries
      .map(
        ({ qr, dataUrl }) => `
      <div class="card">
        <div class="game">${safeTitle}</div>
        <h3>${qr.label.replace(/</g, '&lt;')}</h3>
        <img src="${dataUrl}" alt="${qr.label.replace(/"/g, '&quot;')}" />
        <div class="code">${qr.code.replace(/</g, '&lt;')}</div>
        ${qr.description ? `<p>${qr.description.replace(/</g, '&lt;')}</p>` : ''}
      </div>`
      )
      .join('');
    win.document.write(`<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8" /><title>${sheetTitle} – ${safeTitle}</title>
<style>
  body { font-family: system-ui, sans-serif; padding: 20px; color: #0f172a; }
  h1 { font-size: 20px; margin-bottom: 16px; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; }
  .card { border: 2px dashed #64748b; border-radius: 12px; padding: 16px; text-align: center; break-inside: avoid; }
  .game { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #475569; }
  .card h3 { margin: 6px 0; font-size: 15px; }
  img { width: 170px; height: 170px; display: block; margin: 8px auto; }
  .code { font-family: monospace; font-weight: 700; font-size: 15px; background: #f1f5f9; padding: 4px 10px; border-radius: 6px; display: inline-block; }
  p { font-size: 12px; color: #334155; margin: 8px 0 0; }
</style></head>
<body>
  <h1>${sheetTitle}: ${safeTitle}</h1>
  <div class="grid">${cardsHtml}</div>
  <script>window.onload = function() { window.print(); };</script>
</body></html>`);
    win.document.close();
  };

  if (loading) {
    return (
      <Layout title={t('editor.title')}>
        <div className="py-12 text-center text-sm text-slate-500">{t('common.gameLoading')}</div>
      </Layout>
    );
  }

  if (!game) {
    return (
      <Layout title={t('common.gameNotFound')}>
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">{t('common.gameLoadError')}</p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" /> {t('common.backToOverview')}
          </Link>
        </div>
      </Layout>
    );
  }

  const luaCount =
    (game.luaScript?.trim() ? 1 : 0) +
    game.rules.reduce(
      (acc, r) =>
        acc +
        r.conditions.filter((c) => c.type === 'luaCondition').length +
        r.actions.filter((a) => a.type === 'runLua').length,
      0
    );

  const tabs: Array<{ id: EditorTab; label: string; icon: typeof MapPin; count?: number }> = [
    { id: 'overview', label: t('editor.tab.overview'), icon: Settings2 },
    { id: 'zones', label: t('editor.tab.zones'), icon: MapPin, count: game.zones.length },
    { id: 'items', label: t('editor.tab.items'), icon: Backpack, count: game.items.length },
    {
      id: 'characters',
      label: t('editor.tab.characters'),
      icon: Users,
      count: game.characters.length,
    },
    { id: 'tasks', label: t('editor.tab.tasks'), icon: CheckSquare, count: game.tasks.length },
    {
      id: 'inputs',
      label: t('editor.tab.inputs'),
      icon: MessageSquare,
      count: game.inputs.length + game.dialogs.length,
    },
    {
      id: 'minigames',
      label: t('editor.tab.minigames'),
      icon: Gamepad2,
      count: game.minigames.length,
    },
    { id: 'qrcodes', label: t('editor.tab.qrcodes'), icon: QrCode, count: game.qrCodes.length },
    { id: 'timers', label: t('editor.tab.timers'), icon: Clock, count: game.timers.length },
    {
      id: 'variables',
      label: t('editor.tab.variables'),
      icon: Variable,
      count: game.variables.length,
    },
    { id: 'media', label: t('editor.tab.media'), icon: ImageIcon, count: game.media.length },
    {
      id: 'lua',
      label: t('editor.tab.lua'),
      icon: Code2,
      count: luaCount > 0 ? luaCount : undefined,
    },
    { id: 'rules', label: t('editor.tab.rules'), icon: Workflow, count: game.rules.length },
    { id: 'flowchart', label: t('editor.tab.flowchart'), icon: GitBranch },
    { id: 'translations', label: t('editor.tab.translations'), icon: Languages },
    { id: 'simulator', label: t('editor.tab.simulator'), icon: Play },
  ];

  const handleToggleStatus = async () => {
    if (!game) return;
    const nextStatus = (game.status ?? 'draft') === 'published' ? 'draft' : 'published';
    const nextGame: GameDefinition = { ...game, status: nextStatus };
    setGame(nextGame);
    const saved = await gameRepository.saveGame(nextGame);
    setGame(normalizeGameDefinition(saved));
    setDirty(false);
    setSaveNotice(nextStatus === 'published' ? t('common.published') : t('editor.savedAsDraft'));
    window.setTimeout(() => setSaveNotice(null), 2400);
  };

  return (
    <Layout
      title={game.meta.title}
      subtitle={dirty ? t('editor.unsaved') : saveNotice || t('common.saved')}
      actions={
        <>
          <Link
            to="/"
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" /> {t('common.overview')}
          </Link>
          <button
            type="button"
            onClick={() => void handleToggleStatus()}
            title={t('editor.toggleStatusTooltip')}
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
              (game.status ?? 'draft') === 'published'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            {(game.status ?? 'draft') === 'published' ? t('common.published') : t('common.draft')}
          </button>
          <button
            type="button"
            onClick={() => setShowReviewerModal(true)}
            title={t('editor.reviewerDocTooltip')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-4 w-4" />
            <span className="hidden lg:inline">{t('editor.reviewerDoc')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            title={t('editor.shareTooltip')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Share2 className="h-4 w-4" />
            <span className="hidden sm:inline">{t('editor.share')}</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            title={t('common.exportJson')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            <span className="hidden md:inline">{t('common.export')}</span>
          </button>
          <Link
            to={`/play/${game.id}`}
            onClick={async () => {
              if (dirty) await handleSave();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
          >
            <Play className="h-4 w-4" />
            <span className="hidden sm:inline">{t('editor.player')}</span>
          </Link>
          <button
            type="button"
            onClick={handleSave}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-white transition-colors ${
              dirty ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-700 hover:bg-slate-800'
            }`}
          >
            {saveNotice ? <CheckCircle2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            <span>{saveNotice || t('common.save')}</span>
          </button>
        </>
      }
    >
      <nav className="mb-6 flex gap-1.5 overflow-x-auto pb-1">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium transition-colors ${
                active
                  ? item.id === 'simulator'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
              {item.count !== undefined && (
                <span
                  className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">{t('editor.overview.basicData')}</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t('editor.overview.gameTitle')}
              </label>
              <input
                type="text"
                value={game.meta.title}
                onChange={(e) => {
                  const title = e.target.value;
                  updateGame((g) => ({
                    ...g,
                    slug: slugifyTitle(title),
                    meta: { ...g.meta, title },
                  }));
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t('common.description')}
              </label>
              <textarea
                rows={4}
                value={game.meta.description}
                onChange={(e) =>
                  updateGame((g) => ({ ...g, meta: { ...g.meta, description: e.target.value } }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('editor.overview.author')}
                </label>
                <input
                  type="text"
                  value={game.meta.author}
                  onChange={(e) =>
                    updateGame((g) => ({ ...g, meta: { ...g.meta, author: e.target.value } }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('editor.overview.difficulty')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  step={0.5}
                  value={game.meta.difficulty}
                  onChange={(e) =>
                    updateGame((g) => ({
                      ...g,
                      meta: { ...g.meta, difficulty: Number(e.target.value) || 1 },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('editor.overview.terrain')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  step={0.5}
                  value={game.meta.terrain}
                  onChange={(e) =>
                    updateGame((g) => ({
                      ...g,
                      meta: { ...g.meta, terrain: Number(e.target.value) || 1 },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('editor.overview.slug')}
                </label>
                <input
                  type="text"
                  value={game.slug}
                  onChange={(e) =>
                    updateGame((g) => ({ ...g, slug: slugifyTitle(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('common.status')}
                </label>
                <select
                  value={game.status ?? 'draft'}
                  onChange={(e) =>
                    updateGame((g) => ({
                      ...g,
                      status: e.target.value as 'draft' | 'published',
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="draft">{t('editor.overview.statusDraft')}</option>
                  <option value="published">{t('editor.overview.statusPublished')}</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t('editor.overview.finalCoords')}
              </label>
              <input
                type="text"
                placeholder={t('editor.overview.finalCoordsPlaceholder')}
                value={game.meta.defaultFinalCoordinates || ''}
                onChange={(e) =>
                  updateGame((g) => ({
                    ...g,
                    meta: { ...g.meta, defaultFinalCoordinates: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t('editor.overview.finishMessage')}
              </label>
              <textarea
                rows={2}
                value={game.meta.defaultFinishMessage || ''}
                onChange={(e) =>
                  updateGame((g) => ({
                    ...g,
                    meta: { ...g.meta, defaultFinishMessage: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={game.meta.playAnywhere}
                onChange={(e) =>
                  updateGame((g) => ({
                    ...g,
                    meta: { ...g.meta, playAnywhere: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-emerald-600"
              />
              <span>
                <strong>{t('editor.overview.playAnywhere')}</strong>{' '}
                {t('editor.overview.playAnywhereHint')}
              </span>
            </label>
            <label className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={game.meta.completionCodeEnabled !== false}
                onChange={(e) =>
                  updateGame((g) => ({
                    ...g,
                    meta: { ...g.meta, completionCodeEnabled: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-emerald-600"
              />
              <span>
                <strong>{t('editor.overview.completionCodeEnabled')}</strong>{' '}
                {t('editor.overview.completionCodeHint')}
              </span>
            </label>
            <label className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(game.meta.allowPlayerSimulation)}
                onChange={(e) =>
                  updateGame((g) => ({
                    ...g,
                    meta: { ...g.meta, allowPlayerSimulation: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-emerald-600"
              />
              <span>
                <strong>{t('editor.overview.allowPlayerSimulation')}</strong>{' '}
                {t('editor.overview.allowPlayerSimulationHint')}
              </span>
            </label>
            <label className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={game.meta.allowSaveTransfer !== false}
                onChange={(e) =>
                  updateGame((g) => ({
                    ...g,
                    meta: { ...g.meta, allowSaveTransfer: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-emerald-600"
              />
              <span>
                <strong>{t('editor.overview.allowSaveTransfer')}</strong>{' '}
                {t('editor.overview.allowSaveTransferHint')}
              </span>
            </label>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {t('editor.overview.startPoint')}
              </h2>
              <p className="text-xs text-slate-500">{t('editor.overview.startPointHint')}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('editor.overview.lat')}
                </label>
                <input
                  type="number"
                  step="0.00001"
                  value={game.meta.startLocation.lat}
                  onChange={(e) =>
                    updateGame((g) => ({
                      ...g,
                      meta: {
                        ...g.meta,
                        startLocation: {
                          ...g.meta.startLocation,
                          lat: Number(e.target.value),
                        },
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t('editor.overview.lng')}
                </label>
                <input
                  type="number"
                  step="0.00001"
                  value={game.meta.startLocation.lng}
                  onChange={(e) =>
                    updateGame((g) => ({
                      ...g,
                      meta: {
                        ...g.meta,
                        startLocation: {
                          ...g.meta.startLocation,
                          lng: Number(e.target.value),
                        },
                      },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <MapCanvas
              center={game.meta.startLocation}
              zoom={15}
              zones={game.zones}
              showHiddenZones
              startLocation={game.meta.startLocation}
              onMapClick={(pos) =>
                updateGame((g) => ({
                  ...g,
                  meta: { ...g.meta, startLocation: pos },
                }))
              }
              className="h-[340px] w-full rounded-xl border border-slate-200 cursor-crosshair"
            />
          </section>
        </div>
      )}

      {tab === 'zones' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-bold text-slate-900">
                  {t('editor.zones.title')} ({game.zones.length})
                </h2>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDraftPolygonPoints([]);
                      setZoneDrawMode(zoneDrawMode === 'circle' ? 'none' : 'circle');
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      zoneDrawMode === 'circle'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {t('editor.zones.addCircle')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftPolygonPoints([]);
                      setZoneDrawMode(zoneDrawMode === 'polygon' ? 'none' : 'polygon');
                    }}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      zoneDrawMode === 'polygon'
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {t('editor.zones.addPolygon')}
                  </button>
                </div>
              </div>

              {zoneDrawMode === 'circle' && (
                <div className="mb-3 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                  {t('editor.zones.circleHint')}
                </div>
              )}

              {zoneDrawMode === 'move' && selectedZone && (
                <div className="mb-3 flex items-center justify-between gap-2 rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-xs text-blue-900">
                  <span>{t('editor.zones.moveHint', { name: selectedZone.name })}</span>
                  <button
                    type="button"
                    onClick={() => setZoneDrawMode('none')}
                    className="shrink-0 rounded-md px-2 py-0.5 font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              )}

              {zoneDrawMode === 'polygon' && (
                <div className="mb-3 space-y-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs text-amber-900">
                  <p>
                    {t('editor.zones.polygonHint')} <strong>{draftPolygonPoints.length}</strong>).
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={draftPolygonPoints.length < 3}
                      onClick={finalizePolygon}
                      className="rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white disabled:opacity-40"
                    >
                      {t('editor.zones.polygonFinish')}
                    </button>
                    <button
                      type="button"
                      disabled={draftPolygonPoints.length === 0}
                      onClick={() => setDraftPolygonPoints((pts) => pts.slice(0, -1))}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-amber-900 disabled:opacity-40"
                    >
                      <Undo2 className="h-3 w-3" /> {t('common.back')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftPolygonPoints([]);
                        setZoneDrawMode('none');
                      }}
                      className="rounded-md px-2 py-1 text-amber-800 hover:underline"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {game.zones.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    {t('editor.zones.empty')}
                  </p>
                ) : (
                  game.zones.map((zone) => (
                    <button
                      key={zone.id}
                      type="button"
                      onClick={() => setSelectedZoneId(zone.id)}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors ${
                        selectedZoneId === zone.id
                          ? 'border-emerald-500 bg-emerald-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-3 w-3 rounded-full shrink-0"
                          style={{ backgroundColor: zone.color || '#059669' }}
                        />
                        <span className="truncate font-medium text-slate-800">{zone.name}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-slate-500">
                        {zone.shape.type === 'circle'
                          ? t('editor.zones.circleLabel', { radius: zone.shape.radiusMeters })
                          : t('editor.zones.polygonLabel', { count: zone.shape.points.length })}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {selectedZone && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    {t('editor.zones.editTitle')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      updateGame((g) => ({
                        ...g,
                        zones: g.zones.filter((z) => z.id !== selectedZone.id),
                      }));
                      setSelectedZoneId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> {t('common.delete')}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('common.name')}
                  </label>
                  <input
                    type="text"
                    value={selectedZone.name}
                    onChange={(e) =>
                      updateGame((g) => ({
                        ...g,
                        zones: g.zones.map((z) =>
                          z.id === selectedZone.id ? { ...z, name: e.target.value } : z
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {t('common.description')}
                  </label>
                  <textarea
                    rows={2}
                    value={selectedZone.description}
                    onChange={(e) =>
                      updateGame((g) => ({
                        ...g,
                        zones: g.zones.map((z) =>
                          z.id === selectedZone.id ? { ...z, description: e.target.value } : z
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>

                {selectedZoneCenter && (
                  <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        {t('editor.zones.positionTitle')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDraftPolygonPoints([]);
                            setZoneDrawMode(zoneDrawMode === 'move' ? 'none' : 'move');
                          }}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                            zoneDrawMode === 'move'
                              ? 'bg-blue-600 text-white'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <Move className="h-3 w-3" />
                          {zoneDrawMode === 'move'
                            ? t('editor.zones.moveActive')
                            : t('editor.zones.moveOnMap')}
                        </button>
                        <button
                          type="button"
                          onClick={() => panZoneMapTo(selectedZoneCenter)}
                          title={t('editor.zones.centerOnMap')}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Crosshair className="h-3 w-3" />
                          {t('editor.zones.centerOnMap')}
                        </button>
                      </div>
                    </div>

                    <div className="font-mono text-[11px] text-slate-600">
                      {formatGcCoordinates(selectedZoneCenter)}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          {t('editor.overview.lat')}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={zoneLatInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setZoneLatInput(raw);
                            const lat = Number(raw.trim().replace(',', '.'));
                            if (
                              raw.trim() !== '' &&
                              Number.isFinite(lat) &&
                              lat >= -90 &&
                              lat <= 90
                            ) {
                              handleZoneMove(selectedZone.id, {
                                lat,
                                lng: selectedZoneCenter.lng,
                              });
                            }
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          {t('editor.overview.lng')}
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={zoneLngInput}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setZoneLngInput(raw);
                            const lng = Number(raw.trim().replace(',', '.'));
                            if (
                              raw.trim() !== '' &&
                              Number.isFinite(lng) &&
                              lng >= -180 &&
                              lng <= 180
                            ) {
                              handleZoneMove(selectedZone.id, {
                                lat: selectedZoneCenter.lat,
                                lng,
                              });
                            }
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                        {t('editor.zones.coordPasteLabel')}
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={zoneCoordPaste}
                          onChange={(e) => {
                            setZoneCoordPaste(e.target.value);
                            if (zoneCoordError) setZoneCoordError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleApplyCoordPaste();
                            }
                          }}
                          placeholder={t('editor.zones.coordPastePlaceholder')}
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-mono"
                        />
                        <button
                          type="button"
                          onClick={handleApplyCoordPaste}
                          className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          {t('editor.zones.coordApply')}
                        </button>
                      </div>
                      {zoneCoordError && (
                        <p className="mt-1 text-[11px] text-red-600">{zoneCoordError}</p>
                      )}
                    </div>

                    <p className="text-[11px] leading-snug text-slate-500">
                      {selectedZone.shape.type === 'circle'
                        ? t('editor.zones.dragHintCircle')
                        : t('editor.zones.dragHintPolygon')}
                    </p>
                  </div>
                )}

                {selectedZone.shape.type === 'circle' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t('editor.zones.radius')} <strong>{selectedZone.shape.radiusMeters} m</strong>
                    </label>
                    <input
                      type="range"
                      min={5}
                      max={250}
                      step={5}
                      value={selectedZone.shape.radiusMeters}
                      onChange={(e) => {
                        const r = Number(e.target.value);
                        updateGame((g) => ({
                          ...g,
                          zones: g.zones.map((z) =>
                            z.id === selectedZone.id && z.shape.type === 'circle'
                              ? { ...z, shape: { ...z.shape, radiusMeters: r } }
                              : z
                          ),
                        }));
                      }}
                      className="w-full accent-emerald-600"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    {t('editor.zones.color')}
                  </label>
                  <div className="flex gap-2">
                    {ZONE_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() =>
                          updateGame((g) => ({
                            ...g,
                            zones: g.zones.map((z) =>
                              z.id === selectedZone.id ? { ...z, color } : z
                            ),
                          }))
                        }
                        className={`h-7 w-7 rounded-full border-2 ${
                          selectedZone.color === color ? 'border-slate-900 scale-110' : 'border-white'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-1 text-sm">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedZone.active}
                      onChange={(e) =>
                        updateGame((g) => ({
                          ...g,
                          zones: g.zones.map((z) =>
                            z.id === selectedZone.id ? { ...z, active: e.target.checked } : z
                          ),
                        }))
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                    {t('editor.zones.initialActive')}
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedZone.visible}
                      onChange={(e) =>
                        updateGame((g) => ({
                          ...g,
                          zones: g.zones.map((z) =>
                            z.id === selectedZone.id ? { ...z, visible: e.target.checked } : z
                          ),
                        }))
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                    {t('editor.zones.initialVisible')}
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedZone.showOnMap}
                      onChange={(e) =>
                        updateGame((g) => ({
                          ...g,
                          zones: g.zones.map((z) =>
                            z.id === selectedZone.id ? { ...z, showOnMap: e.target.checked } : z
                          ),
                        }))
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                    {t('editor.zones.showOnMap')}
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedZone.vibrateOnEnter !== false}
                      onChange={(e) =>
                        updateGame((g) => ({
                          ...g,
                          zones: g.zones.map((z) =>
                            z.id === selectedZone.id
                              ? { ...z, vibrateOnEnter: e.target.checked }
                              : z
                          ),
                        }))
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                    {t('editor.zones.vibrateOnEnter')}
                  </label>
                  <div className="pt-1.5">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      {t('editor.zones.ambientAudio')}
                    </label>
                    <select
                      value={selectedZone.ambientAudioMediaId || ''}
                      onChange={(e) =>
                        updateGame((g) => ({
                          ...g,
                          zones: g.zones.map((z) =>
                            z.id === selectedZone.id
                              ? { ...z, ambientAudioMediaId: e.target.value || undefined }
                              : z
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                    >
                      <option value="">{t('common.none')}</option>
                      {game.media
                        .filter((m) => m.kind === 'audio')
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <MapCanvas
              center={selectedZoneCenter ?? game.meta.startLocation}
              zoom={16}
              panTarget={zonePanTarget}
              zones={game.zones}
              selectedZoneId={selectedZoneId}
              startLocation={game.meta.startLocation}
              draftPolygonPoints={draftPolygonPoints}
              showHiddenZones
              onMapClick={handleZoneMapClick}
              onZoneClick={
                zoneDrawMode === 'none' ? (zoneId) => setSelectedZoneId(zoneId) : undefined
              }
              onZoneMove={zoneDrawMode === 'none' ? handleZoneMove : undefined}
              onZoneVertexMove={zoneDrawMode === 'none' ? handleZoneVertexMove : undefined}
              onZoneVertexInsert={zoneDrawMode === 'none' ? handleZoneVertexInsert : undefined}
              onZoneVertexDelete={zoneDrawMode === 'none' ? handleZoneVertexDelete : undefined}
              className={`h-[560px] w-full rounded-2xl border border-slate-200 shadow-sm ${
                zoneDrawMode !== 'none' ? 'cursor-crosshair' : ''
              }`}
            />
          </div>
        </div>
      )}

      {tab === 'items' && <ItemsTab game={game} updateGame={updateGame} />}
      {tab === 'characters' && <CharactersTab game={game} updateGame={updateGame} />}
      {tab === 'inputs' && <InputsTab game={game} updateGame={updateGame} />}
      {tab === 'minigames' && <MinigamesTab game={game} updateGame={updateGame} />}
      {tab === 'timers' && <TimersTab game={game} updateGame={updateGame} />}
      {tab === 'media' && <MediaTab game={game} updateGame={updateGame} />}
      {tab === 'lua' && <LuaTab game={game} updateGame={updateGame} />}
      {tab === 'rules' && <RulesTab game={game} updateGame={updateGame} />}
      {tab === 'flowchart' && (
        <FlowchartTab game={game} onJumpToTab={(target) => setTab(target)} />
      )}
      {tab === 'translations' && <TranslationsTab game={game} updateGame={updateGame} />}
      {tab === 'simulator' && <SimulatorTab game={game} />}

      {tab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{t('editor.tasks.title')}</h2>
            <button
              type="button"
              onClick={() => {
                const task: GameTask = {
                  id: generateId('task'),
                  title: t('editor.tasks.newName', { n: game.tasks.length + 1 }),
                  description: '',
                  status: 'active',
                };
                updateGame((g) => ({ ...g, tasks: [...g.tasks, task] }));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> {t('editor.tasks.add')}
            </button>
          </div>
          {game.tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              {t('editor.tasks.empty')}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {game.tasks.map((task) => (
                <div
                  key={task.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={task.title}
                      onChange={(e) =>
                        updateGame((g) => ({
                          ...g,
                          tasks: g.tasks.map((tk) =>
                            tk.id === task.id ? { ...tk, title: e.target.value } : tk
                          ),
                        }))
                      }
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateGame((g) => ({
                          ...g,
                          tasks: g.tasks.filter((tk) => tk.id !== task.id),
                        }))
                      }
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    placeholder={t('editor.tasks.descPlaceholder')}
                    value={task.description}
                    onChange={(e) =>
                      updateGame((g) => ({
                        ...g,
                        tasks: g.tasks.map((tk) =>
                          tk.id === task.id ? { ...tk, description: e.target.value } : tk
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.tasks.initialStatus')}
                      </label>
                      <select
                        value={task.status}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            tasks: g.tasks.map((tk) =>
                              tk.id === task.id
                                ? { ...tk, status: e.target.value as TaskStatus }
                                : tk
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                      >
                        {(Object.keys(taskStatusLabels) as TaskStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {taskStatusLabels[s]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.tasks.targetZone')}
                      </label>
                      <select
                        value={task.targetZoneId || ''}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            tasks: g.tasks.map((tk) =>
                              tk.id === task.id
                                ? { ...tk, targetZoneId: e.target.value || undefined }
                                : tk
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                      >
                        <option value="">{t('common.none')}</option>
                        {game.zones.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'qrcodes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">{t('editor.qr.title')}</h2>
            <div className="flex gap-2">
              {game.qrCodes.length > 0 && (
                <button
                  type="button"
                  onClick={handlePrintAllQrCodes}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-4 w-4" /> {t('editor.qr.printAll')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const qr: QrCodeDef = {
                    id: generateId('qr'),
                    label: t('editor.qr.newLabel', { n: game.qrCodes.length + 1 }),
                    code: generateQrCodeValue('CB'),
                    description: '',
                  };
                  updateGame((g) => ({ ...g, qrCodes: [...g.qrCodes, qr] }));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" /> {t('editor.qr.add')}
              </button>
            </div>
          </div>

          {game.qrCodes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              {t('editor.qr.empty')}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {game.qrCodes.map((qr) => (
                <div
                  key={qr.id}
                  className="grid gap-4 sm:grid-cols-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        {t('editor.qr.station')}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateGame((g) => ({
                            ...g,
                            qrCodes: g.qrCodes.filter((q) => q.id !== qr.id),
                          }))
                        }
                        className="rounded-lg p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('common.label')}
                      </label>
                      <input
                        type="text"
                        value={qr.label}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            qrCodes: g.qrCodes.map((q) =>
                              q.id === qr.id ? { ...q, label: e.target.value } : q
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.qr.codeValue')}
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={qr.code}
                          onChange={(e) =>
                            updateGame((g) => ({
                              ...g,
                              qrCodes: g.qrCodes.map((q) =>
                                q.id === qr.id ? { ...q, code: e.target.value } : q
                              ),
                            }))
                          }
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                        />
                        <button
                          type="button"
                          title={t('editor.qr.generateRandom')}
                          onClick={() =>
                            updateGame((g) => ({
                              ...g,
                              qrCodes: g.qrCodes.map((q) =>
                                q.id === qr.id ? { ...q, code: generateQrCodeValue('CB') } : q
                              ),
                            }))
                          }
                          className="rounded-lg border border-slate-300 px-2 text-slate-600 hover:bg-slate-50"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {t('editor.qr.note')}
                      </label>
                      <textarea
                        rows={2}
                        value={qr.description}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            qrCodes: g.qrCodes.map((q) =>
                              q.id === qr.id ? { ...q, description: e.target.value } : q
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                  <QrCodeDisplay qr={qr} gameTitle={game.meta.title} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'variables' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{t('editor.vars.title')}</h2>
            <button
              type="button"
              onClick={() => {
                const v: VariableDef = {
                  id: generateId('var'),
                  name: `var_${game.variables.length + 1}`,
                  type: 'boolean',
                  initialValue: false,
                };
                updateGame((g) => ({ ...g, variables: [...g.variables, v] }));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> {t('editor.vars.add')}
            </button>
          </div>
          {game.variables.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              {t('editor.vars.empty')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {game.variables.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
                >
                  <input
                    type="text"
                    value={v.name}
                    onChange={(e) =>
                      updateGame((g) => ({
                        ...g,
                        variables: g.variables.map((item) =>
                          item.id === v.id ? { ...item, name: e.target.value } : item
                        ),
                      }))
                    }
                    className="w-48 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                  />
                  <select
                    value={v.type}
                    onChange={(e) => {
                      const nextType = e.target.value as VariableType;
                      const initialValue: VariableValue =
                        nextType === 'boolean' ? false : nextType === 'number' ? 0 : '';
                      updateGame((g) => ({
                        ...g,
                        variables: g.variables.map((item) =>
                          item.id === v.id ? { ...item, type: nextType, initialValue } : item
                        ),
                      }));
                    }}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                  >
                    <option value="boolean">{t('editor.vars.typeBoolean')}</option>
                    <option value="number">{t('editor.vars.typeNumber')}</option>
                    <option value="string">{t('editor.vars.typeString')}</option>
                  </select>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-xs text-slate-500">{t('editor.vars.initialValue')}</span>
                    {v.type === 'boolean' ? (
                      <select
                        value={String(v.initialValue)}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            variables: g.variables.map((item) =>
                              item.id === v.id
                                ? { ...item, initialValue: e.target.value === 'true' }
                                : item
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                      >
                        <option value="false">{t('editor.vars.false')}</option>
                        <option value="true">{t('editor.vars.true')}</option>
                      </select>
                    ) : v.type === 'number' ? (
                      <input
                        type="number"
                        value={Number(v.initialValue)}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            variables: g.variables.map((item) =>
                              item.id === v.id
                                ? { ...item, initialValue: Number(e.target.value) }
                                : item
                            ),
                          }))
                        }
                        className="w-28 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                      />
                    ) : (
                      <input
                        type="text"
                        value={String(v.initialValue)}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            variables: g.variables.map((item) =>
                              item.id === v.id ? { ...item, initialValue: e.target.value } : item
                            ),
                          }))
                        }
                        className="w-48 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateGame((g) => ({
                        ...g,
                        variables: g.variables.filter((item) => item.id !== v.id),
                      }))
                    }
                    className="ml-auto rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showShareModal && (
        <ShareGameModal
          game={game}
          onPublish={() => void handleToggleStatus()}
          onBetaTokenChange={(betaToken) =>
            setGame((prev) => (prev ? { ...prev, betaToken } : prev))
          }
          onClose={() => setShowShareModal(false)}
        />
      )}

      {showReviewerModal && (
        <ReviewerDocModal
          game={game}
          onClose={() => setShowReviewerModal(false)}
        />
      )}
    </Layout>
  );
}
