import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react';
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
  Filter,
  GitCompareArrows,
  Info,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import { MODELS, governanceData } from '../data/ssot';
import type { EffortLevel, HarnessId, ModelSpec, RoleId } from '../types/schema';
import {
  getRecommendedEffort,
  rankAuditorsForProducer,
  rankModelsForRole,
} from '../engine/ranking';
import { HARNESS_STYLES, SEVERITY_LABELS, SEVERITY_STYLES } from './harnessStyles';
import { IssueRefLinks } from './IssueRefLinks';
import { useModalDialog } from './useModalDialog';

interface ModelsCatalogTabProps {
  enabledModelIds: string[];
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
}

interface RoleColumnMeta {
  id: RoleId;
  shortHeader: string;
  /** Une ligne, affichée sous le nom du rôle dans l'assistant. */
  hint: string;
  fullLabel: string;
  badge: string;
  description: string;
  typicalTasks: string;
}

type SortKey = 'default' | 'reliableContext' | RoleId;
type CapabilityKey = keyof ModelSpec['capabilities'];

const MAX_COMPARE = 3;

const sheetId = (modelId: string) => `model-sheet-${modelId}`;
const sheetTriggerId = (modelId: string) => `model-sheet-trigger-${modelId}`;

const SUBSCRIPTIONS = new Map(governanceData.harnesses.map((h) => [h.id, h]));

const DATA_DATE = new Date(`${governanceData.updatedAt}T00:00:00Z`).toLocaleDateString('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const CAPABILITY_BADGES: { key: CapabilityKey; label: string }[] = [
  {
    key: 'visualUiDebug',
    label: 'Debug UI sur captures',
  },
  {
    key: 'uiGreenfield',
    label: 'UI / Design Greenfield',
  },
  {
    key: 'massiveContext250kPlus',
    label: 'Contexte fiable > 250K',
  },
  {
    key: 'cveSecurity',
    label: 'Sécurité / Audit CVE',
  },
  {
    key: 'lowHallucination',
    label: 'Faible hallucination',
  },
];

const RAW_QUICK_COMPARE_PRESETS: { label: string; ids: string[] }[] = [
  {
    label: 'Duel Leads (Opus vs GPT-6.3 vs Carbon)',
    ids: ['claude-opus-5-5', 'gpt-6.3-astra', 'gemini-4-carbon'],
  },
  {
    label: 'Duel UI & Code (Sonnet vs Helium vs Astra)',
    ids: ['claude-sonnet-5-5', 'gemini-helium', 'gpt-6.3-astra'],
  },
];

/**
 * Raccourcis de comparaison : seuls les ID existants dans le SSOT sont conservés, et un preset
 * dont le contenu (ensemble d'ID) est identique à un preset précédent n'est pas affiché.
 */
export function buildQuickComparePresets(
  presets: readonly { label: string; ids: string[] }[],
  knownIds: ReadonlySet<string>,
): { label: string; ids: string[] }[] {
  const seen = new Set<string>();
  const result: { label: string; ids: string[] }[] = [];
  for (const preset of presets) {
    const ids = preset.ids.filter((id) => knownIds.has(id)).slice(0, MAX_COMPARE);
    if (ids.length < 2) continue;
    const key = [...ids].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ label: preset.label, ids });
  }
  return result;
}

const QUICK_COMPARE_PRESETS = buildQuickComparePresets(
  RAW_QUICK_COMPARE_PRESETS,
  new Set(MODELS.map((m) => m.id)),
);

