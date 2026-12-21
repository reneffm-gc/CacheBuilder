import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Backpack,
  CheckCircle2,
  CheckSquare,
  Clock,
  Download,
  Globe,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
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
import { ShareGameModal } from '../components/ShareGameModal';
import { CharactersTab } from '../components/editor/CharactersTab';
import { InputsTab } from '../components/editor/InputsTab';
import { ItemsTab } from '../components/editor/ItemsTab';
import { MediaTab } from '../components/editor/MediaTab';
import { RulesTab } from '../components/editor/RulesTab';
import { SimulatorTab } from '../components/editor/SimulatorTab';
import { TimersTab } from '../components/editor/TimersTab';
import { getZoneCenter } from '../engine/geo';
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
import { gameRepository } from '../storage/repository';

type EditorTab =
  | 'overview'
  | 'zones'
  | 'items'
  | 'characters'
  | 'tasks'
  | 'inputs'
  | 'qrcodes'
  | 'timers'
  | 'variables'
  | 'media'
  | 'rules'
  | 'simulator';

const ZONE_COLORS = ['#059669', '#2563eb', '#d97706', '#dc2626', '#7c3aed', '#0891b2'];

const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  inactive: 'Inaktiv',
  active: 'Aktiv',
  completed: 'Erledigt',
  failed: 'Fehlgeschlagen',
};

