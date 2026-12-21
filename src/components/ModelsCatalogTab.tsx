import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Eye,
  Filter,
  Info,
  Layers,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { MODELS, governanceData } from '../data/ssot';
import type { EffortLevel, HarnessId, ModelSpec, RoleId } from '../types/schema';
import { HARNESS_STYLES, SEVERITY_LABELS, SEVERITY_STYLES } from './harnessStyles';

interface ModelsCatalogTabProps {
  enabledModelIds: string[];
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
}

interface RoleColumnMeta {
  id: RoleId;
  shortHeader: string;
  fullLabel: string;
  badge: string;
  description: string;
  typicalTasks: string;
}

type SortKey = 'default' | 'reliableContext' | RoleId;
type CapabilityKey = keyof ModelSpec['capabilities'];

const CAPABILITY_BADGES: { key: CapabilityKey; label: string; shortLabel: string; tone: string }[] = [
  {
    key: 'visualUiDebug',
    label: 'Debug UI sur captures',
    shortLabel: 'Captures UI',
    tone: 'border-amber-500/35 bg-amber-500/12 text-amber-200',
  },
  {
    key: 'uiGreenfield',
    label: 'UI / Design Greenfield',
    shortLabel: 'UI Greenfield',
    tone: 'border-indigo-500/35 bg-indigo-500/12 text-indigo-200',
  },
  {
    key: 'massiveContext250kPlus',
    label: 'Contexte fiable > 250K',
    shortLabel: '>250K fiable',
    tone: 'border-cyan-500/35 bg-cyan-500/12 text-cyan-200',
  },
  {
    key: 'cveSecurity',
    label: 'Sécurité / Audit CVE',
    shortLabel: 'Sécu / CVE',
    tone: 'border-rose-500/35 bg-rose-500/12 text-rose-200',
  },
  {
    key: 'lowHallucination',
    label: 'Faible hallucination',
    shortLabel: 'Haute fiabilité',
    tone: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200',
  },
];

const ROLE_COLUMNS: RoleColumnMeta[] = (() => {
  const familyMap = new Map(governanceData.taskFamilies.map((f) => [f.id, f]));
  return [
    {
      id: 'lead',
      shortHeader: 'Lead',
      fullLabel: governanceData.transverseRoles.lead.label,
      badge: 'Rôle transverse',
      description: governanceData.transverseRoles.lead.description,
      typicalTasks:
        'Planification, découpage en lots atomiques, vérification diffs/sorties brutes, arbitrage & maintien des Non-Goals',
    },
    {
      id: 'builders',
      shortHeader: 'Bât.',
      fullLabel: familyMap.get('builders')!.label,
      badge: 'Famille pérenne #1',
      description: familyMap.get('builders')!.description,
      typicalTasks: familyMap.get('builders')!.typicalTasks,
    },
    {
      id: 'ui_systems',
      shortHeader: 'UI/Sy',
      fullLabel: familyMap.get('ui_systems')!.label,
      badge: 'Famille pérenne #2',
      description: familyMap.get('ui_systems')!.description,
      typicalTasks: familyMap.get('ui_systems')!.typicalTasks,
    },
    {
      id: 'surgeons',
      shortHeader: 'Chir.',
      fullLabel: familyMap.get('surgeons')!.label,
      badge: 'Famille pérenne #3',
      description: familyMap.get('surgeons')!.description,
      typicalTasks: familyMap.get('surgeons')!.typicalTasks,
    },
    {
      id: 'data_scouts',
      shortHeader: 'Data',
      fullLabel: familyMap.get('data_scouts')!.label,
      badge: 'Famille pérenne #4',
      description: familyMap.get('data_scouts')!.description,
      typicalTasks: familyMap.get('data_scouts')!.typicalTasks,
    },
    {
      id: 'joker',
      shortHeader: 'Joker',
      fullLabel: familyMap.get('joker')!.label,
      badge: 'Famille pérenne #5',
      description: familyMap.get('joker')!.description,
      typicalTasks: familyMap.get('joker')!.typicalTasks,
    },
    {
      id: 'auditor',
      shortHeader: 'Audit',
      fullLabel: governanceData.transverseRoles.auditor.label,
      badge: 'Rôle transverse',
      description: governanceData.transverseRoles.auditor.description,
      typicalTasks:
        'Revue croisée aveugle (harnais ≠ auteur) sur git diff brut, détection régressions, failles & dérives',
    },
  ];
})();