const ROLE_COLUMNS: RoleColumnMeta[] = (() => {
  const familyMap = new Map(governanceData.taskFamilies.map((f) => [f.id, f]));
  return [
    {
      id: 'lead',
      shortHeader: 'Lead',
      hint: 'Planifier, découper, arbitrer',
      fullLabel: governanceData.transverseRoles.lead.label,
      badge: 'Rôle transverse',
      description: governanceData.transverseRoles.lead.description,
      typicalTasks:
        'Planification, découpage en lots atomiques, vérification diffs/sorties brutes, arbitrage & maintien des Non-Goals',
    },
    {
      id: 'builders',
      shortHeader: 'Bâtisseurs',
      hint: 'Coder sur plusieurs fichiers, backend',
      fullLabel: familyMap.get('builders')!.label,
      badge: 'Famille pérenne #1',
      description: familyMap.get('builders')!.description,
      typicalTasks: familyMap.get('builders')!.typicalTasks,
    },
    {
      id: 'ui_systems',
      shortHeader: 'UI & Systèmes',
      hint: 'Créer une interface, migrer un système',
      fullLabel: familyMap.get('ui_systems')!.label,
      badge: 'Famille pérenne #2',
      description: familyMap.get('ui_systems')!.description,
      typicalTasks: familyMap.get('ui_systems')!.typicalTasks,
    },
    {
      id: 'surgeons',
      shortHeader: 'Chirurgiens',
      hint: 'Corriger un point précis, sécurité, tests',
      fullLabel: familyMap.get('surgeons')!.label,
      badge: 'Famille pérenne #3',
      description: familyMap.get('surgeons')!.description,
      typicalTasks: familyMap.get('surgeons')!.typicalTasks,
    },
    {
      id: 'data_scouts',
      shortHeader: 'Data & Éclaireurs',
      hint: 'SQL, scripts, exploration rapide',
      fullLabel: familyMap.get('data_scouts')!.label,
      badge: 'Famille pérenne #4',
      description: familyMap.get('data_scouts')!.description,
      typicalTasks: familyMap.get('data_scouts')!.typicalTasks,
    },
    {
      id: 'joker',
      shortHeader: 'Joker',
      hint: 'Très gros contexte, audit CVE, impasse',
      fullLabel: familyMap.get('joker')!.label,
      badge: 'Famille pérenne #5',
      description: familyMap.get('joker')!.description,
      typicalTasks: familyMap.get('joker')!.typicalTasks,
    },
    {
      id: 'auditor',
      shortHeader: 'Auditeurs',
      hint: 'Relire le code d’un autre fournisseur',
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
      ? 'bg-score-5-bg text-score-5-text border-score-5-border font-semibold'
      : value === 4
        ? 'bg-score-4-bg text-score-4-text border-score-4-border'
        : value === 3
          ? 'bg-score-3-bg text-score-3-text border-score-3-border'
          : 'bg-score-low-bg text-score-low-text border-score-low-border';
  return (
    <span
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-sm tabular-nums transition ${cls} ${
        highlighted ? 'ring-2 ring-action/60 ring-offset-1 ring-offset-surface' : ''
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
  const tooltipId = useId();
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
      aria-sort={isSorted ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
      className="border-b border-border bg-bg px-1 py-2 text-center align-bottom"
    >
      <div className="flex flex-col items-center gap-0.5">
        <button
          type="button"
          onClick={() => onSort(role.id)}
          className={`inline-flex min-h-8 items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-semibold leading-tight transition ${
            isSorted
              ? 'bg-action-surface text-action-text ring-1 ring-action/50'
              : 'text-ink-strong hover:bg-white/[0.06] hover:text-ink'
          }`}
        >
          <span>{role.shortHeader}</span>
          {isSorted ? (
            sortDir === 'desc' ? (
              <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
            )
          ) : (
            <ArrowUpDown className="h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
          )}
        </button>
        <button
          ref={triggerRef}
          type="button"
          onClick={openTooltip}
          onMouseEnter={openTooltip}
          onMouseLeave={closeTooltip}
          onFocus={openTooltip}
          onBlur={closeTooltip}
          onKeyDown={(e) => {
            if (e.key === 'Escape') closeTooltip();
          }}
          aria-label={`Définition : ${role.fullLabel}`}
          aria-describedby={tooltipPos ? tooltipId : undefined}
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink-muted transition hover:bg-white/[0.06] hover:text-ink"
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {tooltipPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            id={tooltipId}
            style={{
              left: `${tooltipPos.left}px`,
              top: `${tooltipPos.top}px`,
              transform:
                tooltipPos.placement === 'above'
                  ? 'translate(-50%, -100%)'
                  : 'translate(-50%, 0)',
            }}
            className="pointer-events-none fixed z-[100] w-72 rounded-xl border border-border-strong bg-surface/98 p-3.5 text-left shadow-2xl shadow-black/80 backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ink">{role.fullLabel}</span>
              <span className="rounded bg-surface-active px-1.5 py-0.5 text-xs font-medium uppercase tracking-wider text-ink-secondary">
                {role.badge}
              </span>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-secondary">{role.description}</p>
            <div className="mt-2 border-t border-border-subtle pt-1.5 text-xs leading-snug text-ink-muted">
              <strong className="text-ink">Exemples : </strong>
              {role.typicalTasks}
            </div>
          </div>,
          document.body,
        )}
    </th>
  );
}

/** Synthèse sourcée d'un modèle : ligne dédiée en vue complète, haut de fiche en vue essentielle. */
function ModelSynthesis({ model }: { model: ModelSpec }) {
  return (
    <div className="text-sm leading-relaxed text-ink-secondary">
      <p className="max-w-[110ch]">{model.rationale}</p>
      <ul aria-label="Capacités clés" className="mt-2 flex flex-wrap gap-1.5">
        {CAPABILITY_BADGES.filter((c) => model.capabilities[c.key]).map((c) => (
          <li
            key={c.key}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-white/[0.04] px-2 py-0.5 text-xs text-ink-strong"
          >
            <Check className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
            {c.label}
          </li>
        ))}
      </ul>
      {model.uncertainFields.length > 0 && (
        <p className="mt-1.5 text-[13px] text-warning-text">
          Non documenté : {model.uncertainFields.join(' · ')}
        </p>
      )}
    </div>
  );
}

interface ModelCompareModalProps {
  models: ModelSpec[];
  enabledSet: Set<string>;
  onClose: () => void;
  onRemoveModel: (modelId: string) => void;
  onToggleInConfig: (modelId: string, harness: HarnessId) => void;
}

function ModelCompareModal({
  models,
  enabledSet,
  onClose,
  onRemoveModel,
  onToggleInConfig,
}: ModelCompareModalProps) {
  const dialogRef = useModalDialog(onClose, {
    fallbackFocus: () => document.querySelector<HTMLElement>('[data-compare-dock]'),
  });
  const titleId = useId();

  const maxReliableCtx = Math.max(...models.map((m) => m.reliableContextK ?? 0), 200);
  const distinctHarnesses = new Set(models.map((m) => m.harness));
  const crossReviewValid = distinctHarnesses.size >= 2;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl shadow-black/80"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface-active px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface">
              <GitCompareArrows className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            </div>
            <div>
              <h3 id={titleId} className="text-base font-semibold text-ink">
                Comparateur côte à côte ({models.length} modèles)
              </h3>
              <p className="text-[13px] text-ink-muted">
                Les meilleurs scores sur chaque axe sont mis en avant.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] font-medium ${
                crossReviewValid
                  ? 'border-border-strong bg-surface text-ink-strong'
                  : 'border-warning/40 bg-warning/12 text-warning-text'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {crossReviewValid
                ? `${distinctHarnesses.size} harnais distincts · Revue croisée valide`
                : 'Même harnais · Revue croisée biaisée'}
            </span>
            <button
              type="button"
              onClick={onClose}
              data-autofocus=""
              className="rounded-lg border border-border bg-surface p-1.5 text-ink-muted transition hover:border-border-strong hover:text-ink"
              aria-label="Fermer le comparateur"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Modal Body — Independent Scroll */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr>
                  <th className="w-44 border-b border-border pb-3 pr-4 align-bottom text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Critère
                  </th>
                  {models.map((m) => {
                    const style = HARNESS_STYLES[m.harness];
                    const isInConfig = enabledSet.has(m.id);
                    return (
                      <th
                        key={m.id}
                        className="border-b border-border px-3 pb-3 align-top"
                      >
                        <div className="rounded-xl bg-bg p-3">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-sm font-bold text-ink">
                              {m.id}
                            </span>
                            {models.length > 2 && (
                              <button
                                type="button"
                                onClick={() => onRemoveModel(m.id)}
                                className="rounded p-0.5 text-ink-muted hover:bg-white/10 hover:text-ink"
                                title={`Retirer ${m.id}`}
                                aria-label={`Retirer ${m.id} de la comparaison`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs ${style.pill}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                              {m.harness}
                            </span>
                            <span className="text-xs font-normal text-ink-muted">
                              {m.provider}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleInConfig(m.id, m.harness)}
                            className={`mt-2.5 inline-flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[13px] font-medium transition ${
                              isInConfig
                                ? 'border-action/45 bg-action-surface text-action-text-strong hover:bg-action-surface/70'
                                : 'border-border bg-surface text-ink-secondary hover:border-action/45 hover:text-ink'
                            }`}
                          >
                            {isInConfig ? (
                              <>
                                <Check className="h-3 w-3 text-action" aria-hidden="true" />
                                Actif dans Configurateur
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3" />
                                Activer dans Configurateur
                              </>
                            )}
                          </button>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-border-subtle">
                {/* Contexte fiable */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">
                    Contexte fiable
                  </td>
                  {models.map((m) => {
                    const ctx = m.reliableContextK ?? 0;
                    const bestCtx = Math.max(...models.map((x) => x.reliableContextK ?? 0));
                    const isBest = ctx > 0 && ctx === bestCtx;
                    const pct = ctx > 0 ? Math.max(12, Math.round((ctx / maxReliableCtx) * 100)) : 8;
                    return (
                      <td key={m.id} className="px-3 py-3 align-top">
                        <div className="flex items-center justify-between gap-2 tabular-nums">
                          <span className={isBest ? 'font-bold text-ink' : 'text-ink-strong'}>
                            {m.reliableContextLabel}
                          </span>
                          {isBest && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded border border-border-strong bg-surface-active px-1.5 py-0.5 text-xs font-semibold text-ink">
                              <Trophy className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
                              Top
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className={`h-full rounded-full ${isBest ? 'bg-ink-strong' : 'bg-white/30'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-1 text-xs text-ink-muted">
                          Annoncé : {m.announcedContextLabel}
                        </div>
                        {m.pricingCliffK && (
                          <span className="mt-1 inline-block rounded bg-danger/15 px-1.5 py-0.5 text-xs tabular-nums text-danger-text">
                            Falaise tarifaire &gt;{m.pricingCliffK}K
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                {/* 7 Role Scores with Winner Highlight */}
                {ROLE_COLUMNS.map((role) => {
                  const maxScore = Math.max(...models.map((m) => m.scores[role.id]));
                  return (
                    <tr key={role.id}>
                      <td className="py-2.5 pr-4 align-middle">
                        <div className="font-medium text-ink">{role.fullLabel}</div>
                        <div className="text-xs text-ink-muted">{role.badge}</div>
                      </td>
                      {models.map((m) => {
                        const score = m.scores[role.id];
                        const isWinner = score === maxScore && maxScore >= 4;
                        return (
                          <td key={m.id} className="px-3 py-2.5 align-middle">
                            <div
                              className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 ${
                                isWinner
                                  ? 'border-l-2 border-ink-strong bg-surface-active'
                                  : 'bg-bg'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <ScoreCell value={score} />
                                <span className="font-mono text-xs text-ink-muted">
                                  {getRecommendedEffort(m, role.id)}
                                </span>
                              </div>
                              {isWinner && (
                                <span className="inline-flex items-center gap-1 rounded border border-border-strong bg-surface px-1.5 py-0.5 text-xs font-semibold text-ink">
                                  <Trophy className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
                                  Top
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {/* Capabilities */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">
                    Capacités clés
                  </td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top">
                      <ul className="space-y-1.5">
                        {CAPABILITY_BADGES.map((cap) => {
                          const has = m.capabilities[cap.key];
                          return (
                            <li
                              key={cap.key}
                              className={`flex items-center gap-1.5 text-[13px] ${
                                has ? 'text-ink' : 'text-ink-muted'
                              }`}
                            >
                              {has ? (
                                <Check className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
                              ) : (
                                <Minus className="h-3.5 w-3.5 shrink-0 opacity-45" />
                              )}
                              <span>{cap.label}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </td>
                  ))}
                </tr>

                {/* Efforts */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">
                    Efforts &amp; interdits
                  </td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top text-xs">
                      <div className="font-mono text-ink-secondary">{m.supportedEfforts.join(', ')}</div>
                      <div className="mt-1 text-ink">Défaut : <code className="font-mono">{m.defaultEffort}</code></div>
                      {m.avoidEfforts.length > 0 && (
                        <div className="mt-1.5 space-y-1">
                          {m.avoidEfforts.map((av) => (
                            <div
                              key={av.effort}
                              className="rounded border-l-2 border-danger bg-danger/10 px-2 py-1 font-sans text-xs text-danger-text"
                            >
                              <strong>Éviter <code className="font-mono">{av.effort}</code> :</strong> {av.reason}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  ))}
                </tr>

                {/* Compact Rule & Pitfalls */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">
                    Garde-fou &amp; pièges
                  </td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top text-[13px]">
                      <div className="rounded-lg border-l-2 border-border-strong bg-bg p-2.5 text-xs text-ink-strong">
                        {m.compactLimit}
                      </div>
                      {m.pitfalls.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {m.pitfalls.map((p) => (
                            <div
                              key={p.id}
                              className="rounded-lg border border-danger/25 bg-danger/[0.07] p-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-1 font-semibold text-danger-text">
                                <span>{p.summary}</span>
                                {p.issueRef && (
                                  <span className="font-mono text-xs">
                                    <IssueRefLinks issueRef={p.issueRef} />
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-ink-secondary">{p.rule}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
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

  // « Essentiel » : notes et contexte ; « Complète » : + efforts et synthèse sourcée sous chaque modèle.
  const [tableView, setTableView] = useState<'essential' | 'full'>('essential');

  // Side-by-side 2-3 model comparator state
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const guidePanelId = useId();
  const capsLabelId = useId();
  const enabledSet = useMemo(() => new Set(enabledModelIds), [enabledModelIds]);

  const comparedModels = useMemo(
    () =>
      compareIds
        .map((id) => MODELS.find((m) => m.id === id))
        .filter((m): m is ModelSpec => m !== undefined),
    [compareIds],
  );

  const toggleCompare = (modelId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(modelId)) {
        const next = prev.filter((id) => id !== modelId);
        if (next.length < 2) setCompareModalOpen(false);
        return next;
      }
      if (prev.length >= MAX_COMPARE) return prev;
      return [...prev, modelId];
    });
  };

  const applyQuickCompare = (ids: string[]) => {
    const valid = ids.filter((id) => MODELS.some((m) => m.id === id)).slice(0, MAX_COMPARE);
    setCompareIds(valid);
    if (valid.length >= 2) {
      setCompareModalOpen(true);
    }
  };

  const guidePool = useMemo(() => {
    if (!onlyActiveFromConfig) return MODELS;
    return MODELS.filter((m) => enabledSet.has(m.id));
  }, [onlyActiveFromConfig, enabledSet]);

  const activeTaskMeta = useMemo(
    () => ROLE_COLUMNS.find((r) => r.id === selectedTaskRole) ?? ROLE_COLUMNS[1]!,
    [selectedTaskRole],
  );

  const taskRecommendations = useMemo(() => {
    const ranked = rankModelsForRole(selectedTaskRole, guidePool);
    const primary = ranked[0] ?? null;
    const secondary = ranked[1] ?? null;
    const fallbacks = ranked.slice(2, 4);

    // Même règle que le Configurateur (computeCrossReviewMatrix) : auditeur d'un autre harnais ET
    // d'un autre fournisseur que le producteur, score auditeur minimal, puis `rankAuditorsForProducer`.
    let suggestedAuditor: ModelSpec | null = null;
    if (primary && selectedTaskRole !== 'auditor') {
      const producerProviders = new Set(
        guidePool.filter((m) => m.harness === primary.harness).map((m) => m.provider),
      );
      const candidates = guidePool.filter(
        (m) =>
          m.harness !== primary.harness &&
          !producerProviders.has(m.provider) &&
          m.scores.auditor >= governanceData.rolePreferences.minAuditorScore,
      );
      suggestedAuditor = rankAuditorsForProducer(primary.harness, candidates)[0] ?? null;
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

  const columnCount = 2 + ROLE_COLUMNS.length + (tableView === 'full' ? 1 : 0);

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

    // Tri par rôle : l'ordre « meilleur d'abord » est exactement celui du moteur (score, puis
    // départages du Configurateur) ; le sens inverse en est le miroir exact, donc reste cohérent.
    // Seul le tri par contexte fiable (sans rapport avec un rôle) est local.
    const bestFirst =
      sortKey === 'reliableContext'
        ? [...list].sort(
            (a, b) =>
              (b.reliableContextK ?? 0) - (a.reliableContextK ?? 0) || a.id.localeCompare(b.id),
          )
        : rankModelsForRole(sortKey, list);
    return sortDir === 'desc' ? bestFirst : bestFirst.reverse();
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

  /** Ouvre la fiche d'un modèle recommandé, y amène la page et le focus. */
  const openSheet = (modelId: string) => {
    // Un filtre du tableau peut masquer la ligne : il est levé (« Ma pile active » est conservé).
    if (!filteredModels.some((m) => m.id === modelId)) {
      const keepActiveOnly = onlyActiveFromConfig;
      resetFilters();
      setOnlyActiveFromConfig(keepActiveOnly);
    }
    setExpandedModelId(modelId);
    window.setTimeout(() => {
      const trigger = document.getElementById(sheetTriggerId(modelId));
      trigger?.scrollIntoView({ block: 'center' });
      trigger?.focus({ preventScroll: true });
    }, 0);
  };

  const getEffortHint = (model: ModelSpec, role: RoleId) =>
    model.recommendedEfforts[role]
      ? getRecommendedEffort(model, role)
      : `${getRecommendedEffort(model, role)} (défaut)`;

  return (
    <div className={`mx-auto max-w-[1520px] px-4 py-5 sm:px-6 ${compareIds.length > 0 ? 'pb-24' : ''}`}>
      {/* Page Title & Quick Context Strip */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Modèles &amp; Capacités</h2>
          <p className="mt-1 text-base text-ink-secondary">
            Choisissez une tâche pour obtenir un modèle, ou comparez les {MODELS.length} modèles.{' '}
            <span className="text-ink-muted">Données du {DATA_DATE}.</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyActiveFromConfig((v) => !v)}
            aria-pressed={onlyActiveFromConfig}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
              onlyActiveFromConfig
                ? 'border-action/55 bg-action-surface text-action-text-strong'
                : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
            }`}
            title="Filtrer l'assistant et le tableau uniquement sur les modèles cochés dans le Configurateur .md"
          >
            <Layers className={`h-3.5 w-3.5 ${onlyActiveFromConfig ? 'text-action' : 'text-ink-muted'}`} aria-hidden="true" />
            <span>Ma pile active ({enabledModelIds.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            aria-expanded={guideOpen}
            aria-controls={guidePanelId}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
          >
            <Compass className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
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
        <section
          id={guidePanelId}
          aria-label="Assistant de choix du modèle"
          className="mb-5 rounded-xl border border-border bg-surface/80 p-4"
        >
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-semibold text-ink">Quelle tâche souhaitez-vous confier ?</h3>
            <span className="text-sm tabular-nums text-ink-muted">
              {onlyActiveFromConfig
                ? `Parmi votre pile active (${guidePool.length})`
                : `Parmi tout le catalogue (${guidePool.length})`}
            </span>
          </div>

          <div
            className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"
            role="group"
            aria-label="Rôle à confier"
          >
            {ROLE_COLUMNS.map((role) => {
              const selected = role.id === selectedTaskRole;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedTaskRole(role.id)}
                  aria-pressed={selected}
                  className={`flex flex-col justify-start rounded-lg border px-3 py-2.5 text-left transition ${
                    selected
                      ? 'border-action bg-action-surface'
                      : 'border-border bg-bg hover:border-border-strong'
                  }`}
                >
                  <span className="block text-sm font-semibold text-ink">{role.shortHeader}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-ink-secondary">{role.hint}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-4 max-w-[110ch] text-sm leading-relaxed text-ink-secondary">
            <strong className="text-ink">{activeTaskMeta.fullLabel} : </strong>
            {activeTaskMeta.description}{' '}
            <span className="text-ink-muted">Cas typiques : {activeTaskMeta.typicalTasks}.</span>
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
            {[
              { rank: 1, label: 'Recommandé', model: taskRecommendations.primary, span: 'lg:col-span-5' },
              { rank: 2, label: 'Alternative', model: taskRecommendations.secondary, span: 'lg:col-span-4' },
            ].map((slot) => {
              const m = slot.model;
              const isPrimary = slot.rank === 1;
              return (
                <article
                  key={slot.rank}
                  className={`flex flex-col gap-3 rounded-lg border p-4 ${slot.span} ${
                    isPrimary ? 'border-border-strong bg-surface-active' : 'border-border bg-bg'
                  }`}
                >
                  {m ? (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-ink-secondary">
                            {slot.label}
                          </p>
                          <h4
                            className={`font-mono font-bold text-ink [overflow-wrap:anywhere] ${
                              isPrimary ? 'text-xl' : 'text-lg'
                            }`}
                          >
                            {m.id}
                          </h4>
                        </div>
                        <span className="flex shrink-0 items-center gap-1.5 text-[13px] tabular-nums text-ink-muted">
                          <ScoreCell value={m.scores[selectedTaskRole]} />
                          /5
                        </span>
                      </div>

                      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                        <dt className="text-ink-muted">Outil</dt>
                        <dd className="text-ink">
                          {SUBSCRIPTIONS.get(m.harness)?.name ?? m.harness}
                          <span className="block text-[13px] text-ink-muted">
                            {SUBSCRIPTIONS.get(m.harness)?.subscriptionLabel}
                          </span>
                        </dd>
                        <dt className="text-ink-muted">Effort</dt>
                        <dd className="text-ink">{getEffortHint(m, selectedTaskRole)}</dd>
                        <dt className="text-ink-muted">Contexte fiable</dt>
                        <dd className="text-ink tabular-nums">
                          {m.reliableContextK ? `≤ ${m.reliableContextK}K` : 'Non documenté'}
                          {m.pricingCliffK && (
                            <span className="text-danger-text"> · surcoût au-delà de {m.pricingCliffK}K</span>
                          )}
                        </dd>
                      </dl>

                      <p className="text-sm leading-relaxed text-ink-secondary">{m.rationale}</p>
                      <p className="text-[13px] leading-relaxed text-ink-secondary">
                        <strong className="text-warning-text">Garde-fou : </strong>
                        {m.compactLimit}
                      </p>

                      <div className="mt-auto flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onToggleModelInConfig(m.id, m.harness)}
                          aria-pressed={enabledSet.has(m.id)}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${
                            enabledSet.has(m.id)
                              ? 'border-action/50 bg-action-surface text-action-text-strong hover:border-action'
                              : 'border-action bg-action text-action-ink hover:bg-action-hover'
                          }`}
                        >
                          {enabledSet.has(m.id) ? (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Plus className="h-4 w-4" aria-hidden="true" />
                          )}
                          {enabledSet.has(m.id) ? 'Dans ma pile' : 'Ajouter à ma pile'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openSheet(m.id)}
                          className="inline-flex min-h-9 items-center rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink transition hover:border-ink-muted"
                        >
                          Fiche et pièges ({m.pitfalls.length})
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-ink-muted">Aucun modèle disponible dans le filtre actuel.</p>
                  )}
                </article>
              );
            })}

            <div className="flex flex-col gap-4 rounded-lg border border-border bg-bg p-4 lg:col-span-3">
              <div>
                <h4 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <ShieldCheck className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                  {selectedTaskRole === 'auditor' ? 'Règle de revue croisée' : 'Qui relit ?'}
                </h4>
                {selectedTaskRole === 'auditor' ? (
                  <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                    Toujours lancer l’auditeur sur un <strong>harnais distinct du worker auteur</strong>, en
                    session vierge lecture seule sur le <code className="font-mono">git diff</code> brut (0
                    résumé narratif).
                  </p>
                ) : taskRecommendations.suggestedAuditor && taskRecommendations.primary ? (
                  <div className="mt-2 space-y-1.5 text-sm text-ink-secondary">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-ink [overflow-wrap:anywhere]">
                        {taskRecommendations.suggestedAuditor.id}
                      </span>
                      <ScoreCell value={taskRecommendations.suggestedAuditor.scores.auditor} />
                    </div>
                    <p>
                      Harnais {taskRecommendations.suggestedAuditor.harness}, différent de l’auteur (
                      {taskRecommendations.primary.harness}).
                    </p>
                    <p>Effort : {getEffortHint(taskRecommendations.suggestedAuditor, 'auditor')}</p>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-warning-text">
                    Activez au moins 2 harnais distincts pour obtenir une paire de revue croisée indépendante.
                  </p>
                )}
              </div>

              {taskRecommendations.fallbacks.length > 0 && (
                <div className="border-t border-border-subtle pt-3 text-sm">
                  <h4 className="font-semibold text-ink">Autres options</h4>
                  <ul className="mt-1 space-y-1 text-ink-secondary">
                    {taskRecommendations.fallbacks.map((f) => (
                      <li key={f.id} className="flex justify-between gap-2">
                        <span className="font-mono text-[13px] [overflow-wrap:anywhere]">{f.id}</span>
                        <span className="shrink-0 tabular-nums text-ink-muted">{f.scores[selectedTaskRole]}/5</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {taskRecommendations.primary && taskRecommendations.secondary && (
                <button
                  type="button"
                  onClick={() =>
                    applyQuickCompare([
                      taskRecommendations.primary!.id,
                      taskRecommendations.secondary!.id,
                      ...(taskRecommendations.fallbacks[0] ? [taskRecommendations.fallbacks[0].id] : []),
                    ])
                  }
                  className="mt-auto inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface-active px-3 py-1.5 text-sm font-medium text-ink transition hover:border-ink-muted"
                >
                  <GitCompareArrows className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
                  Comparer le Top {taskRecommendations.fallbacks[0] ? 3 : 2}
                </button>
              )}
            </div>
          </div>

          {taskRecommendations.primary &&
            taskRecommendations.primary.scores[selectedTaskRole] ===
              taskRecommendations.secondary?.scores[selectedTaskRole] && (
              <p className="mt-3 text-[13px] text-ink-muted">
                À note égale, l’ordre suit les critères propres au rôle, puis les préférences du Rapport 02 et le
                statut du modèle.
              </p>
            )}
        </section>
      )}

      {/* SECTION 2: FILTER BAR + FROZEN-HEADER COMPARATIVE TABLE */}
      <div className="rounded-xl border border-border bg-surface">
        {/* Filters Bar */}
        <div className="space-y-3 rounded-t-xl border-b border-border-subtle bg-surface-active p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] max-w-xs flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
              <input
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                aria-label="Rechercher un modèle"
                placeholder="Modèle, fournisseur, benchmark, piège..."
                className="w-full rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action"
              />
            </div>

            <select
              aria-label="Filtrer par harnais"
              value={modelHarness}
              onChange={(e) => setModelHarness(e.target.value as HarnessId | 'all')}
              className="rounded-lg border border-border bg-bg px-2.5 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action"
            >
              <option value="all">Tous les harnais</option>
              {governanceData.harnesses.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par rôle (score au moins 4)"
              value={modelRoleFilter}
              onChange={(e) => setModelRoleFilter(e.target.value as RoleId | 'all')}
              className="rounded-lg border border-border bg-bg px-2.5 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action"
            >
              <option value="all">Tous les rôles</option>
              {ROLE_COLUMNS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fullLabel} (≥4)
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par contexte fiable minimal"
              value={modelMinCtx}
              onChange={(e) => setModelMinCtx(e.target.value as 'all' | '250' | '400')}
              className="rounded-lg border border-border bg-bg px-2.5 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action"
            >
              <option value="all">Tout contexte fiable</option>
              <option value="250">Fiable ≥ 250K</option>
              <option value="400">Fiable ≥ 400K</option>
            </select>

            <select
              aria-label="Filtrer par effort supporté"
              value={modelEffort}
              onChange={(e) => setModelEffort(e.target.value as EffortLevel | 'all')}
              className="rounded-lg border border-border bg-bg px-2.5 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action"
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
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-2 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
              >
                <RotateCcw className="h-3 w-3" />
                Réinitialiser
              </button>
            )}

            <span role="status" className="ml-auto text-[13px] tabular-nums text-ink-muted">
              {filteredModels.length}/{MODELS.length} modèles
            </span>
          </div>

          {/* Capability Quick-Filter Chips + 1-Click Duel Shortcuts */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-labelledby={capsLabelId}>
              <span
                id={capsLabelId}
                className="mr-1 inline-flex items-center gap-1 text-[13px] text-ink-muted"
              >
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
                    aria-pressed={active}
                    className={`min-h-8 rounded-full border px-3 py-1 text-[13px] font-medium transition ${
                      active
                        ? 'border-action bg-action-surface text-action-text-strong'
                        : 'border-border bg-bg text-ink-muted hover:border-border-strong hover:text-ink'
                    }`}
                  >
                    {cap.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_COMPARE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyQuickCompare(preset.ids)}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1 text-[13px] font-medium text-ink-strong transition hover:border-border-strong"
                >
                  <GitCompareArrows className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Légende et densité, avant le tableau */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-4 py-3 text-[13px] text-ink-secondary">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-ink-muted">Notes (Rapport 02) :</span>
            <span className="inline-flex items-center gap-1.5">
              <ScoreCell value={5} /> Référence
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ScoreCell value={4} /> Très solide
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ScoreCell value={3} /> Dépannage / cadré
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ScoreCell value={2} />
              <ScoreCell value={1} /> Déconseillé
            </span>
          </div>
          <div
            role="group"
            aria-label="Densité du tableau"
            className="inline-flex rounded-lg border border-border bg-bg p-1"
          >
            {(
              [
                { id: 'essential', label: 'Essentiel' },
                { id: 'full', label: 'Complet' },
              ] as const
            ).map((view) => (
              <button
                key={view.id}
                type="button"
                aria-pressed={tableView === view.id}
                onClick={() => setTableView(view.id)}
                className={`min-h-8 rounded-md px-3 py-1 text-sm font-medium transition ${
                  tableView === view.id
                    ? 'bg-action-surface text-ink ring-1 ring-action/50'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {view.label}
              </button>
            ))}
          </div>
        </div>

        {/* Dès `xl` le tableau tient en largeur : la page est le seul défilement et l'en-tête colle sous
            le bandeau. En dessous, défilement horizontal avec première colonne figée. */}
        <div className="overflow-x-auto xl:overflow-visible">
          <table
            aria-label="Catalogue des modèles : scores par rôle, efforts et contexte fiable"
            className="w-full min-w-[1080px] border-separate border-spacing-0 text-left text-sm xl:min-w-0"
          >
            <thead className="z-20 bg-bg xl:sticky xl:top-[var(--takt-header-h)]">
              <tr className="text-[13px] text-ink-secondary">
                <th
                  scope="col"
                  className="sticky left-0 z-10 border-b border-border bg-bg px-4 py-3 text-left align-bottom font-semibold xl:static"
                >
                  Modèle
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
                  aria-sort={
                    sortKey === 'reliableContext'
                      ? sortDir === 'desc'
                        ? 'descending'
                        : 'ascending'
                      : undefined
                  }
                  className="border-b border-border bg-bg px-3 py-3 text-left align-bottom"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('reliableContext')}
                    className={`inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 py-1 text-[13px] font-semibold transition ${
                      sortKey === 'reliableContext'
                        ? 'bg-action-surface text-action-text'
                        : 'text-ink-strong hover:bg-white/[0.06]'
                    }`}
                  >
                    Contexte fiable
                    {sortKey === 'reliableContext' ? (
                      sortDir === 'desc' ? (
                        <ArrowDown className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ArrowUp className="h-3 w-3" aria-hidden="true" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 opacity-50" aria-hidden="true" />
                    )}
                  </button>
                </th>
                {tableView === 'full' && (
                  <th
                    scope="col"
                    className="border-b border-border bg-bg px-3 py-3 text-left align-bottom font-semibold"
                  >
                    Efforts
                  </th>
                )}
              </tr>
            </thead>

            <tbody>
              {filteredModels.length === 0 ? (
                <tr>
                  <td colSpan={columnCount} className="px-6 py-10 text-center text-sm text-ink-muted">
                    Aucun modèle ne correspond à ces filtres.{' '}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="ml-1 font-medium text-action-text underline hover:text-action-text-strong"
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
                  const isCompared = compareIds.includes(m.id);
                  const rowBorder = tableView === 'full' ? '' : 'border-b border-border-subtle';
                  const compareFull = !isCompared && compareIds.length >= MAX_COMPARE;

                  return (
                    <Fragment key={m.id}>
                      <tr
                        // Confort souris : le clic sur la ligne bascule la fiche. L'accès clavier/AT
                        // passe par le vrai bouton ci-dessous ; un clic sur un lien, bouton ou champ
                        // de la ligne ne la déclenche pas.
                        onClick={(e) => {
                          if ((e.target as HTMLElement).closest('a, button, input, select, label')) return;
                          setExpandedModelId(isExpanded ? null : m.id);
                        }}
                        className={`cursor-pointer transition ${
                          isCompared
                            ? 'bg-action-surface/35 hover:bg-action-surface/50'
                            : isExpanded
                              ? 'bg-white/[0.045]'
                              : 'hover:bg-white/[0.025]'
                        }`}
                      >
                        <th
                          scope="row"
                          className={`sticky left-0 z-10 px-4 py-3 text-left align-top font-normal xl:static xl:bg-transparent ${
                            isCompared ? 'bg-action-surface' : 'bg-surface'
                          } ${rowBorder}`}
                        >
                          <button
                            type="button"
                            id={sheetTriggerId(m.id)}
                            onClick={() => setExpandedModelId(isExpanded ? null : m.id)}
                            aria-expanded={isExpanded}
                            aria-controls={isExpanded ? sheetId(m.id) : undefined}
                            aria-label={`${isExpanded ? 'Masquer' : 'Afficher'} la fiche de ${m.id}`}
                            className="-ml-1.5 inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-left font-mono text-sm font-semibold text-ink hover:bg-white/[0.06]"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
                            )}
                            {m.id}
                          </button>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-ink-muted">
                            <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                              <span className={`h-2 w-2 rounded-full ${style.dot}`} aria-hidden="true" />
                              {m.harness}
                            </span>
                            <span>{m.provider}</span>
                            {isInConfig && (
                              <span
                                className="inline-flex items-center gap-1 text-ink-secondary"
                                title="Actif dans votre Configurateur .md"
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                                Actif
                              </span>
                            )}
                            {m.pitfalls.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-danger-text">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                {m.pitfalls.length} piège{m.pitfalls.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={compareFull}
                            onClick={() => toggleCompare(m.id)}
                            aria-pressed={isCompared}
                            aria-label={`${isCompared ? 'Retirer' : 'Ajouter'} ${m.id} ${isCompared ? 'de' : 'à'} la comparaison`}
                            title={
                              compareFull
                                ? `Maximum ${MAX_COMPARE} modèles en comparaison simultanée`
                                : undefined
                            }
                            className={`mt-1.5 inline-flex min-h-7 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[13px] font-medium transition ${
                              isCompared
                                ? 'border-action bg-action text-action-ink'
                                : compareFull
                                  ? 'cursor-not-allowed border-border-subtle text-ink-muted opacity-55'
                                  : 'border-border text-ink-secondary hover:border-border-strong hover:text-ink'
                            }`}
                          >
                            {isCompared ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {isCompared ? 'Sélectionné' : 'Comparer'}
                          </button>
                        </th>

                        {ROLE_COLUMNS.map((role) => (
                          <td key={role.id} className={`px-1 py-3.5 text-center align-top ${rowBorder}`}>
                            <ScoreCell
                              value={m.scores[role.id]}
                              highlighted={sortKey === role.id || (guideOpen && selectedTaskRole === role.id)}
                            />
                          </td>
                        ))}

                        <td className={`max-w-[230px] px-3 py-3.5 align-top text-[13px] ${rowBorder}`}>
                          <div className="tabular-nums text-ink">{m.reliableContextLabel}</div>
                          <div className="mt-0.5 tabular-nums text-ink-muted">Annoncé : {m.announcedContextLabel}</div>
                          {m.pricingCliffK && (
                            <div className="mt-0.5 tabular-nums text-danger-text">
                              Falaise tarifaire &gt;{m.pricingCliffK}K
                            </div>
                          )}
                        </td>

                        {tableView === 'full' && (
                          <td className={`max-w-[150px] px-3 py-3.5 align-top text-[13px] ${rowBorder}`}>
                            <div className="font-mono text-xs text-ink-secondary">{m.supportedEfforts.join(', ')}</div>
                            {m.avoidEfforts.length > 0 && (
                              <div className="mt-0.5 text-danger-text">
                                Éviter : {m.avoidEfforts.map((a) => a.effort).join(', ')}
                              </div>
                            )}
                          </td>
                        )}
                      </tr>

                      {tableView === 'full' && (
                        <tr>
                          <td
                            colSpan={columnCount}
                            className={`px-4 pb-4 ${isExpanded ? '' : 'border-b border-border'}`}
                          >
                            <ModelSynthesis model={m} />
                          </td>
                        </tr>
                      )}

                      {/* EXPANDED OPERATIONAL MODEL SHEET */}
                      {isExpanded && (
                        <tr id={sheetId(m.id)} className="bg-bg">
                          <td colSpan={columnCount} className="border-b border-border px-5 py-4">
                            {tableView === 'essential' && (
                              <div className="mb-4">
                                <ModelSynthesis model={m} />
                                <p className="mt-2 text-sm text-ink-secondary">
                                  <span className="text-ink-muted">Efforts acceptés : </span>
                                  {m.supportedEfforts.join(', ')}
                                </p>
                              </div>
                            )}
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                              {/* Left: Recommended & Avoided Efforts + Compact Rule */}
                              <div className="space-y-3 lg:col-span-5">
                                <div className="rounded-lg border border-border-subtle bg-surface p-3">
                                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                                    <Wrench className="h-3.5 w-3.5" />
                                    Efforts recommandés par rôle
                                  </div>
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {ROLE_COLUMNS.filter((r) => m.recommendedEfforts[r.id]).map(
                                      (r) => (
                                        <span
                                          key={r.id}
                                          className="rounded bg-bg px-2 py-1 text-xs text-ink-secondary"
                                        >
                                          <strong className="text-ink">{r.shortHeader}</strong> :{' '}
                                          <code className="font-mono text-ink-strong">
                                            {getRecommendedEffort(m, r.id)}
                                          </code>
                                        </span>
                                      ),
                                    )}
                                    <span className="rounded bg-surface-active px-2 py-1 text-xs text-ink-muted">
                                      Défaut : <code className="font-mono text-ink">{m.defaultEffort}</code>
                                    </span>
                                  </div>

                                  {m.avoidEfforts.length > 0 && (
                                    <div className="mt-2.5 space-y-1">
                                      {m.avoidEfforts.map((av) => (
                                        <div
                                          key={av.effort}
                                          className="rounded border-l-2 border-danger bg-danger/10 px-2.5 py-1.5 text-[13px] text-danger-text"
                                        >
                                          <strong>Éviter <code className="font-mono">{av.effort}</code> :</strong>{' '}
                                          {av.reason}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="rounded-lg border border-border-subtle bg-surface p-3 text-[13px]">
                                  <div className="text-xs font-semibold uppercase tracking-wider text-warning-text">
                                    Règle compacte à retenir (contrat)
                                  </div>
                                  <p className="mt-1 text-[13px] text-ink-strong">
                                    {m.compactLimit}
                                  </p>
                                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2 text-xs text-ink-muted">
                                    <span>
                                      Harnais compatibles :{' '}
                                      <code className="font-mono text-ink">
                                        {m.compatibleHarnesses.join(', ')}
                                      </code>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onToggleModelInConfig(m.id, m.harness);
                                      }}
                                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-sans text-[13px] font-medium transition ${
                                        isInConfig
                                          ? 'border-action/45 bg-action-surface text-action-text-strong hover:bg-action-surface/75'
                                          : 'border-action/40 bg-surface-active text-ink hover:border-action'
                                      }`}
                                    >
                                      {isInConfig ? (
                                        <>
                                          <Check className="h-3 w-3 text-action" aria-hidden="true" />
                                          Dans le Configurateur .md (retirer)
                                        </>
                                      ) : (
                                        <>
                                          <Plus className="h-3 w-3 text-action" aria-hidden="true" />
                                          Ajouter au Configurateur .md
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* Right: Detailed Field Pitfalls & Rules */}
                              <div className="lg:col-span-7">
                                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-danger-text">
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                  Pièges &amp; limites terrain sourcés ({m.pitfalls.length})
                                </div>
                                {m.pitfalls.length === 0 ? (
                                  <div className="rounded-lg border border-border-subtle bg-surface p-3 text-sm text-ink-muted">
                                    Aucun piège critique spécifique recensé au-delà de la limite compacte.
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {m.pitfalls.map((p) => (
                                      <div
                                        key={p.id}
                                        className="rounded-lg border border-border-subtle bg-surface p-3 text-sm"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex items-center gap-1.5">
                                            <span
                                              className={`rounded-full border px-2 py-0.5 text-xs font-semibold uppercase ${SEVERITY_STYLES[p.severity]}`}
                                            >
                                              {SEVERITY_LABELS[p.severity]}
                                            </span>
                                            <span className="font-semibold text-ink">
                                              {p.summary}
                                            </span>
                                          </div>
                                          {p.issueRef && (
                                            <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono text-xs text-danger-text">
                                              <IssueRefLinks issueRef={p.issueRef} />
                                            </span>
                                          )}
                                        </div>
                                        <p className="mt-1 text-[13px] text-ink-muted">
                                          <strong className="text-ink-secondary">Impact : </strong>
                                          {p.impact}
                                        </p>
                                        <p className="mt-1.5 rounded border-l-2 border-border-strong bg-bg px-2.5 py-1.5 text-[13px] text-ink-strong">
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

      </div>

      {/* FLOATING COMPARISON DOCK (when >= 1 model selected) */}
      {comparedModels.length > 0 && (
        <div
          role="region"
          aria-label="Modèles sélectionnés pour la comparaison"
          data-compare-dock=""
          tabIndex={-1}
          className="fixed bottom-4 left-1/2 z-30 w-[min(94vw,860px)] -translate-x-1/2 rounded-2xl border border-action/45 bg-surface/95 px-4 py-3 shadow-2xl shadow-black/80 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                role="status"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold tabular-nums text-action-text"
              >
                <GitCompareArrows className="h-4 w-4 text-action" aria-hidden="true" />
                Duel ({comparedModels.length}/{MAX_COMPARE})
              </span>
              {comparedModels.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-active px-2.5 py-1 font-mono text-[13px] text-ink"
                >
                  {m.id}
                  <button
                    type="button"
                    onClick={() => toggleCompare(m.id)}
                    className="rounded-full p-0.5 text-ink-muted hover:bg-white/10 hover:text-ink"
                    aria-label={`Retirer ${m.id} de la comparaison`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCompareIds([]);
                  setCompareModalOpen(false);
                }}
                className="rounded-lg border border-border bg-surface-active px-2.5 py-1.5 text-sm text-ink-muted transition hover:text-ink"
              >
                Vider
              </button>
              <button
                type="button"
                disabled={comparedModels.length < 2}
                onClick={() => setCompareModalOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                  comparedModels.length >= 2
                    ? 'bg-action text-action-ink hover:bg-action-hover'
                    : 'cursor-not-allowed border border-border-subtle bg-white/5 text-ink-muted'
                }`}
              >
                <GitCompareArrows className="h-3.5 w-3.5" />
                {comparedModels.length >= 2
                  ? `Comparer côte à côte (${comparedModels.length})`
                  : 'Choisissez encore 1 modèle'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SIDE-BY-SIDE COMPARISON MODAL */}
      {compareModalOpen && comparedModels.length >= 2 && (
        <ModelCompareModal
          models={comparedModels}
          enabledSet={enabledSet}
          onClose={() => setCompareModalOpen(false)}
          onRemoveModel={(id) => toggleCompare(id)}
          onToggleInConfig={onToggleModelInConfig}
        />
      )}
    </div>
  );
}
