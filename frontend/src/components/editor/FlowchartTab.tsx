import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  XCircle,
} from 'lucide-react';
import {
  analyzeGameFlow,
  type FlowNode,
  type FlowNodeKind,
  type FlowTargetTab,
} from '../../engine/flowAnalysis';
import type { GameDefinition } from '../../engine/schema';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';

interface FlowchartTabProps {
  game: GameDefinition;
  onJumpToTab: (tab: FlowTargetTab) => void;
}

type FlowFilter = 'all' | 'zones' | 'rules' | 'interactive';

const KIND_STYLE: Record<FlowNodeKind, string> = {
  start: 'border-emerald-400 bg-emerald-50 text-emerald-900',
  finish: 'border-emerald-500 bg-emerald-600 text-white',
  zone: 'border-teal-300 bg-teal-50 text-teal-900',
  character: 'border-blue-300 bg-blue-50 text-blue-900',
  item: 'border-amber-300 bg-amber-50 text-amber-900',
  qr: 'border-orange-300 bg-orange-50 text-orange-900',
  input: 'border-violet-300 bg-violet-50 text-violet-900',
  dialog: 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-900',
  minigame: 'border-indigo-300 bg-indigo-50 text-indigo-900',
  timer: 'border-rose-300 bg-rose-50 text-rose-900',
  rule: 'border-slate-300 bg-white text-slate-900',
};

const SOURCE_KINDS = new Set<FlowNodeKind>([
  'start',
  'zone',
  'character',
  'item',
  'qr',
  'timer',
]);

const TARGET_KINDS = new Set<FlowNodeKind>([
  'input',
  'dialog',
  'minigame',
  'finish',
]);