function ScoreCell({ value, highlighted = false }: { value: number; highlighted?: boolean }) {
  const cls =
    value >= 5
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold'
      : value === 4
        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
        : value === 3
          ? 'bg-slate-500/15 text-slate-300 border-white/10'
          : 'bg-rose-500/12 text-rose-300/80 border-rose-500/20';
  return (
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded border font-mono text-[11px] transition ${cls} ${
        highlighted ? 'ring-2 ring-amber-400/50 ring-offset-1 ring-offset-[#111827]' : ''
      }`}
    >
      {value}
    </span>
  );
}

interface RoleHeaderCellProps {
  role: RoleColumnMeta;
  sortKey: SortKey;
  sortDir: 'desc' | 'asc';
  onSort: (roleId: RoleId) => void;
}

function RoleHeaderCell({ role, sortKey, sortDir, onSort }: RoleHeaderCellProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [tooltipPos, setTooltipPos] = useState<{
    left: number;
    top: number;
    placement: 'above' | 'below';
  } | null>(null);

  const openTooltip = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 288;
    const center = rect.left + rect.width / 2;
    const clampedLeft = Math.max(
      12 + tooltipWidth / 2,
      Math.min(window.innerWidth - 12 - tooltipWidth / 2, center),
    );
    const placeAbove = rect.top > 155;
    setTooltipPos({
      left: clampedLeft,
      top: placeAbove ? rect.top - 10 : rect.bottom + 10,
      placement: placeAbove ? 'above' : 'below',
    });
  };

  const closeTooltip = () => setTooltipPos(null);

  useEffect(() => {
    if (!tooltipPos) return;
    const handleScrollOrResize = () => setTooltipPos(null);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [tooltipPos]);

  const isSorted = sortKey === role.id;

  return (
    <th
      scope="col"
      className="border-b border-white/[0.1] bg-[#0e1420] px-1.5 py-3 text-center align-middle"
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => onSort(role.id)}
        onMouseEnter={openTooltip}
        onMouseLeave={closeTooltip}
        onFocus={openTooltip}
        onBlur={closeTooltip}
        aria-label={`Catégorie ${role.fullLabel} : ${role.description}. Cliquer pour trier.`}
        className={`group inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${
          isSorted
            ? 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/35'
            : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        <span>{role.shortHeader}</span>
        <Info className="h-3 w-3 shrink-0 text-cyan-400/80 transition group-hover:text-cyan-300" />
        {isSorted ? (
          sortDir === 'desc' ? (
            <ArrowDown className="h-2.5 w-2.5 shrink-0 text-amber-300" />
          ) : (
            <ArrowUp className="h-2.5 w-2.5 shrink-0 text-amber-300" />
          )
        ) : (
          <ArrowUpDown className="h-2.5 w-2.5 shrink-0 opacity-35 transition group-hover:opacity-80" />
        )}
      </button>

      {tooltipPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              left: `${tooltipPos.left}px`,
              top: `${tooltipPos.top}px`,
              transform:
                tooltipPos.placement === 'above'
                  ? 'translate(-50%, -100%)'
                  : 'translate(-50%, 0)',
            }}
            className="pointer-events-none fixed z-[100] w-72 rounded-xl border border-cyan-500/35 bg-[#0f172a]/98 p-3.5 text-left shadow-2xl shadow-black/70 backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">{role.fullLabel}</span>
              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-cyan-300">
                {role.badge}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">{role.description}</p>
            <div className="mt-2 border-t border-white/[0.08] pt-1.5 text-[10px] leading-snug text-slate-400">
              <strong className="text-slate-200">Exemples : </strong>
              {role.typicalTasks}
            </div>
            <div className="mt-1.5 font-mono text-[9px] text-amber-300/90">
              Cliquer sur l’en-tête pour trier par ce score (1–5)
            </div>
          </div>,
          document.body,
        )}
    </th>
  );
}

function rankModelsForRole(pool: readonly ModelSpec[], role: RoleId): ModelSpec[] {
  return [...pool].sort((a, b) => {
    const scoreDiff = b.scores[role] - a.scores[role];
    if (scoreDiff !== 0) return scoreDiff;
    const refDiff = Number(b.inReferencePreset) - Number(a.inReferencePreset);
    if (refDiff !== 0) return refDiff;
    return (b.reliableContextK ?? 0) - (a.reliableContextK ?? 0);
  });
}

