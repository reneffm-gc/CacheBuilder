import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Backpack,
  BarChart3,
  CheckSquare,
  Download,
  Edit3,
  Gamepad2,
  KeyRound,
  LayoutTemplate,
  Mail,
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
  X,
} from 'lucide-react';
import { ApiError, authClient } from '../auth/authClient';
import { useAuth } from '../auth/AuthContext';
import { AdminAnalyticsPanel } from '../components/AdminAnalyticsPanel';
import { AdminMailPanel } from '../components/AdminMailPanel';
import { AdminUsersPanel } from '../components/AdminUsersPanel';
import { CompletionsModal } from '../components/CompletionsModal';
import { Layout } from '../components/Layout';
import { usePageSeo } from '../hooks/usePageSeo';
import { createDemoGame } from '../engine/sampleGame';
import {
  createEmptyGame,
  generateId,
  normalizeGameDefinition,
  type GameDefinition,
} from '../engine/schema';
import { GAME_TEMPLATES, type GameTemplateMeta } from '../engine/templates';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { gameRepository } from '../storage/repository';

export function DashboardPage() {
  const { user, apiMode } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  usePageSeo({
    title: t('seo.dashboardTitle'),
    description: t('seo.homeDescription'),
    canonicalPath: '/',
    robots: 'noindex, nofollow',
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [games, setGames] = useState<GameDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [completionsGame, setCompletionsGame] = useState<GameDefinition | null>(null);

  const isAdmin = Boolean(apiMode && user?.isAdmin);
  const [registrationEnabled, setRegistrationEnabled] = useState<boolean | null>(null);
  const [savingSetting, setSavingSetting] = useState(false);
  const [showUserAdmin, setShowUserAdmin] = useState(false);
  const [showMailAdmin, setShowMailAdmin] = useState(false);
  const [showAnalyticsAdmin, setShowAnalyticsAdmin] = useState(false);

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
          ? t('dashboard.adminRegEnabledToast')
          : t('dashboard.adminRegDisabledToast')
      );
    } catch (err) {
      flash(err instanceof ApiError ? err.message : t('dashboard.adminSaveError'));
    } finally {
      setSavingSetting(false);
    }
  };

  const flash = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const handleCreate = async () => {
    const game = createEmptyGame(t('dashboard.newGameDefaultTitle'));
    await gameRepository.saveGame(game);
    navigate(`/editor/${game.id}`);
  };

  const handleUseTemplate = async (tpl: GameTemplateMeta) => {
    const game = tpl.create();
    await gameRepository.saveGame(game);
    setShowTemplates(false);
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
          meta: { ...demo.meta, title: `${demo.meta.title} (Demo)` },
        }
      : demo;
    await gameRepository.saveGame(target);
    await loadGames();
    flash(t('dashboard.demoAdded'));
  };

  const handleDelete = async (game: GameDefinition) => {
    if (!window.confirm(t('dashboard.deleteConfirm', { title: game.meta.title }))) {
      return;
    }
    await gameRepository.deleteGame(game.id);
    await loadGames();
    flash(t('dashboard.deleted', { title: game.meta.title }));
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
        flash(t('dashboard.importInvalid'));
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
      flash(t('dashboard.importSuccess', { title: imported.meta.title }));
    } catch {
      flash(t('dashboard.importError'));
    }
  };

  return (
    <Layout
      title={t('dashboard.title')}
      subtitle={t('dashboard.subtitle')}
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
            <span className="hidden sm:inline">{t('common.import')}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <LayoutTemplate className="h-4 w-4" />
            <span className="hidden sm:inline">{t('dashboard.templatesBtn')}</span>
          </button>
          <button
            type="button"
            onClick={handleCreate}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            {t('dashboard.newGame')}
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
        <section className="mb-6 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                <Shield className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-slate-900">{t('dashboard.adminTitle')}</h2>
                <p className="text-xs text-slate-700">
                  {t('dashboard.adminRegLabel')}{' '}
                  <strong>
                    {registrationEnabled === null
                      ? t('dashboard.adminRegLoading')
                      : registrationEnabled
                      ? t('dashboard.adminRegActive')
                      : t('dashboard.adminRegDisabled')}
                  </strong>
                  {registrationEnabled === false && t('dashboard.adminRegDisabledHint')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowAnalyticsAdmin((open) => !open);
                  setShowMailAdmin(false);
                  setShowUserAdmin(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  showAnalyticsAdmin
                    ? 'border-amber-400 bg-amber-200 text-amber-950'
                    : 'border-amber-300 bg-white text-slate-800 hover:bg-amber-100'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                {t('admin.analytics.toggleBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMailAdmin((open) => !open);
                  setShowUserAdmin(false);
                  setShowAnalyticsAdmin(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  showMailAdmin
                    ? 'border-amber-400 bg-amber-200 text-amber-950'
                    : 'border-amber-300 bg-white text-slate-800 hover:bg-amber-100'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                {t('admin.mail.toggleBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserAdmin((open) => !open);
                  setShowMailAdmin(false);
                  setShowAnalyticsAdmin(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  showUserAdmin
                    ? 'border-amber-400 bg-amber-200 text-amber-950'
                    : 'border-amber-300 bg-white text-slate-800 hover:bg-amber-100'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                {t('admin.users.toggleBtn')}
              </button>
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
                  ? t('dashboard.adminSaving')
                  : registrationEnabled
                  ? t('dashboard.adminRegDisable')
                  : t('dashboard.adminRegEnable')}
              </button>
            </div>
          </div>

          {showAnalyticsAdmin && <AdminAnalyticsPanel onToast={flash} />}
          {showUserAdmin && user && (
            <AdminUsersPanel currentUserId={user.id} onToast={flash} />
          )}
          {showMailAdmin && user && (
            <AdminMailPanel currentUserEmail={user.email} onToast={flash} />
          )}
        </section>
      )}

      <div className="mb-6 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-600 to-teal-600 p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-100">
              {t('dashboard.heroTag')}
            </p>
            <h2 className="mt-1 text-xl font-bold sm:text-2xl">{t('dashboard.heroTitle')}</h2>
            <p className="mt-1 max-w-2xl text-sm text-emerald-50">{t('dashboard.heroText')}</p>
          </div>
          <button
            type="button"
            onClick={handleLoadDemo}
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur hover:bg-white/25 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            {t('dashboard.loadDemo')}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">{t('dashboard.loading')}</div>
      ) : games.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-medium text-slate-700">{t('dashboard.emptyTitle')}</p>
          <p className="mt-1 text-sm text-slate-500">{t('dashboard.emptyText')}</p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={handleCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" /> {t('dashboard.newGame')}
            </button>
            <button
              type="button"
              onClick={handleLoadDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Sparkles className="h-4 w-4" /> {t('dashboard.loadDemoShort')}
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
                      {(game.status ?? 'draft') === 'published'
                        ? t('common.live')
                        : t('common.draft')}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      D{game.meta.difficulty} / T{game.meta.terrain}
                    </span>
                  </div>
                </div>
                <p className="mt-2 line-clamp-3 text-sm text-slate-600">
                  {game.meta.description || t('dashboard.noDescription')}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600">
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                    {game.zones.length}{' '}
                    {game.zones.length === 1
                      ? t('dashboard.zoneSingular')
                      : t('dashboard.zonePlural')}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <Backpack className="h-3.5 w-3.5 text-amber-600" />
                    {game.items.length} {t('dashboard.itemsLabel')}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <Users className="h-3.5 w-3.5 text-sky-600" />
                    {game.characters.length}{' '}
                    {game.characters.length === 1
                      ? t('dashboard.charSingular')
                      : t('dashboard.charPlural')}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <CheckSquare className="h-3.5 w-3.5 text-blue-600" />
                    {game.tasks.length}{' '}
                    {game.tasks.length === 1
                      ? t('dashboard.taskSingular')
                      : t('dashboard.taskPlural')}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <QrCode className="h-3.5 w-3.5 text-orange-600" />
                    {game.qrCodes.length} {t('dashboard.qrLabel')}
                  </div>
                  <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5">
                    <Workflow className="h-3.5 w-3.5 text-violet-600" />
                    {game.rules.length}{' '}
                    {game.rules.length === 1
                      ? t('dashboard.ruleSingular')
                      : t('dashboard.rulePlural')}
                  </div>
                  {game.minigames.length > 0 && (
                    <div className="col-span-2 inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-indigo-700 font-medium">
                      <Gamepad2 className="h-3.5 w-3.5 text-indigo-600" />
                      {game.minigames.length}{' '}
                      {game.minigames.length === 1
                        ? t('dashboard.minigameSingular')
                        : t('dashboard.minigamePlural')}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setCompletionsGame(game)}
                    title={t('dashboard.viewCodes')}
                    className="col-span-2 inline-flex items-center justify-between gap-2 rounded-lg bg-emerald-50/70 px-2.5 py-1.5 text-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <BarChart3 className="h-3.5 w-3.5 text-emerald-600" />
                      {t('dashboard.statsLabel')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold">
                      <span>
                        {game.stats?.startsCount ?? 0} {t('dashboard.startsLabel')} ·{' '}
                        {game.stats?.completionsCount ?? 0} {t('dashboard.completionsLabel')}
                      </span>
                      <KeyRound className="h-3 w-3 opacity-75" />
                    </span>
                  </button>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                <Link
                  to={`/editor/${game.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {t('common.edit')}
                </Link>
                <Link
                  to={`/play/${game.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Play className="h-3.5 w-3.5" />
                  {t('common.play')}
                </Link>
                <button
                  type="button"
                  title={t('common.exportJson')}
                  onClick={() => handleExport(game)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title={t('common.delete')}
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

      {showTemplates && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {t('dashboard.templatesTitle')}
                </h2>
                <p className="text-xs text-slate-500">{t('dashboard.templatesSubtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowTemplates(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              {GAME_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => void handleUseTemplate(tpl)}
                  className="flex flex-col items-start rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition-all hover:border-emerald-400 hover:bg-emerald-50/50 hover:shadow-sm"
                >
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                    {t(tpl.badgeKey as TranslationKey)}
                  </span>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">
                    {t(tpl.titleKey as TranslationKey)}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                    {t(tpl.descKey as TranslationKey)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {completionsGame && (
        <CompletionsModal game={completionsGame} onClose={() => setCompletionsGame(null)} />
      )}
    </Layout>
  );
}
