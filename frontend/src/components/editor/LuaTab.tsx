import { useMemo, useState, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Play,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { validateLuaSyntax, type LuaExecutionResult } from '../../engine/luaEngine';
import { startGame, testRunLua } from '../../engine/runtime';
import type { GameDefinition, VariableValue } from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';

interface LuaTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

function handleTabIndent(
  e: KeyboardEvent<HTMLTextAreaElement>,
  value: string,
  onChange: (next: string) => void
) {
  if (e.key !== 'Tab') return;
  e.preventDefault();
  const el = e.currentTarget;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  const next = `${value.slice(0, start)}  ${value.slice(end)}`;
  onChange(next);
  requestAnimationFrame(() => {
    el.selectionStart = el.selectionEnd = start + 2;
  });
}

const API_GROUPS: Array<{ titleKey: 'lua.apiVars' | 'lua.apiGeo' | 'lua.apiZones' | 'lua.apiWorld' | 'lua.apiUi' | 'lua.apiTime'; items: Array<[string, string]> }> = [
  {
    titleKey: 'lua.apiVars',
    items: [
      ['cb.getVar(nameOrId)', 'boolean | number | string | nil'],
      ['cb.setVar(nameOrId, value)', '—'],
      ['cb.incVar(nameOrId, delta?)', 'number'],
    ],
  },
  {
    titleKey: 'lua.apiGeo',
    items: [
      ['cb.player / cb.getPosition()', '{ lat, lng } | nil'],
      ['cb.distance(lat1, lng1, lat2, lng2)', 'meters'],
      ['cb.bearing(lat1, lng1, lat2, lng2)', '0..360°'],
      ['cb.project(lat, lng, distM, bearingDeg)', '{ lat, lng }'],
      ['cb.formatCoords(lat, lng)', 'N 51° 18.762 E ...'],
      ['cb.distanceToZone(zoneNameOrId)', 'meters | nil'],
      ['cb.getZoneCenter(zoneNameOrId)', '{ lat, lng } | nil'],
    ],
  },
  {
    titleKey: 'lua.apiZones',
    items: [
      ['cb.inZone(zoneNameOrId)', 'boolean'],
      ['cb.zoneVisited(zoneNameOrId)', 'boolean'],
      ['cb.isZoneActive(zoneNameOrId)', 'boolean'],
      ['cb.isZoneVisible(zoneNameOrId)', 'boolean'],
      ['cb.setZone(zoneNameOrId, active, visible)', '—'],
    ],
  },
  {
    titleKey: 'lua.apiWorld',
    items: [
      ['cb.hasItem(nameOrId)', 'boolean'],
      ['cb.giveItem(nameOrId) / cb.removeItem(nameOrId)', '—'],
      ['cb.moveItemToZone(item, zone, visible?)', '—'],
      ['cb.moveCharacter(char, zoneOrNil, visible?)', '—'],
      ['cb.getTaskStatus(task) / cb.setTask(task, status)', 'string | nil'],
      ['cb.startTimer(t) / cb.stopTimer(t) / cb.resetTimer(t)', '—'],
      ['cb.isTimerRunning(t)', 'boolean'],
      ['cb.getLastAnswer(input)', 'string | nil'],
      ['cb.isMinigameSolved(mg) / cb.hasScannedQr(qr)', 'boolean'],
    ],
  },
  {
    titleKey: 'lua.apiUi',
    items: [
      ['cb.showMessage(title, text, media?)', '—'],
      ['cb.addNote(title, text)', '—'],
      ['cb.showInput(nameOrId)', '—'],
      ['cb.openMinigame(nameOrId)', '—'],
      ['cb.startDialog(nameOrId)', '—'],
      ['cb.playAudio(mediaNameOrId)', '—'],
      ['cb.finishGame(title, message, finalCoords?)', '—'],
      ['print(...) / cb.log(text)', 'log'],
    ],
  },
  {
    titleKey: 'lua.apiTime',
    items: [['cb.now()', '{ year, month, day, hour, min, sec, wday }']],
  },
];

const SNIPPETS: Array<{ labelKey: 'lua.snippetProject' | 'lua.snippetScore' | 'lua.snippetDistance'; code: string }> = [
  {
    labelKey: 'lua.snippetProject',
    code: `-- Zielpunkt um Distanz (m) & Peilung (°) projizieren
function finishAtProjection(lat, lng, distMeters, bearingDeg)
  local target = cb.project(lat, lng, distMeters, bearingDeg)
  local coords = cb.formatCoords(target.lat, target.lng)
  cb.finishGame("Final gefunden!", "Gehe zu: " .. coords, coords)
end`,
  },
  {
    labelKey: 'lua.snippetScore',
    code: `-- Punktestand erhöhen und Hinweis anzeigen
function addPoints(delta, reason)
  local total = cb.incVar("punkte", delta)
  cb.showMessage("+" .. tostring(delta) .. " Punkte", reason .. "\\nAktuell: " .. tostring(total))
end`,
  },
  {
    labelKey: 'lua.snippetDistance',
    code: `-- Prüfen, ob Spieler nah an einer Zone ist
function isCloseToZone(zoneName, maxMeters)
  local d = cb.distanceToZone(zoneName)
  return d ~= nil and d <= maxMeters
end`,
  },
];

function escapeLuaString(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function LuaTab({ game, updateGame }: LuaTabProps) {
  const { t } = useI18n();
  const script = game.luaScript ?? '';
  const [testCode, setTestCode] = useState('print("Test ok")');
  const [testResult, setTestResult] = useState<{
    exec: LuaExecutionResult;
    newMessages: Array<{ title: string; text: string }>;
    changedVars: Array<{ name: string; value: VariableValue }>;
  } | null>(null);
  const [showRef, setShowRef] = useState(true);

  const syntax = useMemo(() => validateLuaSyntax(script, 'chunk'), [script]);
  const lineCount = script ? script.split('\n').length : 0;

  const setScript = (next: string) => {
    updateGame((g) => ({
      ...g,
      luaScript: next.length > 0 ? next : undefined,
    }));
  };

  const insertSnippet = (snippetCode: string) => {
    const trimmed = script.trim();
    setScript(trimmed ? `${trimmed}\n\n${snippetCode}` : snippetCode);
  };

  const handleRunTest = () => {
    const baseState = startGame(game);
    const baseMsgCount = baseState.messageQueue.length;
    const exec = testRunLua(game, baseState, testCode, script);
    const newMessages = exec.state.messageQueue
      .slice(baseMsgCount)
      .map((m) => ({ title: m.title, text: m.text }));
    const changedVars: Array<{ name: string; value: VariableValue }> = [];
    for (const [k, v] of Object.entries(exec.state.variables)) {
      if (baseState.variables[k] !== v) {
        const def = game.variables.find((item) => item.id === k);
        changedVars.push({ name: def?.name ?? k, value: v });
      }
    }
    setTestResult({ exec, newMessages, changedVars });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Code2 className="h-5 w-5 text-emerald-600" />
            {t('lua.title')}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">{t('lua.subtitle')}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            syntax.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {syntax.ok ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t('lua.syntaxOk')}
            </>
          ) : (
            <>
              <AlertCircle className="h-3.5 w-3.5" />
              {t('lua.syntaxError')}
            </>
          )}
        </span>
      </div>

      {/* Global Lua Script Editor */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">{t('lua.globalTitle')}</h3>
            <p className="text-xs text-slate-500">{t('lua.globalHint')}</p>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            {t('lua.lineCount', { count: lineCount })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-1">
            <Sparkles className="h-3.5 w-3.5" /> {t('lua.snippets')}
          </span>
          {SNIPPETS.map((sn) => (
            <button
              key={sn.labelKey}
              type="button"
              onClick={() => insertSnippet(sn.code)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 transition-colors"
            >
              + {t(sn.labelKey)}
            </button>
          ))}
        </div>

        <textarea
          rows={12}
          spellCheck={false}
          value={script}
          onChange={(e) => setScript(e.target.value)}
          onKeyDown={(e) => handleTabIndent(e, script, setScript)}
          placeholder={t('lua.globalPlaceholder')}
          className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-emerald-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />

        {!syntax.ok && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span className="font-mono break-words">{syntax.error}</span>
          </div>
        )}

        {(game.variables.length > 0 || game.zones.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {game.variables.length > 0 && (
              <>
                <span className="text-[11px] font-semibold text-slate-500 mr-0.5">
                  {t('lua.gameVars')}:
                </span>
                {game.variables.map((v) => {
                  const call = `cb.getVar("${escapeLuaString(v.name)}")`;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => insertSnippet(call)}
                      title={call}
                      className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] text-blue-700 hover:bg-blue-100"
                    >
                      {v.name}
                    </button>
                  );
                })}
              </>
            )}
            {game.zones.length > 0 && (
              <>
                <span className="text-[11px] font-semibold text-slate-500 ml-2 mr-0.5">
                  {t('lua.gameZones')}:
                </span>
                {game.zones.map((z) => {
                  const call = `cb.inZone("${escapeLuaString(z.name)}")`;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => insertSnippet(call)}
                      title={call}
                      className="rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 font-mono text-[11px] text-teal-700 hover:bg-teal-100"
                    >
                      {z.name}
                    </button>
                  );
                })}
              </>
            )}
          </div>
        )}
      </section>

      {/* Sandbox test console */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <Terminal className="h-4 w-4 text-slate-600" />
              {t('lua.consoleTitle')}
            </h3>
            <p className="text-xs text-slate-500">{t('lua.consoleHint')}</p>
          </div>
          <button
            type="button"
            onClick={handleRunTest}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Play className="h-3.5 w-3.5" />
            {t('lua.runTest')}
          </button>
        </div>

        <textarea
          rows={3}
          spellCheck={false}
          value={testCode}
          onChange={(e) => setTestCode(e.target.value)}
          onKeyDown={(e) => handleTabIndent(e, testCode, setTestCode)}
          placeholder={t('lua.consolePlaceholder')}
          className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3 font-mono text-xs text-emerald-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />

        {testResult && (
          <div
            className={`rounded-xl border p-3 text-xs space-y-2 ${
              testResult.exec.ok
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              {testResult.exec.ok ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600" />
              )}
              <span>{testResult.exec.ok ? t('lua.testOk') : t('lua.testError')}</span>
            </div>

            {testResult.exec.error && (
              <pre className="whitespace-pre-wrap break-words font-mono text-[11px]">
                {testResult.exec.error}
              </pre>
            )}

            {testResult.exec.logs.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold opacity-75 mb-0.5">
                  {t('lua.testLogs')}:
                </div>
                <pre className="rounded-lg bg-white/80 border border-slate-200 p-2 font-mono text-[11px] whitespace-pre-wrap">
                  {testResult.exec.logs.join('\n')}
                </pre>
              </div>
            )}

            {testResult.newMessages.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold opacity-75 mb-0.5">
                  {t('lua.testMessages')}:
                </div>
                <ul className="space-y-1">
                  {testResult.newMessages.map((m, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg bg-white/80 border border-slate-200 px-2.5 py-1.5"
                    >
                      <span className="font-bold">{m.title}:</span> {m.text}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {testResult.changedVars.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold opacity-75 mb-0.5">
                  {t('lua.testVars')}:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {testResult.changedVars.map((cv) => (
                    <span
                      key={cv.name}
                      className="rounded-md bg-white/80 border border-slate-200 px-2 py-0.5 font-mono text-[11px]"
                    >
                      {cv.name} = {String(cv.value)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Collapsible cb.* API reference */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setShowRef((prev) => !prev)}
          className="w-full flex items-center justify-between px-4 py-3 text-left text-sm font-bold text-slate-900 hover:bg-slate-50"
        >
          <span className="inline-flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-slate-600" />
            {t('lua.apiRefTitle')}
          </span>
          {showRef ? (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {showRef && (
          <div className="border-t border-slate-200 p-4 grid gap-4 md:grid-cols-2">
            {API_GROUPS.map((group) => (
              <div key={group.titleKey} className="space-y-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {t(group.titleKey)}
                </h4>
                <ul className="space-y-1">
                  {group.items.map(([sig, ret]) => (
                    <li
                      key={sig}
                      className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1 text-[11px]"
                    >
                      <code className="font-mono text-slate-800">{sig}</code>
                      <span className="font-mono text-slate-500">{ret}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
