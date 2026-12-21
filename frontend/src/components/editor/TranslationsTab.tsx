import { useState } from 'react';
import { Languages } from 'lucide-react';
import type { GameContentTranslation, GameDefinition } from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';

interface TranslationsTabProps {
  game: GameDefinition;
  updateGame: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function TranslationsTab({ game, updateGame }: TranslationsTabProps) {
  const { t } = useI18n();
  const [targetLang, setTargetLang] = useState<'en' | 'de'>('en');

  const tr: GameContentTranslation = game.translations?.[targetLang] ?? {};

  const patchTranslation = (
    updater: (prev: GameContentTranslation) => GameContentTranslation
  ) => {
    updateGame((g) => {
      const current = g.translations?.[targetLang] ?? {};
      return {
        ...g,
        translations: {
          ...(g.translations ?? {}),
          [targetLang]: updater(current),
        },
      };
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Languages className="h-4 w-4 text-emerald-600" />
            {t('tr.title')}
          </h2>
          <p className="text-xs text-slate-500">{t('tr.subtitle')}</p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {(['en', 'de'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setTargetLang(lang)}
              className={`rounded-lg px-3 py-1 text-xs font-bold uppercase ${
                targetLang === lang
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {lang === 'en' ? 'English (EN)' : 'Deutsch (DE)'}
            </button>
          ))}
        </div>
      </div>

      {/* Meta */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-slate-900">{t('tr.sectionMeta')}</h3>
        <FieldRow
          original={game.meta.title}
          label={t('editor.overview.gameTitle')}
          value={tr.meta?.title ?? ''}
          onChange={(val) =>
            patchTranslation((p) => ({ ...p, meta: { ...p.meta, title: val } }))
          }
        />
        <FieldRow
          original={game.meta.description}
          label={t('common.description')}
          value={tr.meta?.description ?? ''}
          multiline
          onChange={(val) =>
            patchTranslation((p) => ({ ...p, meta: { ...p.meta, description: val } }))
          }
        />
        <FieldRow
          original={game.meta.defaultFinishMessage ?? ''}
          label={t('editor.overview.finishMessage')}
          value={tr.meta?.defaultFinishMessage ?? ''}
          onChange={(val) =>
            patchTranslation((p) => ({
              ...p,
              meta: { ...p.meta, defaultFinishMessage: val },
            }))
          }
        />
      </section>

      {/* Zonen */}
      {game.zones.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t('editor.tab.zones')}</h3>
          {game.zones.map((z) => (
            <div key={z.id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
              <FieldRow
                original={z.name}
                label={t('common.name')}
                value={tr.zones?.[z.id]?.name ?? ''}
                onChange={(val) =>
                  patchTranslation((p) => ({
                    ...p,
                    zones: {
                      ...p.zones,
                      [z.id]: { ...p.zones?.[z.id], name: val },
                    },
                  }))
                }
              />
              {z.description && (
                <FieldRow
                  original={z.description}
                  label={t('common.description')}
                  value={tr.zones?.[z.id]?.description ?? ''}
                  multiline
                  onChange={(val) =>
                    patchTranslation((p) => ({
                      ...p,
                      zones: {
                        ...p.zones,
                        [z.id]: { ...p.zones?.[z.id], description: val },
                      },
                    }))
                  }
                />
              )}
            </div>
          ))}
        </section>
      )}

      {/* Gegenstände */}
      {game.items.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t('editor.tab.items')}</h3>
          {game.items.map((it) => (
            <div key={it.id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
              <FieldRow
                original={it.name}
                label={t('common.name')}
                value={tr.items?.[it.id]?.name ?? ''}
                onChange={(val) =>
                  patchTranslation((p) => ({
                    ...p,
                    items: {
                      ...p.items,
                      [it.id]: { ...p.items?.[it.id], name: val },
                    },
                  }))
                }
              />
              {it.description && (
                <FieldRow
                  original={it.description}
                  label={t('common.description')}
                  value={tr.items?.[it.id]?.description ?? ''}
                  onChange={(val) =>
                    patchTranslation((p) => ({
                      ...p,
                      items: {
                        ...p.items,
                        [it.id]: { ...p.items?.[it.id], description: val },
                      },
                    }))
                  }
                />
              )}
              {it.commands.map((cmd) => (
                <FieldRow
                  key={cmd.id}
                  original={cmd.label}
                  label={t('tr.commandLabel')}
                  value={tr.items?.[it.id]?.commands?.[cmd.id] ?? ''}
                  onChange={(val) =>
                    patchTranslation((p) => ({
                      ...p,
                      items: {
                        ...p.items,
                        [it.id]: {
                          ...p.items?.[it.id],
                          commands: { ...p.items?.[it.id]?.commands, [cmd.id]: val },
                        },
                      },
                    }))
                  }
                />
              ))}
            </div>
          ))}
        </section>
      )}

      {/* Charaktere */}
      {game.characters.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t('editor.tab.characters')}</h3>
          {game.characters.map((ch) => (
            <div key={ch.id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
              <FieldRow
                original={ch.name}
                label={t('common.name')}
                value={tr.characters?.[ch.id]?.name ?? ''}
                onChange={(val) =>
                  patchTranslation((p) => ({
                    ...p,
                    characters: {
                      ...p.characters,
                      [ch.id]: { ...p.characters?.[ch.id], name: val },
                    },
                  }))
                }
              />
              {ch.description && (
                <FieldRow
                  original={ch.description}
                  label={t('common.description')}
                  value={tr.characters?.[ch.id]?.description ?? ''}
                  onChange={(val) =>
                    patchTranslation((p) => ({
                      ...p,
                      characters: {
                        ...p.characters,
                        [ch.id]: { ...p.characters?.[ch.id], description: val },
                      },
                    }))
                  }
                />
              )}
              {ch.commands.map((cmd) => (
                <FieldRow
                  key={cmd.id}
                  original={cmd.label}
                  label={t('tr.commandLabel')}
                  value={tr.characters?.[ch.id]?.commands?.[cmd.id] ?? ''}
                  onChange={(val) =>
                    patchTranslation((p) => ({
                      ...p,
                      characters: {
                        ...p.characters,
                        [ch.id]: {
                          ...p.characters?.[ch.id],
                          commands: { ...p.characters?.[ch.id]?.commands, [cmd.id]: val },
                        },
                      },
                    }))
                  }
                />
              ))}
            </div>
          ))}
        </section>
      )}

      {/* Aufgaben */}
      {game.tasks.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t('editor.tab.tasks')}</h3>
          {game.tasks.map((tk) => (
            <div key={tk.id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
              <FieldRow
                original={tk.title}
                label={t('common.title')}
                value={tr.tasks?.[tk.id]?.title ?? ''}
                onChange={(val) =>
                  patchTranslation((p) => ({
                    ...p,
                    tasks: {
                      ...p.tasks,
                      [tk.id]: { ...p.tasks?.[tk.id], title: val },
                    },
                  }))
                }
              />
              {tk.description && (
                <FieldRow
                  original={tk.description}
                  label={t('common.description')}
                  value={tr.tasks?.[tk.id]?.description ?? ''}
                  onChange={(val) =>
                    patchTranslation((p) => ({
                      ...p,
                      tasks: {
                        ...p.tasks,
                        [tk.id]: { ...p.tasks?.[tk.id], description: val },
                      },
                    }))
                  }
                />
              )}
            </div>
          ))}
        </section>
      )}

      {/* Minispiele */}
      {game.minigames.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t('editor.tab.minigames')}</h3>
          {game.minigames.map((mg) => (
            <div key={mg.id} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
              <FieldRow
                original={mg.name}
                label={t('common.name')}
                value={tr.minigames?.[mg.id]?.name ?? ''}
                onChange={(val) =>
                  patchTranslation((p) => ({
                    ...p,
                    minigames: {
                      ...p.minigames,
                      [mg.id]: { ...p.minigames?.[mg.id], name: val },
                    },
                  }))
                }
              />
              {mg.prompt && (
                <FieldRow
                  original={mg.prompt}
                  label={t('editor.minigames.promptLabel')}
                  value={tr.minigames?.[mg.id]?.prompt ?? ''}
                  multiline
                  onChange={(val) =>
                    patchTranslation((p) => ({
                      ...p,
                      minigames: {
                        ...p.minigames,
                        [mg.id]: { ...p.minigames?.[mg.id], prompt: val },
                      },
                    }))
                  }
                />
              )}
            </div>
          ))}
        </section>
      )}

      {/* Regel-Nachrichten & Notizen */}
      {game.rules.some((r) =>
        r.actions.some(
          (a) => a.type === 'showMessage' || a.type === 'addNote' || a.type === 'finishGame'
        )
      ) && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{t('tr.sectionRuleMessages')}</h3>
          {game.rules.map((rule) =>
            rule.actions.map((act, idx) => {
              if (
                act.type !== 'showMessage' &&
                act.type !== 'addNote' &&
                act.type !== 'finishGame'
              ) {
                return null;
              }
              const key = `${rule.id}:${idx}`;
              const entry = tr.ruleActions?.[key] ?? {};
              return (
                <div key={key} className="space-y-2 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
                  <div className="text-[11px] font-bold text-slate-500">
                    {rule.name} · {act.type}
                  </div>
                  <FieldRow
                    original={act.title}
                    label={t('common.title')}
                    value={entry.title ?? ''}
                    onChange={(val) =>
                      patchTranslation((p) => ({
                        ...p,
                        ruleActions: {
                          ...p.ruleActions,
                          [key]: { ...entry, title: val },
                        },
                      }))
                    }
                  />
                  {act.type === 'finishGame' ? (
                    <FieldRow
                      original={act.message}
                      label={t('player.messageLabel')}
                      value={entry.message ?? ''}
                      multiline
                      onChange={(val) =>
                        patchTranslation((p) => ({
                          ...p,
                          ruleActions: {
                            ...p.ruleActions,
                            [key]: { ...entry, message: val },
                          },
                        }))
                      }
                    />
                  ) : (
                    <FieldRow
                      original={act.text}
                      label={t('player.messageLabel')}
                      value={entry.text ?? ''}
                      multiline
                      onChange={(val) =>
                        patchTranslation((p) => ({
                          ...p,
                          ruleActions: {
                            ...p.ruleActions,
                            [key]: { ...entry, text: val },
                          },
                        }))
                      }
                    />
                  )}
                </div>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}

function FieldRow({
  label,
  original,
  value,
  multiline,
  onChange,
}: {
  label: string;
  original: string;
  value: string;
  multiline?: boolean;
  onChange: (val: string) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 items-start">
      <div className="rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          {label} (Original)
        </div>
        <div className="mt-0.5 whitespace-pre-wrap">{original || '—'}</div>
      </div>
      {multiline ? (
        <textarea
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={original}
          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
        />
      ) : (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={original}
          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
        />
      )}
    </div>
  );
}