export function EditorPage() {
  const { id } = useParams<{ id: string }>();
  const [game, setGame] = useState<GameDefinition | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<EditorTab>('overview');
  const [dirty, setDirty] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);

  // Zonen-Editor Zustand
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [zoneDrawMode, setZoneDrawMode] = useState<'none' | 'circle' | 'polygon'>('none');
  const [draftPolygonPoints, setDraftPolygonPoints] = useState<LatLng[]>([]);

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
    setSaveNotice('Gespeichert');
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

  const handleZoneMapClick = (pos: LatLng) => {
    if (!game) return;
    if (zoneDrawMode === 'circle') {
      const newZone: Zone = {
        id: generateId('zone'),
        name: `Zone ${game.zones.length + 1}`,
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
      name: `Polygon-Zone ${game.zones.length + 1}`,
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
<html lang="de"><head><meta charset="utf-8" /><title>QR-Druckbogen – ${safeTitle}</title>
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
  <h1>QR-Druckbogen: ${safeTitle}</h1>
  <div class="grid">${cardsHtml}</div>
  <script>window.onload = function() { window.print(); };</script>
</body></html>`);
    win.document.close();
  };

  if (loading) {
    return (
      <Layout title="Editor">
        <div className="py-12 text-center text-sm text-slate-500">Spiel wird geladen…</div>
      </Layout>
    );
  }

  if (!game) {
    return (
      <Layout title="Spiel nicht gefunden">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm text-slate-600">Dieses Spiel konnte nicht geladen werden.</p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" /> Zur Übersicht
          </Link>
        </div>
      </Layout>
    );
  }

  const tabs: Array<{ id: EditorTab; label: string; icon: typeof MapPin; count?: number }> = [
    { id: 'overview', label: 'Übersicht', icon: Settings2 },
    { id: 'zones', label: 'Zonen', icon: MapPin, count: game.zones.length },
    { id: 'items', label: 'Items', icon: Backpack, count: game.items.length },
    { id: 'characters', label: 'Charaktere', icon: Users, count: game.characters.length },
    { id: 'tasks', label: 'Aufgaben', icon: CheckSquare, count: game.tasks.length },
    { id: 'inputs', label: 'Dialoge', icon: MessageSquare, count: game.inputs.length },
    { id: 'qrcodes', label: 'QR-Codes', icon: QrCode, count: game.qrCodes.length },
    { id: 'timers', label: 'Timer', icon: Clock, count: game.timers.length },
    { id: 'variables', label: 'Variablen', icon: Variable, count: game.variables.length },
    { id: 'media', label: 'Medien', icon: ImageIcon, count: game.media.length },
    { id: 'rules', label: 'Regeln', icon: Workflow, count: game.rules.length },
    { id: 'simulator', label: 'Simulator', icon: Play },
  ];

  const handleToggleStatus = async () => {
    if (!game) return;
    const nextStatus = (game.status ?? 'draft') === 'published' ? 'draft' : 'published';
    const nextGame: GameDefinition = { ...game, status: nextStatus };
    setGame(nextGame);
    const saved = await gameRepository.saveGame(nextGame);
    setGame(normalizeGameDefinition(saved));
    setDirty(false);
    setSaveNotice(nextStatus === 'published' ? 'Veröffentlicht' : 'Als Entwurf gespeichert');
    window.setTimeout(() => setSaveNotice(null), 2400);
  };

  return (
    <Layout
      title={game.meta.title}
      subtitle={dirty ? 'Ungespeicherte Änderungen' : saveNotice || 'Gespeichert'}
      actions={
        <>
          <Link
            to="/"
            className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" /> Übersicht
          </Link>
          <button
            type="button"
            onClick={() => void handleToggleStatus()}
            title="Veröffentlichungsstatus umschalten"
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
              (game.status ?? 'draft') === 'published'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            {(game.status ?? 'draft') === 'published' ? 'Veröffentlicht' : 'Entwurf'}
          </button>
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            title="Spiel-Link & Start-QR teilen"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Share2 className="h-4 w-4" />
            <span className="hidden sm:inline">Teilen</span>
          </button>
          <button
            type="button"
            onClick={handleExport}
            title="JSON exportieren"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            <span className="hidden md:inline">Export</span>
          </button>
          <Link
            to={`/play/${game.id}`}
            onClick={async () => {
              if (dirty) await handleSave();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100"
          >
            <Play className="h-4 w-4" />
            <span className="hidden sm:inline">Player</span>
          </Link>
          <button
            type="button"
            onClick={handleSave}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold text-white transition-colors ${
              dirty ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-700 hover:bg-slate-800'
            }`}
          >
            {saveNotice ? <CheckCircle2 className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            <span>{saveNotice || 'Speichern'}</span>
          </button>
        </>
      }
    >
      <nav className="mb-6 flex gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium transition-colors ${
                active
                  ? t.id === 'simulator'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
              {t.count !== undefined && (
                <span
                  className={`ml-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* TAB: ÜBERSICHT */}
      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Grunddaten</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Spieltitel</label>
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
              <label className="block text-xs font-semibold text-slate-600 mb-1">Beschreibung</label>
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">Autor</label>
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
                  Schwierigkeit (1–5)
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
                  Gelände / Terrain (1–5)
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
                  Öffentlicher URL-Slug (/play/…)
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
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
                  <option value="draft">Entwurf (nur für dich sichtbar)</option>
                  <option value="published">Veröffentlicht (öffentlich spielbar)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Standard-Final-Koordinaten
              </label>
              <input
                type="text"
                placeholder="z. B. N 51° 18.842 E 009° 29.415"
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
                Standard-Abschlussnachricht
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
                <strong>Play-Anywhere</strong> (für Stufe 3 vorbereitet – Zonen relativ zum Startpunkt)
              </span>
            </label>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-slate-900">Startpunkt</h2>
              <p className="text-xs text-slate-500">
                Klicke auf die Karte, um die Startkoordinaten festzulegen.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Breitengrad (Lat)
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
                  Längengrad (Lng)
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

      {/* TAB: KARTE & ZONEN */}
      {tab === 'zones' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-bold text-slate-900">Zonen ({game.zones.length})</h2>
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
                    + Kreis-Zone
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
                    + Polygon
                  </button>
                </div>
              </div>

              {zoneDrawMode === 'circle' && (
                <div className="mb-3 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                  Klicke auf die Karte, um den Mittelpunkt der neuen Kreis-Zone zu setzen.
                </div>
              )}

              {zoneDrawMode === 'polygon' && (
                <div className="mb-3 space-y-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs text-amber-900">
                  <p>
                    Klicke mindestens 3 Eckpunkte auf der Karte an (aktuell:{' '}
                    <strong>{draftPolygonPoints.length}</strong>).
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={draftPolygonPoints.length < 3}
                      onClick={finalizePolygon}
                      className="rounded-md bg-amber-600 px-2.5 py-1 font-semibold text-white disabled:opacity-40"
                    >
                      Polygon abschließen
                    </button>
                    <button
                      type="button"
                      disabled={draftPolygonPoints.length === 0}
                      onClick={() => setDraftPolygonPoints((pts) => pts.slice(0, -1))}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-amber-900 disabled:opacity-40"
                    >
                      <Undo2 className="h-3 w-3" /> Zurück
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftPolygonPoints([]);
                        setZoneDrawMode('none');
                      }}
                      className="rounded-md px-2 py-1 text-amber-800 hover:underline"
                    >
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {game.zones.length === 0 ? (
                  <p className="py-4 text-center text-xs text-slate-500">
                    Noch keine Zonen. Wähle oben „+ Kreis-Zone“ oder „+ Polygon“.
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
                          ? `Kreis ${zone.shape.radiusMeters} m`
                          : `Polygon (${zone.shape.points.length})`}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>

            {selectedZone && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Zone bearbeiten</h3>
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
                    <Trash2 className="h-3.5 w-3.5" /> Löschen
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Name</label>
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
                    Beschreibung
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

                {selectedZone.shape.type === 'circle' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Radius: <strong>{selectedZone.shape.radiusMeters} m</strong>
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
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Farbe</label>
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
                    Initial aktiv (löst Ereignisse aus)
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
                    Initial sichtbar für Spieler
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
                    Auf Karte anzeigen
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <MapCanvas
              center={selectedZone ? getZoneCenter(selectedZone) : game.meta.startLocation}
              zoom={16}
              zones={game.zones}
              selectedZoneId={selectedZoneId}
              startLocation={game.meta.startLocation}
              draftPolygonPoints={draftPolygonPoints}
              showHiddenZones
              onMapClick={handleZoneMapClick}
              onZoneClick={(zoneId) => {
                if (zoneDrawMode === 'none') {
                  setSelectedZoneId(zoneId);
                }
              }}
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
      {tab === 'timers' && <TimersTab game={game} updateGame={updateGame} />}
      {tab === 'media' && <MediaTab game={game} updateGame={updateGame} />}
      {tab === 'rules' && <RulesTab game={game} updateGame={updateGame} />}
      {tab === 'simulator' && <SimulatorTab game={game} />}

      {/* TAB: AUFGABEN */}
      {tab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Aufgaben (Tasks)</h2>
            <button
              type="button"
              onClick={() => {
                const task: GameTask = {
                  id: generateId('task'),
                  title: `Neue Aufgabe ${game.tasks.length + 1}`,
                  description: '',
                  status: 'active',
                };
                updateGame((g) => ({ ...g, tasks: [...g.tasks, task] }));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Aufgabe hinzufügen
            </button>
          </div>
          {game.tasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Noch keine Aufgaben definiert.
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
                          tasks: g.tasks.map((t) =>
                            t.id === task.id ? { ...t, title: e.target.value } : t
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
                          tasks: g.tasks.filter((t) => t.id !== task.id),
                        }))
                      }
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Beschreibung für die Spieler…"
                    value={task.description}
                    onChange={(e) =>
                      updateGame((g) => ({
                        ...g,
                        tasks: g.tasks.map((t) =>
                          t.id === task.id ? { ...t, description: e.target.value } : t
                        ),
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Anfangsstatus
                      </label>
                      <select
                        value={task.status}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            tasks: g.tasks.map((t) =>
                              t.id === task.id ? { ...t, status: e.target.value as TaskStatus } : t
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                      >
                        {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {TASK_STATUS_LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Ziel-Zone (optional)
                      </label>
                      <select
                        value={task.targetZoneId || ''}
                        onChange={(e) =>
                          updateGame((g) => ({
                            ...g,
                            tasks: g.tasks.map((t) =>
                              t.id === task.id
                                ? { ...t, targetZoneId: e.target.value || undefined }
                                : t
                            ),
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                      >
                        <option value="">— Keine —</option>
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

      {/* TAB: QR-CODES */}
      {tab === 'qrcodes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">QR-Codes</h2>
            <div className="flex gap-2">
              {game.qrCodes.length > 0 && (
                <button
                  type="button"
                  onClick={handlePrintAllQrCodes}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-4 w-4" /> Alle drucken
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const qr: QrCodeDef = {
                    id: generateId('qr'),
                    label: `QR-Station ${game.qrCodes.length + 1}`,
                    code: generateQrCodeValue('CB'),
                    description: '',
                  };
                  updateGame((g) => ({ ...g, qrCodes: [...g.qrCodes, qr] }));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" /> Neuer QR-Code
              </button>
            </div>
          </div>

          {game.qrCodes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Noch keine QR-Codes angelegt.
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
                        Station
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
                        Bezeichnung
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
                        Code-Wert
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
                          title="Zufallscode erzeugen"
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
                        Notiz / Versteck-Hinweis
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

      {/* TAB: VARIABLEN */}
      {tab === 'variables' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Variablen (Flags &amp; Zähler)</h2>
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
              <Plus className="h-4 w-4" /> Variable anlegen
            </button>
          </div>
          {game.variables.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Noch keine Variablen vorhanden. Variablen speichern z. B. gefundene Hinweise oder
              Punktestände.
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
                    <option value="boolean">Ja/Nein (Boolean)</option>
                    <option value="number">Zahl (Number)</option>
                    <option value="string">Text (String)</option>
                  </select>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-xs text-slate-500">Startwert:</span>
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
                        <option value="false">false (Nein)</option>
                        <option value="true">true (Ja)</option>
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
          onClose={() => setShowShareModal(false)}
        />
      )}
    </Layout>
  );
}