export function ModelsCatalogTab({
  enabledModelIds,
  onToggleModelInConfig,
}: ModelsCatalogTabProps) {
  // Interactive manual orchestration guide state
  const [guideOpen, setGuideOpen] = useState(true);
  const [selectedTaskRole, setSelectedTaskRole] = useState<RoleId>('builders');
  const [onlyActiveFromConfig, setOnlyActiveFromConfig] = useState(false);

  // Table filter & sort state
  const [modelSearch, setModelSearch] = useState('');
  const [modelHarness, setModelHarness] = useState<HarnessId | 'all'>('all');
  const [modelRoleFilter, setModelRoleFilter] = useState<RoleId | 'all'>('all');
  const [modelEffort, setModelEffort] = useState<EffortLevel | 'all'>('all');
  const [modelMinCtx, setModelMinCtx] = useState<'all' | '250' | '400'>('all');
  const [requiredCaps, setRequiredCaps] = useState<CapabilityKey[]>([]);
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');

  // Expanded operational sheet rows
  const [expandedModelId, setExpandedModelId] = useState<string | null>(null);

  const enabledSet = useMemo(() => new Set(enabledModelIds), [enabledModelIds]);

  const guidePool = useMemo(() => {
    if (!onlyActiveFromConfig) return MODELS;
    return MODELS.filter((m) => enabledSet.has(m.id));
  }, [onlyActiveFromConfig, enabledSet]);

  const activeTaskMeta = useMemo(
    () => ROLE_COLUMNS.find((r) => r.id === selectedTaskRole) ?? ROLE_COLUMNS[1]!,
    [selectedTaskRole],
  );

  const taskRecommendations = useMemo(() => {
    const ranked = rankModelsForRole(guidePool, selectedTaskRole);
    const primary = ranked[0] ?? null;
    const secondary = ranked[1] ?? null;
    const fallbacks = ranked.slice(2, 4);

    // Pick best cross-review auditor from a strictly different harness than the top producer
    let suggestedAuditor: ModelSpec | null = null;
    if (primary && selectedTaskRole !== 'auditor') {
      const distinctPool = guidePool.filter((m) => m.harness !== primary.harness);
      suggestedAuditor = rankModelsForRole(distinctPool, 'auditor')[0] ?? null;
    }

    return { primary, secondary, fallbacks, suggestedAuditor };
  }, [guidePool, selectedTaskRole]);

  const toggleCapability = (cap: CapabilityKey) => {
    setRequiredCaps((prev) =>
      prev.includes(cap) ? prev.filter((c) => c !== cap) : [...prev, cap],
    );
  };

  const handleSort = (nextKey: SortKey) => {
    if (sortKey === nextKey) {
      if (sortDir === 'desc') {
        setSortDir('asc');
      } else {
        setSortKey('default');
        setSortDir('desc');
      }
    } else {
      setSortKey(nextKey);
      setSortDir('desc');
    }
  };

  const resetFilters = () => {
    setModelSearch('');
    setModelHarness('all');
    setModelRoleFilter('all');
    setModelEffort('all');
    setModelMinCtx('all');
    setRequiredCaps([]);
    setOnlyActiveFromConfig(false);
    setSortKey('default');
    setSortDir('desc');
  };

  const hasActiveFilters =
    modelSearch !== '' ||
    modelHarness !== 'all' ||
    modelRoleFilter !== 'all' ||
    modelEffort !== 'all' ||
    modelMinCtx !== 'all' ||
    requiredCaps.length > 0 ||
    onlyActiveFromConfig ||
    sortKey !== 'default';

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    const list = MODELS.filter((m) => {
      if (onlyActiveFromConfig && !enabledSet.has(m.id)) return false;
      if (modelHarness !== 'all' && m.harness !== modelHarness) return false;
      if (modelRoleFilter !== 'all' && m.scores[modelRoleFilter] < 4) return false;
      if (modelEffort !== 'all' && !m.supportedEfforts.includes(modelEffort)) return false;
      if (modelMinCtx !== 'all' && (m.reliableContextK ?? 0) < Number(modelMinCtx)) return false;
      if (requiredCaps.some((cap) => !m.capabilities[cap])) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.harness.toLowerCase().includes(q) ||
        m.rationale.toLowerCase().includes(q) ||
        m.compactLimit.toLowerCase().includes(q) ||
        m.aliases.some((a) => a.toLowerCase().includes(q)) ||
        m.pitfalls.some((p) => p.summary.toLowerCase().includes(q))
      );
    });

    if (sortKey === 'default') return list;

    return [...list].sort((a, b) => {
      const valA = sortKey === 'reliableContext' ? (a.reliableContextK ?? 0) : a.scores[sortKey];
      const valB = sortKey === 'reliableContext' ? (b.reliableContextK ?? 0) : b.scores[sortKey];
      const diff = sortDir === 'desc' ? valB - valA : valA - valB;
      if (diff !== 0) return diff;
      return (b.reliableContextK ?? 0) - (a.reliableContextK ?? 0);
    });
  }, [
    modelSearch,
    onlyActiveFromConfig,
    enabledSet,
    modelHarness,
    modelRoleFilter,
    modelEffort,
    modelMinCtx,
    requiredCaps,
    sortKey,
    sortDir,
  ]);

  const getEffortHint = (model: ModelSpec, role: RoleId) =>
    model.recommendedEfforts[role] ?? `${model.defaultEffort} (défaut)`;

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6">
      {/* Page Title & Quick Context Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-emerald-400">
              Aide à l’orchestration manuelle · SSOT {governanceData.updatedAt}
            </span>
          </div>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-white">
            Modèles &amp; Capacités — Choisir le bon agent pour chaque tâche
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Survolez chaque catégorie (Lead, Bât., UI/Sy, Chir., Data, Joker, Audit) pour voir son périmètre, cliquez sur un en-tête pour trier ou sur une ligne pour consulter les pièges et efforts recommandés.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyActiveFromConfig((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              onlyActiveFromConfig
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-200'
                : 'border-white/10 bg-[#111827] text-slate-300 hover:border-white/20 hover:text-white'
            }`}
            title="Filtrer l'assistant et le tableau uniquement sur les modèles cochés dans le Configurateur .md"
          >
            <Layers className="h-3.5 w-3.5 text-amber-400" />
            <span>
              Ma pile active ({enabledModelIds.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
          >
            <Compass className="h-3.5 w-3.5 text-emerald-400" />
            <span>{guideOpen ? 'Masquer l’assistant' : 'Assistant de choix'}</span>
            {guideOpen ? (
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 opacity-70" />
            )}
          </button>
        </div>
      </div>

      {/* SECTION 1: INTERACTIVE MANUAL ORCHESTRATION ASSISTANT */}
      {guideOpen && (
        <section className="mb-5 rounded-xl border border-white/[0.08] bg-[#111827] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Quelle tâche souhaitez-vous confier ?
              </h3>
            </div>
            <span className="font-mono text-[11px] text-slate-400">
              Classement dynamique sur {onlyActiveFromConfig ? `votre pile active (${guidePool.length})` : `tout le catalogue (${guidePool.length})`}
            </span>
          </div>

          {/* 7 Role Selector Pills */}
          <div className="flex flex-wrap gap-1.5">
            {ROLE_COLUMNS.map((role) => {
              const selected = role.id === selectedTaskRole;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedTaskRole(role.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    selected
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200 shadow-xs'
                      : 'border-white/[0.07] bg-[#161E2E]/70 text-slate-300 hover:border-white/15 hover:text-white'
                  }`}
                >
                  {role.fullLabel}
                </button>
              );
            })}
          </div>

          {/* Selected Role Scope + Top Agents & Cross-Review Recommendation */}
          <div className="mt-3.5 grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Scope & Quick Action */}
            <div className="rounded-lg border border-white/[0.06] bg-[#0e1420] p-3.5 lg:col-span-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{activeTaskMeta.fullLabel}</span>
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                  {activeTaskMeta.badge}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                {activeTaskMeta.description}
              </p>
              <p className="mt-2 text-[11px] text-slate-400">
                <strong className="text-slate-200">Cas typiques : </strong>
                {activeTaskMeta.typicalTasks}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSortKey(selectedTaskRole);
                  setSortDir('desc');
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200 transition hover:bg-cyan-500/20"
              >
                <ArrowDown className="h-3 w-3" />
                Trier le tableau sur « {activeTaskMeta.shortHeader} »
              </button>
            </div>

            {/* Recommended Primary & Runner-up */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
              {[
                { label: '#1 Recommandé', model: taskRecommendations.primary, accent: 'border-emerald-500/35 bg-emerald-500/[0.06]' },
                { label: '#2 Alternative / Repli', model: taskRecommendations.secondary, accent: 'border-cyan-500/25 bg-cyan-500/[0.05]' },
              ].map((slot) => {
                const m = slot.model;
                const style = m ? HARNESS_STYLES[m.harness] : null;
                return (
                  <div
                    key={slot.label}
                    className={`flex flex-col justify-between rounded-lg border p-3 ${slot.accent}`}
                  >
                    {m && style ? (
                      <>
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                              {slot.label}
                            </span>
                            <ScoreCell value={m.scores[selectedTaskRole]} />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-white">{m.id}</span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] ${style.pill}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                              {m.harness}
                            </span>
                          </div>
                          <div className="mt-2 space-y-1 text-[11px]">
                            <div className="text-slate-300">
                              <span className="text-slate-400">Effort : </span>
                              <code className="font-mono text-amber-300">
                                {getEffortHint(m, selectedTaskRole)}
                              </code>
                            </div>
                            <div className="text-slate-300">
                              <span className="text-slate-400">Contexte fiable : </span>
                              <span className="font-mono text-cyan-300">
                                {m.reliableContextK ? `≤${m.reliableContextK}K` : 'N/D'}
                              </span>
                              {m.pricingCliffK && (
                                <span className="ml-1.5 rounded bg-rose-500/15 px-1 py-0.5 font-mono text-[9px] text-rose-300">
                                  falaise {m.pricingCliffK}K
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <p className="mt-2 border-t border-white/[0.06] pt-2 text-[10px] leading-snug text-slate-400">
                          <strong className="text-slate-300">Garde-fou : </strong>
                          {m.compactLimit}
                        </p>
                      </>
                    ) : (
                      <div className="text-xs text-slate-400">
                        Aucun modèle disponible dans le filtre actuel.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Cross-Review Auditor Pair + Fallbacks */}
            <div className="flex flex-col justify-between rounded-lg border border-white/[0.07] bg-[#0e1420] p-3 lg:col-span-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {selectedTaskRole === 'auditor'
                      ? 'Règle de revue croisée'
                      : 'Revue croisée (harnais ≠)'}
                  </span>
                </div>

                {selectedTaskRole === 'auditor' ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                    Toujours lancer l’auditeur sur un <strong>harnais distinct du worker auteur</strong>, en session vierge lecture seule sur le <code className="font-mono text-amber-300">git diff</code> brut (0 résumé narratif).
                  </p>
                ) : taskRecommendations.suggestedAuditor && taskRecommendations.primary ? (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-white">
                        {taskRecommendations.suggestedAuditor.id}
                      </span>
                      <ScoreCell value={taskRecommendations.suggestedAuditor.scores.auditor} />
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="text-slate-400">Audite</span>
                      <span className="font-mono text-slate-300">
                        {taskRecommendations.primary.harness}
                      </span>
                      <span className="text-slate-500">→</span>
                      <span
                        className={`rounded-full border px-1.5 py-0.5 font-mono ${
                          HARNESS_STYLES[taskRecommendations.suggestedAuditor.harness].pill
                        }`}
                      >
                        {taskRecommendations.suggestedAuditor.harness}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      <span className="text-slate-400">Effort : </span>
                      <code className="font-mono text-amber-300">
                        {getEffortHint(taskRecommendations.suggestedAuditor, 'auditor')}
                      </code>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-amber-300/90">
                    Activez au moins 2 harnais distincts pour obtenir une paire de revue croisée indépendante.
                  </p>
                )}
              </div>

              {taskRecommendations.fallbacks.length > 0 && (
                <div className="mt-2.5 border-t border-white/[0.06] pt-2 text-[10px] text-slate-400">
                  <span className="font-semibold text-slate-300">Autres options : </span>
                  {taskRecommendations.fallbacks
                    .map((f) => `${f.id} (${f.scores[selectedTaskRole]}/5)`)
                    .join(' · ')}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SECTION 2: FILTER BAR + FROZEN-HEADER COMPARATIVE TABLE */}
      <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#111827] shadow-xl">
        {/* Filters Bar */}
        <div className="space-y-3 border-b border-white/[0.08] bg-[#161E2E] p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] max-w-xs flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                placeholder="Modèle, fournisseur, benchmark, piège..."
                className="w-full rounded-lg border border-white/10 bg-[#0B0F17] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-500/50"
              />
            </div>

            <select
              value={modelHarness}
              onChange={(e) => setModelHarness(e.target.value as HarnessId | 'all')}
              className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500/50"
            >
              <option value="all">Tous les harnais</option>
              {governanceData.harnesses.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>

            <select
              value={modelRoleFilter}
              onChange={(e) => setModelRoleFilter(e.target.value as RoleId | 'all')}
              className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500/50"
            >
              <option value="all">Tous les rôles</option>
              {ROLE_COLUMNS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fullLabel} (≥4)
                </option>
              ))}
            </select>

            <select
              value={modelMinCtx}
              onChange={(e) => setModelMinCtx(e.target.value as 'all' | '250' | '400')}
              className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500/50"
            >
              <option value="all">Tout contexte fiable</option>
              <option value="250">Fiable ≥ 250K</option>
              <option value="400">Fiable ≥ 400K</option>
            </select>

            <select
              value={modelEffort}
              onChange={(e) => setModelEffort(e.target.value as EffortLevel | 'all')}
              className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none focus:border-cyan-500/50"
            >
              <option value="all">Tout effort</option>
              {(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as EffortLevel[]).map(
                (e) => (
                  <option key={e} value={e}>
                    Supporte {e}
                  </option>
                ),
              )}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.08] hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Réinitialiser
              </button>
            )}

            <span className="ml-auto font-mono text-[11px] text-slate-400">
              {filteredModels.length}/{MODELS.length} modèles
            </span>
          </div>

          {/* Capability Quick-Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Filter className="h-3 w-3" />
              Capacités :
            </span>
            {CAPABILITY_BADGES.map((cap) => {
              const active = requiredCaps.includes(cap.key);
              return (
                <button
                  key={cap.key}
                  type="button"
                  onClick={() => toggleCapability(cap.key)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                    active
                      ? cap.tone
                      : 'border-white/10 bg-[#0B0F17]/70 text-slate-400 hover:border-white/20 hover:text-slate-200'
                  }`}
                >
                  {cap.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dedicated Scrollable Table Viewport with Frozen Column Header */}
        <div className="max-h-[calc(100vh-145px)] min-h-[420px] overflow-auto">
          <table className="w-full min-w-[1120px] border-separate border-spacing-0 text-left text-xs">
            <thead className="sticky top-0 z-20 bg-[#0e1420] shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
              <tr className="text-[10px] uppercase tracking-wider text-slate-400">
                <th
                  scope="col"
                  className="border-b border-white/[0.1] bg-[#0e1420] px-4 py-3 text-left"
                >
                  Modèle &amp; Harnais
                </th>
                <th
                  scope="col"
                  className="border-b border-white/[0.1] bg-[#0e1420] px-3 py-3 text-left"
                >
                  Efforts
                </th>
                <th
                  scope="col"
                  className="border-b border-white/[0.1] bg-[#0e1420] px-3 py-3 text-left"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('reliableContext')}
                    className={`inline-flex items-center gap-1 rounded px-1 py-0.5 uppercase tracking-wider transition ${
                      sortKey === 'reliableContext'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <span>Contexte fiable</span>
                    {sortKey === 'reliableContext' ? (
                      sortDir === 'desc' ? (
                        <ArrowDown className="h-3 w-3" />
                      ) : (
                        <ArrowUp className="h-3 w-3" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 opacity-40" />
                    )}
                  </button>
                </th>

                {ROLE_COLUMNS.map((role) => (
                  <RoleHeaderCell
                    key={role.id}
                    role={role}
                    sortKey={sortKey}
                    sortDir={sortDir}
                    onSort={(r) => handleSort(r)}
                  />
                ))}

                <th
                  scope="col"
                  className="border-b border-white/[0.1] bg-[#0e1420] px-4 py-3 text-left"
                >
                  Synthèse factuelle &amp; Fiche
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredModels.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-6 py-10 text-center text-xs text-slate-400">
                    Aucun modèle ne correspond à ces filtres.{' '}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="ml-1 font-medium text-cyan-300 underline hover:text-cyan-200"
                    >
                      Réinitialiser les filtres
                    </button>
                  </td>
                </tr>
              ) : (
                filteredModels.map((m) => {
                  const style = HARNESS_STYLES[m.harness];
                  const isExpanded = expandedModelId === m.id;
                  const isInConfig = enabledSet.has(m.id);

                  return (
                    <Fragment key={m.id}>
                      <tr
                        onClick={() => setExpandedModelId(isExpanded ? null : m.id)}
                        className={`cursor-pointer transition ${
                          isExpanded
                            ? 'bg-white/[0.045]'
                            : 'hover:bg-white/[0.025]'
                        }`}
                      >
                        <td className="border-b border-white/[0.06] px-4 py-3 align-top">
                          <div className="flex items-start gap-2">
                            <span className="mt-0.5 text-slate-500">
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-amber-400" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-semibold text-white">
                                  {m.id}
                                </span>
                                {isInConfig && (
                                  <span
                                    className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] text-amber-300"
                                    title="Actif dans votre Configurateur .md"
                                  >
                                    Actif
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${style.pill}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                                  {m.harness}
                                </span>
                                <span className="text-[10px] text-slate-500">{m.provider}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="max-w-[155px] border-b border-white/[0.06] px-3 py-3 align-top font-mono text-[10px] text-slate-300">
                          <div>{m.supportedEfforts.join(', ')}</div>
                          {m.avoidEfforts.length > 0 && (
                            <div className="mt-1 text-rose-300/90">
                              Éviter : {m.avoidEfforts.map((a) => a.effort).join(', ')}
                            </div>
                          )}
                        </td>

                        <td className="max-w-[200px] border-b border-white/[0.06] px-3 py-3 align-top text-[11px] text-slate-300">
                          <div className="font-mono text-cyan-300">{m.reliableContextLabel}</div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            Annoncé : {m.announcedContextLabel}
                          </div>
                          {m.pricingCliffK && (
                            <span className="mt-1 inline-block rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[9px] text-rose-300">
                              Falaise tarifaire &gt;{m.pricingCliffK}K
                            </span>
                          )}
                        </td>

                        {ROLE_COLUMNS.map((role) => (
                          <td
                            key={role.id}
                            className="border-b border-white/[0.06] px-1.5 py-3 text-center align-top"
                          >
                            <ScoreCell
                              value={m.scores[role.id]}
                              highlighted={sortKey === role.id || (guideOpen && selectedTaskRole === role.id)}
                            />
                          </td>
                        ))}

                        <td className="max-w-[330px] border-b border-white/[0.06] px-4 py-3 align-top text-[11px] leading-relaxed text-slate-300">
                          <p>{m.rationale}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            {CAPABILITY_BADGES.filter((c) => m.capabilities[c.key]).map((c) => (
                              <span
                                key={c.key}
                                className={`rounded border px-1.5 py-0.2 text-[9px] font-medium ${c.tone}`}
                              >
                                {c.shortLabel}
                              </span>
                            ))}
                            {m.pitfalls.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.2 font-mono text-[9px] text-rose-300">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {m.pitfalls.length} piège{m.pitfalls.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          {m.uncertainFields.length > 0 && (
                            <p className="mt-1 text-[10px] text-amber-300/85">
                              Non documenté : {m.uncertainFields.join(' · ')}
                            </p>
                          )}
                        </td>
                      </tr>

                      {/* EXPANDED OPERATIONAL MODEL SHEET */}
                      {isExpanded && (
                        <tr className="bg-[#0b111d]">
                          <td colSpan={11} className="border-b border-white/[0.1] px-5 py-4">
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                              {/* Left: Recommended & Avoided Efforts + Compact Rule */}
                              <div className="space-y-3 lg:col-span-5">
                                <div className="rounded-lg border border-white/[0.07] bg-[#111827] p-3">
                                  <div className="mb-2 flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                                      <Wrench className="h-3.5 w-3.5" />
                                      Efforts recommandés par rôle
                                    </span>
                                    <span className="font-mono text-[10px] text-slate-400">
                                      Défaut : {m.defaultEffort}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {ROLE_COLUMNS.filter((r) => m.recommendedEfforts[r.id]).map(
                                      (r) => (
                                        <span
                                          key={r.id}
                                          className="rounded-md border border-white/10 bg-[#0e1420] px-2 py-1 text-[11px] text-slate-200"
                                        >
                                          <strong className="text-slate-400">{r.shortHeader} :</strong>{' '}
                                          <code className="font-mono text-amber-300">
                                            {m.recommendedEfforts[r.id]}
                                          </code>
                                        </span>
                                      ),
                                    )}
                                  </div>

                                  {m.avoidEfforts.length > 0 && (
                                    <div className="mt-2.5 space-y-1 border-t border-white/[0.06] pt-2">
                                      {m.avoidEfforts.map((av) => (
                                        <div
                                          key={av.effort}
                                          className="rounded border border-rose-500/25 bg-rose-500/[0.07] px-2.5 py-1.5 text-[11px] text-rose-200"
                                        >
                                          <strong className="font-mono">Éviter {av.effort} :</strong>{' '}
                                          {av.reason}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="rounded-lg border border-white/[0.07] bg-[#111827] p-3 text-[11px]">
                                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                                    Règle compacte à retenir (contrat)
                                  </div>
                                  <p className="mt-1 font-mono text-[11px] text-slate-200">
                                    {m.compactLimit}
                                  </p>
                                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[10px] text-slate-400">
                                    <span>
                                      Harnais compatibles :{' '}
                                      <code className="font-mono text-slate-200">
                                        {m.compatibleHarnesses.join(', ')}
                                      </code>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleModelInConfig(m.id, m.harness);
                                      }}
                                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-sans text-[11px] font-medium transition ${
                                        isInConfig
                                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                                          : 'border-amber-500/40 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
                                      }`}
                                    >
                                      {isInConfig ? (
                                        <>
                                          <Check className="h-3 w-3" />
                                          Dans le Configurateur .md (retirer)
                                        </>
                                      ) : (
                                        <>
                                          <Plus className="h-3 w-3" />
                                          Ajouter au Configurateur .md
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* Right: Detailed Field Pitfalls & Rules */}
                              <div className="lg:col-span-7">
                                <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                  Pièges &amp; limites terrain sourcés ({m.pitfalls.length})
                                </div>
                                {m.pitfalls.length === 0 ? (
                                  <div className="rounded-lg border border-white/[0.07] bg-[#111827] p-3 text-xs text-slate-400">
                                    Aucun piège critique spécifique recensé au-delà de la limite compacte.
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {m.pitfalls.map((p) => (
                                      <div
                                        key={p.id}
                                        className="rounded-lg border border-white/[0.08] bg-[#111827] p-3 text-xs"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex items-center gap-1.5">
                                            <span
                                              className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase ${SEVERITY_STYLES[p.severity]}`}
                                            >
                                              {SEVERITY_LABELS[p.severity]}
                                            </span>
                                            <span className="font-semibold text-white">
                                              {p.summary}
                                            </span>
                                          </div>
                                          {p.issueRef && (
                                            <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                                              {p.issueRef}
                                            </span>
                                          )}
                                        </div>
                                        <p className="mt-1 text-[11px] text-slate-400">
                                          <strong className="text-slate-300">Impact : </strong>
                                          {p.impact}
                                        </p>
                                        <p className="mt-1.5 rounded border border-emerald-500/20 bg-emerald-500/[0.06] px-2.5 py-1 text-[11px] text-emerald-200">
                                          <strong>Règle opérationnelle : </strong>
                                          {p.rule}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Score Legend Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0e1420] px-4 py-2.5 text-[11px] text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-slate-500" />
              Barème factuel (Rapport 02) :
            </span>
            <span className="inline-flex items-center gap-1">
              <ScoreCell value={5} /> Référence
            </span>
            <span className="inline-flex items-center gap-1">
              <ScoreCell value={4} /> Très solide
            </span>
            <span className="inline-flex items-center gap-1">
              <ScoreCell value={3} /> Dépannage / cadré
            </span>
            <span className="inline-flex items-center gap-1">
              <ScoreCell value={2} /> Déconseillé
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-500">
            Cliquer sur une ligne pour ouvrir la fiche complète · En-têtes figés au défilement
          </span>
        </div>
      </div>
    </div>
  );
}
