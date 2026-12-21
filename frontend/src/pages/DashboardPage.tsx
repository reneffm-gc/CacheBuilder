import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Backpack,
  CheckSquare,
  Download,
  Edit3,
  MapPin,
  Play,
  Plus,
  QrCode,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Workflow,
} from 'lucide-react';
import { ApiError, authClient } from '../auth/authClient';
import { useAuth } from '../auth/AuthContext';
import { Layout } from '../components/Layout';
import { createDemoGame } from '../engine/sampleGame';
import {
  createEmptyGame,
  generateId,
  normalizeGameDefinition,
  type GameDefinition,
} from '../engine/schema';
import { gameRepository } from '../storage/repository';

export function DashboardPage() {
  const { user, apiMode } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [games, setGames] = useState<GameDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Admin-Einstellungen (nur für Admin-Konto im API-Modus)
  const isAdmin = Boolean(apiMode && user?.isAdmin);
  const [registrationEnabled, setRegistrationEnabled] = useState<boolean | null>(null);
  const [savingSetting, setSavingSetting] = useState(false);

  const loadGames = async () => {
    setLoading(true);
    const list = await gameRepository.listGames();
    setGames(list.map(normalizeGameDefinition));
    setLoading(false);
  };

  useEffect(() => {
    void loadGames();
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    authClient
      .getPublicSettings()
      .then((settings) => setRegistrationEnabled(settings.registrationEnabled))
      .catch(() => setRegistrationEnabled(null));
  }, [isAdmin]);

  const handleToggleRegistration = async () => {
    if (registrationEnabled === null) return;
    setSavingSetting(true);
    try {
      const next = await authClient.updateAdminSettings({
        registrationEnabled: !registrationEnabled,
      });
      setRegistrationEnabled(next.registrationEnabled);
      flash(
        next.registrationEnabled
          ? 'Öffentliche Registrierung wurde aktiviert.'
          : 'Öffentliche Registrierung wurde deaktiviert.'
      );
    } catch (err) {
      flash(
        err instanceof ApiError
          ? err.message
          : 'Einstellung konnte nicht gespeichert werden.'
      );
    } finally {
      setSavingSetting(false);
    }
  };

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const handleCreate = async () => {
    const game = createEmptyGame('Neues Geocaching-Spiel');
    await gameRepository.saveGame(game);
    navigate(`/editor/${game.id}`);
  };

  const handleLoadDemo = async () => {
    const demo = createDemoGame();
    const existing = await gameRepository.getGame(demo.id);
    const target = existing
      ? {
          ...demo,
          id: generateId('demo'),
          slug: `demo-alte-eiche-${Date.now().toString(36).slice(-4)}`,
          meta: { ...demo.meta, title: `${demo.meta.title} (Stufe 2)` },
        }
      : demo;
    await gameRepository.saveGame(target);
    await loadGames();
    flash('Stufe-2-Demo-Spiel wurde hinzugefügt.');
  };

  const handleDelete = async (game: GameDefinition) => {
    if (!window.confirm(`Spiel „${game.meta.title}“ wirklich löschen?`)) {
      return;
    }
    await gameRepository.deleteGame(game.id);
    await loadGames();
    flash(`„${game.meta.title}“ wurde gelöscht.`);
  };

  const handleExport = (game: GameDefinition) => {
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

  const handleImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<GameDefinition>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.meta?.title ||
        !Array.isArray(parsed.zones)
      ) {
        flash('Ungültige JSON-Datei: Es fehlen Pflichtfelder (meta.title, zones).');
        return;
      }
      const imported = normalizeGameDefinition({
        ...createEmptyGame(parsed.meta.title),
        ...(parsed as GameDefinition),
        id: parsed.id || generateId('game'),
        slug: parsed.slug || generateId('spiel'),
      });
      await gameRepository.saveGame(imported);
      await loadGames();
      flash(`„${imported.meta.title}“ wurde importiert.`);
    } catch {
      flash('Fehler beim Lesen der JSON-Datei.');
    }
  };

  return (
    <Layout
      title="Meine Spiele"
      subtitle="Voller Wherigo-Umfang mit GPS-Zonen, Items, Charakteren, Dialogen, Timern & QR-Codes"
      actions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" />
            <span className="hidden sm:inline">Importieren</span>
          </button>
          <button
            type="button"
            onClick={handleCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Neues Spiel
          </button>
        </>
      }
    >
      {feedback && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {isAdmin && (
        <section className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
              <Shield className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Admin-Einstellungen</h2>
              <p className="text-xs text-slate-700">
                Öffentliche Registrierung:{' '}
                <strong>
                  {registrationEnabled === null
                    ? 'Wird geladen…'
                    : registrationEnabled
                    ? 'Aktiv'
                    : 'Deaktiviert'}
                </strong>
                {registrationEnabled === false &&
                  ' (neue Owner-Konten können sich aktuell nicht registrieren)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={registrationEnabled === null || savingSetting}
            onClick={() => void handleToggleRegistration()}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 ${
              registrationEnabled
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {savingSetting
              ? 'Speichert…'
              : registrationEnabled
              ? 'Registrierung deaktivieren'
              : 'Registrierung aktivieren'}
          </button>
        </section>
      )}

      <div className="mb-6 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-600 to-teal-600 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
              CacheBuilder · Stufe 2 (Voller Wherigo-Umfang)
            </p>
            <h2 className="mt-1 text-xl font-bold sm:text-2xl">
              Baue interaktive Spiele für deine Geocaches
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-emerald-50">
              GPS-Zonen, Gegenstände &amp; Inventar („Benutze A mit B“), Charaktere, Frage-Dialoge,
              Timer, Bilder &amp; Audio, druckbare QR-Codes und ein kompletter Live-Simulator.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLoadDemo}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur hover:bg-white/25 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            Demo-Spiel laden
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Spiele werden geladen…</div>
      ) : games.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-medium text-slate-700">Noch keine Spiele vorhanden</p>
          <p className="mt-1 text-sm text-slate-500">
            Lege ein neues Spiel an oder lade das spielbare Demo-Spiel.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={handleCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> Neues Spiel
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Sparkles className="h-4 w-4" /> Demo laden
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {games.map((game) => (
            <article
              key={game.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <div className="flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    {game.meta.title}
                  </h3>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        (game.status ?? 'draft') === 'published'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {(game.status ?? 'draft') === 'published' ? 'Live' : 'Entwurf'}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      D{game.meta.difficulty} / T{game.meta.terrain}
                    </span>
                  </div>
                </div>
                <p className="mt-2 line-clamp-3 text-sm text-slate-600">
                  {game.meta.description || 'Keine Beschreibung hinterlegt.'}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                    {game.zones.length} {game.zones.length === 1 ? 'Zone' : 'Zonen'}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <Backpack className="h-3.5 w-3.5 text-amber-600" />
                    {game.items.length} Items
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <Users className="h-3.5 w-3.5 text-sky-600" />
                    {game.characters.length}{' '}
                    {game.characters.length === 1 ? 'Charakter' : 'Charaktere'}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <CheckSquare className="h-3.5 w-3.5 text-blue-600" />
                    {game.tasks.length} {game.tasks.length === 1 ? 'Aufgabe' : 'Aufgaben'}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <QrCode className="h-3.5 w-3.5 text-orange-600" />
                    {game.qrCodes.length} QR-Codes
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <Workflow className="h-3.5 w-3.5 text-violet-600" />
                    {game.rules.length} {game.rules.length === 1 ? 'Regel' : 'Regeln'}
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                <Link
                  to={`/editor/${game.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Bearbeiten
                </Link>
                <Link
                  to={`/play/${game.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Play className="h-3.5 w-3.5" />
                  Spielen
                </Link>
                <button
                  type="button"
                  title="JSON exportieren"
                  onClick={() => handleExport(game)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Spiel löschen"
                  onClick={() => handleDelete(game)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </Layout>
  );
}