export function FlowchartTab({ game, onJumpToTab }: FlowchartTabProps) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<FlowFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const flow = useMemo(() => analyzeGameFlow(game), [game]);

  const errorCount = flow.issues.filter((i) => i.severity === 'error').length;
  const warnCount = flow.issues.filter((i) => i.severity === 'warning').length;

  const visibleNode = (n: FlowNode) => {
    if (filter === 'all') return true;
    if (filter === 'zones') return n.kind === 'start' || n.kind === 'zone' || n.kind === 'finish';
    if (filter === 'rules') return n.kind === 'rule' || n.kind === 'start' || n.kind === 'finish';
    return (
      n.kind === 'input' ||
      n.kind === 'dialog' ||
      n.kind === 'minigame' ||
      n.kind === 'qr' ||
      n.kind === 'rule'
    );
  };

  const sources = flow.nodes.filter((n) => SOURCE_KINDS.has(n.kind) && visibleNode(n));
  const rules = flow.nodes.filter((n) => n.kind === 'rule' && visibleNode(n));
  const targets = flow.nodes.filter((n) => TARGET_KINDS.has(n.kind) && visibleNode(n));

  const selectedNode = flow.nodes.find((n) => n.id === selectedId) ?? null;

  const relatedIds = useMemo(() => {
    if (!selectedId) return new Set<string>();
    const set = new Set<string>([selectedId]);
    for (const e of flow.edges) {
      if (e.from === selectedId) set.add(e.to);
      if (e.to === selectedId) set.add(e.from);
    }
    return set;
  }, [selectedId, flow.edges]);

  const renderNodeCard = (node: FlowNode) => {
    const isSelected = node.id === selectedId;
    const isRelated = selectedId ? relatedIds.has(node.id) : true;
    const incoming = flow.edges.filter((e) => e.to === node.id).length;
    const outgoing = flow.edges.filter((e) => e.from === node.id).length;

    return (
      <button
        key={node.id}
        type="button"
        onClick={() => setSelectedId(isSelected ? null : node.id)}
        className={`w-full rounded-xl border-2 p-2.5 text-left transition-all ${
          KIND_STYLE[node.kind]
        } ${
          isSelected
            ? 'ring-2 ring-slate-900 scale-[1.01] shadow-md'
            : isRelated
            ? 'hover:shadow-sm'
            : 'opacity-35'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider opacity-70">
              {node.kind}
            </div>
            <div className="truncate text-xs font-bold">{node.label}</div>
            {node.subtitle && (
              <div className="truncate text-[10px] opacity-75">{node.subtitle}</div>
            )}
          </div>
          {node.issueCount > 0 && (
            <span className="shrink-0 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {node.issueCount}
            </span>
          )}
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-[10px] opacity-70 font-mono">
          <span>← {incoming}</span>
          <span>→ {outgoing}</span>
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <GitBranch className="h-4 w-4 text-emerald-600" />
            {t('flow.title')}
          </h2>
          <p className="text-xs text-slate-500">{t('flow.subtitle')}</p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: t('flow.filterAll') },
              { id: 'zones', label: t('flow.filterZones') },
              { id: 'rules', label: t('flow.filterRules') },
              { id: 'interactive', label: t('flow.filterInteractive') },
            ] as Array<{ id: FlowFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                filter === f.id
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Status-Banner */}
      {flow.issues.length === 0 ? (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {t('flow.noIssues')}
        </div>
      ) : (
        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            errorCount > 0
              ? 'border-red-200 bg-red-50/70'
              : 'border-amber-200 bg-amber-50/70'
          }`}
        >
          <div className="text-xs font-bold uppercase tracking-wide text-slate-800">
            {t('flow.issuesSummary', { errors: errorCount, warnings: warnCount })}
          </div>
          <ul className="space-y-1">
            {flow.issues.map((issue, idx) => (
              <li
                key={idx}
                className="flex items-center justify-between gap-2 text-xs text-slate-800"
              >
                <span className="flex items-center gap-1.5">
                  {issue.severity === 'error' ? (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  )}
                  {t(issue.messageKey as TranslationKey, issue.vars)}
                </span>
                {issue.nodeId && (
                  <button
                    type="button"
                    onClick={() => setSelectedId(issue.nodeId ?? null)}
                    className="shrink-0 text-[11px] font-semibold text-slate-700 underline hover:text-slate-900"
                  >
                    {t('flow.highlight')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Ausgewählter Knoten */}
      {selectedNode && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-300 bg-slate-900 px-4 py-3 text-white">
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              {selectedNode.kind}
            </div>
            <div className="text-sm font-bold">{selectedNode.label}</div>
            <div className="mt-1 text-xs text-slate-300">
              {t('flow.connectionsCount', { count: relatedIds.size - 1 })}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onJumpToTab(selectedNode.tab)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600"
          >
            {t('flow.openInTab')} <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 3-Spalten-Flussdiagramm */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            {t('flow.colSources')} ({sources.length})
          </h3>
          <div className="space-y-2">{sources.map(renderNodeCard)}</div>
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            {t('flow.colRules')} ({rules.length})
          </h3>
          <div className="space-y-2">{rules.map(renderNodeCard)}</div>
        </div>

        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            {t('flow.colTargets')} ({targets.length})
          </h3>
          <div className="space-y-2">{targets.map(renderNodeCard)}</div>
        </div>
      </div>

      {/* Verknüpfungsliste für aktiven Knoten */}
      {selectedNode && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
            {t('flow.edgesFor', { name: selectedNode.label })}
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {flow.edges
              .filter((e) => e.from === selectedNode.id || e.to === selectedNode.id)
              .map((edge, idx) => {
                const fromNode = flow.nodes.find((n) => n.id === edge.from);
                const toNode = flow.nodes.find((n) => n.id === edge.to);
                return (
                  <div
                    key={idx}
                    className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                  >
                    <span className="truncate font-semibold text-slate-800">
                      {fromNode?.label ?? edge.from}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate font-semibold text-emerald-700">
                      {toNode?.label ?? edge.to}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
