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
  Eye,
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
  Sparkles,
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
import { useModalDialog } from './MarkdownView';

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

const MAX_COMPARE = 3;

const sheetId = (modelId: string) => `model-sheet-${modelId}`;

const CAPABILITY_BADGES: { key: CapabilityKey; label: string; shortLabel: string; tone: string }[] = [
  {
    key: 'visualUiDebug',
    label: 'Debug UI sur captures',
    shortLabel: 'Captures UI',
    tone: 'border-[#fcbb00]/35 bg-[#fcbb00]/12 text-[#ffd236]',
  },
  {
    key: 'uiGreenfield',
    label: 'UI / Design Greenfield',
    shortLabel: 'UI Greenfield',
    tone: 'border-[#625fff]/35 bg-[#625fff]/15 text-[#9fa6ff]',
  },
  {
    key: 'massiveContext250kPlus',
    label: 'Contexte fiable > 250K',
    shortLabel: '>250K fiable',
    tone: 'border-[#00bcfe]/35 bg-[#00bcfe]/12 text-[#7dd3fc]',
  },
  {
    key: 'cveSecurity',
    label: 'Sécurité / Audit CVE',
    shortLabel: 'Sécu / CVE',
    tone: 'border-[#ff6568]/35 bg-[#ff6568]/12 text-[#ff8f91]',
  },
  {
    key: 'lowHallucination',
    label: 'Faible hallucination',
    shortLabel: 'Haute fiabilité',
    tone: 'border-[#00c37b]/40 bg-[#0f301f] text-[#5ee9b5]',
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

/**
 * `issueRef` cliquable (Q11) : `governanceData.issueUrls[ref]` donne un lien par référence
 * atomique (une ref composite `a / b` donne plusieurs liens). Texte simple si la ref est absente.
 * Le clic ne remonte pas : un lien placé dans une ligne cliquable ne la déclenche pas.
 */
export function IssueRefLinks({ issueRef }: { issueRef: string }) {
  const entries = governanceData.issueUrls[issueRef];
  if (!entries || entries.length === 0) return <>{issueRef}</>;
  return (
    <>
      {entries.map((entry, index) => (
        <Fragment key={entry.url}>
          {index > 0 && <span aria-hidden="true"> / </span>}
          <a
            href={entry.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="underline decoration-dotted underline-offset-2 hover:text-[#f5f5f5]"
          >
            {entry.label}
            <span className="sr-only"> (s’ouvre dans un nouvel onglet)</span>
          </a>
        </Fragment>
      ))}
    </>
  );
}

function ScoreCell({ value, highlighted = false }: { value: number; highlighted?: boolean }) {
  const cls =
    value >= 5
      ? 'bg-[#0f301f] text-[#5ee9b5] border-[#00c37b]/50 font-semibold'
      : value === 4
        ? 'bg-[#00bcfe]/14 text-[#7dd3fc] border-[#00bcfe]/30'
        : value === 3
          ? 'bg-white/[0.06] text-[#d6dbd7] border-white/12'
          : 'bg-[#ff6568]/12 text-[#ff8f91] border-[#ff6568]/25';
  return (
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded border font-mono text-[11px] transition ${cls} ${
        highlighted ? 'ring-2 ring-[#00c37b]/60 ring-offset-1 ring-offset-[#121513]' : ''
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
      aria-sort={isSorted ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
      className="border-b border-white/[0.1] bg-[#0b0e0c] px-1.5 py-3 text-center align-middle"
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => onSort(role.id)}
        onMouseEnter={openTooltip}
        onMouseLeave={closeTooltip}
        onFocus={openTooltip}
        onBlur={closeTooltip}
        onKeyDown={(e) => {
          if (e.key === 'Escape') closeTooltip();
        }}
        aria-label={`Catégorie ${role.fullLabel} : ${role.description}. Cliquer pour trier.`}
        className={`group inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${
          isSorted
            ? 'bg-[#0f301f] text-[#5ee9b5] ring-1 ring-[#00c37b]/50'
            : 'text-[#d6dbd7] hover:bg-white/[0.06] hover:text-[#f5f5f5]'
        }`}
      >
        <span>{role.shortHeader}</span>
        <Info className="h-3 w-3 shrink-0 text-[#00c37b]/85 transition group-hover:text-[#5ee9b5]" />
        {isSorted ? (
          sortDir === 'desc' ? (
            <ArrowDown className="h-2.5 w-2.5 shrink-0 text-[#5ee9b5]" />
          ) : (
            <ArrowUp className="h-2.5 w-2.5 shrink-0 text-[#5ee9b5]" />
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
            className="pointer-events-none fixed z-[100] w-72 rounded-xl border border-[#00c37b]/40 bg-[#121513]/98 p-3.5 text-left shadow-2xl shadow-black/80 backdrop-blur-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#f5f5f5]">{role.fullLabel}</span>
              <span className="rounded bg-[#0f301f] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[#5ee9b5]">
                {role.badge}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-[#d6dbd7]">{role.description}</p>
            <div className="mt-2 border-t border-white/[0.08] pt-1.5 text-[10px] leading-snug text-[#a0a7a2]">
              <strong className="text-[#f5f5f5]">Exemples : </strong>
              {role.typicalTasks}
            </div>
            <div className="mt-1.5 font-mono text-[9px] text-[#5ee9b5]">
              Cliquer sur l’en-tête pour trier par ce score (1–5)
            </div>
          </div>,
          document.body,
        )}
    </th>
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
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#121513] shadow-2xl shadow-black/80"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.1] bg-[#1d201e] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#00c37b]/40 bg-[#0f301f]">
              <GitCompareArrows className="h-4 w-4 text-[#5ee9b5]" />
            </div>
            <div>
              <h3 id={titleId} className="text-sm font-semibold text-[#f5f5f5]">
                Comparateur côte à côte ({models.length} modèles)
              </h3>
              <p className="text-[11px] text-[#a0a7a2]">
                Les meilleurs scores sur chaque axe sont surlignés en vert émeraude.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                crossReviewValid
                  ? 'border-[#00c37b]/40 bg-[#0f301f] text-[#5ee9b5]'
                  : 'border-[#fcbb00]/40 bg-[#fcbb00]/12 text-[#ffd236]'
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
              className="rounded-lg border border-white/[0.12] bg-[#121513] p-1.5 text-[#a0a7a2] transition hover:border-white/25 hover:text-[#f5f5f5]"
              aria-label="Fermer le comparateur"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Modal Body — Independent Scroll */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-xs">
              <thead>
                <tr>
                  <th className="w-44 border-b border-white/[0.1] pb-3 pr-4 align-bottom font-mono text-[10px] uppercase tracking-wider text-[#a0a7a2]">
                    Critère
                  </th>
                  {models.map((m) => {
                    const style = HARNESS_STYLES[m.harness];
                    const isInConfig = enabledSet.has(m.id);
                    return (
                      <th
                        key={m.id}
                        className="border-b border-white/[0.1] px-3 pb-3 align-top"
                      >
                        <div className="rounded-xl border border-white/[0.1] bg-[#0b0e0c] p-3">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-[#f5f5f5]">
                              {m.id}
                            </span>
                            {models.length > 2 && (
                              <button
                                type="button"
                                onClick={() => onRemoveModel(m.id)}
                                className="rounded p-0.5 text-[#a0a7a2] hover:bg-white/10 hover:text-[#f5f5f5]"
                                title={`Retirer ${m.id}`}
                                aria-label={`Retirer ${m.id} de la comparaison`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${style.pill}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                              {m.harness}
                            </span>
                            <span className="text-[10px] font-normal text-[#a0a7a2]">
                              {m.provider}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleInConfig(m.id, m.harness)}
                            className={`mt-2.5 inline-flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                              isInConfig
                                ? 'border-[#00c37b]/45 bg-[#0f301f] text-[#a4f4cf] hover:bg-[#0f301f]/70'
                                : 'border-white/[0.12] bg-[#121513] text-[#d6dbd7] hover:border-[#00c37b]/45 hover:text-[#f5f5f5]'
                            }`}
                          >
                            {isInConfig ? (
                              <>
                                <Check className="h-3 w-3 text-[#00c37b]" />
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

              <tbody className="divide-y divide-white/[0.06]">
                {/* Contexte fiable */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-[#d6dbd7]">
                    Contexte fiable
                  </td>
                  {models.map((m) => {
                    const ctx = m.reliableContextK ?? 0;
                    const bestCtx = Math.max(...models.map((x) => x.reliableContextK ?? 0));
                    const isBest = ctx > 0 && ctx === bestCtx;
                    const pct = ctx > 0 ? Math.max(12, Math.round((ctx / maxReliableCtx) * 100)) : 8;
                    return (
                      <td key={m.id} className="px-3 py-3 align-top">
                        <div className="flex items-center justify-between gap-2 font-mono">
                          <span className={isBest ? 'font-bold text-[#5ee9b5]' : 'text-[#f5f5f5]'}>
                            {m.reliableContextLabel}
                          </span>
                          {isBest && <Trophy className="h-3.5 w-3.5 shrink-0 text-[#00c37b]" />}
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className={`h-full rounded-full ${isBest ? 'bg-[#00c37b]' : 'bg-white/30'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-1 text-[10px] text-[#a0a7a2]">
                          Annoncé : {m.announcedContextLabel}
                        </div>
                        {m.pricingCliffK && (
                          <span className="mt-1 inline-block rounded bg-[#ff6568]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#ff8f91]">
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
                        <div className="font-medium text-[#f5f5f5]">{role.fullLabel}</div>
                        <div className="text-[10px] text-[#8d948f]">{role.badge}</div>
                      </td>
                      {models.map((m) => {
                        const score = m.scores[role.id];
                        const isWinner = score === maxScore && maxScore >= 4;
                        return (
                          <td key={m.id} className="px-3 py-2.5 align-middle">
                            <div
                              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                                isWinner
                                  ? 'border-[#00c37b]/45 bg-[#0f301f]/65'
                                  : 'border-white/[0.06] bg-[#0b0e0c]'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <ScoreCell value={score} />
                                <span className="font-mono text-[10px] text-[#a0a7a2]">
                                  {getRecommendedEffort(m, role.id)}
                                </span>
                              </div>
                              {isWinner && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#00c37b]/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#5ee9b5]">
                                  <Trophy className="h-2.5 w-2.5" />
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
                  <td className="py-3 pr-4 align-top font-semibold text-[#d6dbd7]">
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
                              className={`flex items-center gap-1.5 text-[11px] ${
                                has ? 'text-[#f5f5f5]' : 'text-[#8d948f]'
                              }`}
                            >
                              {has ? (
                                <Check className="h-3.5 w-3.5 shrink-0 text-[#00c37b]" />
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
                  <td className="py-3 pr-4 align-top font-semibold text-[#d6dbd7]">
                    Efforts &amp; interdits
                  </td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top font-mono text-[10px]">
                      <div className="text-[#d6dbd7]">{m.supportedEfforts.join(', ')}</div>
                      <div className="mt-1 text-[#5ee9b5]">Défaut : {m.defaultEffort}</div>
                      {m.avoidEfforts.length > 0 && (
                        <div className="mt-1.5 space-y-1">
                          {m.avoidEfforts.map((av) => (
                            <div
                              key={av.effort}
                              className="rounded border border-[#ff6568]/30 bg-[#ff6568]/10 px-2 py-1 font-sans text-[10px] text-[#ff8f91]"
                            >
                              <strong className="font-mono">Éviter {av.effort} :</strong> {av.reason}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  ))}
                </tr>

                {/* Compact Rule & Pitfalls */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-[#d6dbd7]">
                    Garde-fou &amp; pièges
                  </td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top text-[11px]">
                      <div className="rounded-lg border border-white/[0.08] bg-[#0b0e0c] p-2.5 font-mono text-[10px] text-[#e8ece9]">
                        {m.compactLimit}
                      </div>
                      {m.pitfalls.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {m.pitfalls.map((p) => (
                            <div
                              key={p.id}
                              className="rounded-lg border border-[#ff6568]/25 bg-[#ff6568]/[0.07] p-2 text-[10px]"
                            >
                              <div className="flex items-center justify-between gap-1 font-semibold text-[#ff8f91]">
                                <span>{p.summary}</span>
                                {p.issueRef && (
                                  <span className="font-mono text-[9px]">
                                    <IssueRefLinks issueRef={p.issueRef} />
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[#d6dbd7]">{p.rule}</p>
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

  const getEffortHint = (model: ModelSpec, role: RoleId) =>
    model.recommendedEfforts[role]
      ? getRecommendedEffort(model, role)
      : `${getRecommendedEffort(model, role)} (défaut)`;

  return (
    <div className={`mx-auto max-w-[1520px] px-4 py-5 sm:px-6 ${compareIds.length > 0 ? 'pb-24' : ''}`}>
      {/* Page Title & Quick Context Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#00c37b]">
              Aide à l’orchestration manuelle · SSOT {governanceData.updatedAt}
            </span>
          </div>
          <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-[#f5f5f5]">
            Modèles &amp; Capacités — Choisir et comparer le bon agent IA
          </h2>
          <p className="mt-0.5 text-xs text-[#a0a7a2]">
            Survolez chaque catégorie pour voir son périmètre, cliquez sur un en-tête pour trier, ou sélectionnez 2 à 3 modèles pour les comparer côte à côte.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyActiveFromConfig((v) => !v)}
            aria-pressed={onlyActiveFromConfig}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              onlyActiveFromConfig
                ? 'border-[#00c37b]/55 bg-[#0f301f] text-[#a4f4cf]'
                : 'border-white/[0.12] bg-[#121513] text-[#d6dbd7] hover:border-white/25 hover:text-[#f5f5f5]'
            }`}
            title="Filtrer l'assistant et le tableau uniquement sur les modèles cochés dans le Configurateur .md"
          >
            <Layers className="h-3.5 w-3.5 text-[#00c37b]" />
            <span>Ma pile active ({enabledModelIds.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            aria-expanded={guideOpen}
            aria-controls={guidePanelId}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#121513] px-3 py-1.5 text-xs font-medium text-[#d6dbd7] transition hover:border-white/25 hover:text-[#f5f5f5]"
          >
            <Compass className="h-3.5 w-3.5 text-[#5ee9b5]" />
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
          className="mb-5 rounded-xl border border-white/[0.1] bg-[#121513] p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#00c37b]" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#f5f5f5]">
                Quelle tâche souhaitez-vous confier ?
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[#a0a7a2]">
              Classement dynamique sur {onlyActiveFromConfig ? `votre pile active (${guidePool.length})` : `tout le catalogue (${guidePool.length})`}
            </span>
          </div>

          {/* 7 Role Selector Pills */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Rôle à confier">
            {ROLE_COLUMNS.map((role) => {
              const selected = role.id === selectedTaskRole;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedTaskRole(role.id)}
                  aria-pressed={selected}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    selected
                      ? 'border-[#00c37b]/55 bg-[#0f301f] text-[#a4f4cf] shadow-xs'
                      : 'border-white/[0.08] bg-[#0b0e0c] text-[#d6dbd7] hover:border-white/20 hover:text-[#f5f5f5]'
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
            <div className="rounded-lg border border-white/[0.08] bg-[#0b0e0c] p-3.5 lg:col-span-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#f5f5f5]">{activeTaskMeta.fullLabel}</span>
                <span className="rounded bg-[#0f301f] px-1.5 py-0.5 font-mono text-[10px] text-[#5ee9b5]">
                  {activeTaskMeta.badge}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#d6dbd7]">
                {activeTaskMeta.description}
              </p>
              <p className="mt-2 text-[11px] text-[#a0a7a2]">
                <strong className="text-[#f5f5f5]">Cas typiques : </strong>
                {activeTaskMeta.typicalTasks}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSortKey(selectedTaskRole);
                    setSortDir('desc');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#00c37b]/40 bg-[#0f301f]/70 px-2.5 py-1 text-[11px] font-medium text-[#a4f4cf] transition hover:border-[#00c37b] hover:bg-[#0f301f]"
                >
                  <ArrowDown className="h-3 w-3" />
                  Trier sur « {activeTaskMeta.shortHeader} »
                </button>
                {taskRecommendations.primary && taskRecommendations.secondary && (
                  <button
                    type="button"
                    onClick={() =>
                      applyQuickCompare([
                        taskRecommendations.primary!.id,
                        taskRecommendations.secondary!.id,
                        ...(taskRecommendations.fallbacks[0]
                          ? [taskRecommendations.fallbacks[0].id]
                          : []),
                      ])
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#1d201e] px-2.5 py-1 text-[11px] font-medium text-[#f5f5f5] transition hover:border-[#00c37b]/50"
                  >
                    <GitCompareArrows className="h-3 w-3 text-[#00c37b]" />
                    Comparer le Top {taskRecommendations.fallbacks[0] ? 3 : 2}
                  </button>
                )}
              </div>
            </div>

            {/* Recommended Primary & Runner-up */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
              {[
                {
                  label: '#1 Recommandé',
                  model: taskRecommendations.primary,
                  accent: 'border-[#00c37b]/40 bg-[#0f301f]/45',
                },
                {
                  label: '#2 Alternative / Repli',
                  model: taskRecommendations.secondary,
                  accent: 'border-white/[0.1] bg-[#0b0e0c]',
                },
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
                            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#d6dbd7]">
                              {slot.label}
                            </span>
                            <ScoreCell value={m.scores[selectedTaskRole]} />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-[#f5f5f5]">{m.id}</span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] ${style.pill}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                              {m.harness}
                            </span>
                          </div>
                          <div className="mt-2 space-y-1 text-[11px]">
                            <div className="text-[#d6dbd7]">
                              <span className="text-[#a0a7a2]">Effort : </span>
                              <code className="font-mono text-[#ffd236]">
                                {getEffortHint(m, selectedTaskRole)}
                              </code>
                            </div>
                            <div className="text-[#d6dbd7]">
                              <span className="text-[#a0a7a2]">Contexte fiable : </span>
                              <span className="font-mono text-[#5ee9b5]">
                                {m.reliableContextK ? `≤${m.reliableContextK}K` : 'N/D'}
                              </span>
                              {m.pricingCliffK && (
                                <span className="ml-1.5 rounded bg-[#ff6568]/15 px-1 py-0.5 font-mono text-[9px] text-[#ff8f91]">
                                  falaise {m.pricingCliffK}K
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <p className="mt-2 border-t border-white/[0.07] pt-2 text-[10px] leading-snug text-[#a0a7a2]">
                          <strong className="text-[#d6dbd7]">Garde-fou : </strong>
                          {m.compactLimit}
                        </p>
                      </>
                    ) : (
                      <div className="text-xs text-[#a0a7a2]">
                        Aucun modèle disponible dans le filtre actuel.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Cross-Review Auditor Pair + Fallbacks */}
            <div className="flex flex-col justify-between rounded-lg border border-white/[0.08] bg-[#0b0e0c] p-3 lg:col-span-3">
              <div>
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#5ee9b5]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {selectedTaskRole === 'auditor'
                      ? 'Règle de revue croisée'
                      : 'Revue croisée (harnais ≠)'}
                  </span>
                </div>

                {selectedTaskRole === 'auditor' ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-[#d6dbd7]">
                    Toujours lancer l’auditeur sur un <strong>harnais distinct du worker auteur</strong>, en session vierge lecture seule sur le <code className="font-mono text-[#5ee9b5]">git diff</code> brut (0 résumé narratif).
                  </p>
                ) : taskRecommendations.suggestedAuditor && taskRecommendations.primary ? (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[#f5f5f5]">
                        {taskRecommendations.suggestedAuditor.id}
                      </span>
                      <ScoreCell value={taskRecommendations.suggestedAuditor.scores.auditor} />
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <span className="text-[#a0a7a2]">Audite</span>
                      <span className="font-mono text-[#d6dbd7]">
                        {taskRecommendations.primary.harness}
                      </span>
                      <span className="text-[#8d948f]">→</span>
                      <span
                        className={`rounded-full border px-1.5 py-0.5 font-mono ${
                          HARNESS_STYLES[taskRecommendations.suggestedAuditor.harness].pill
                        }`}
                      >
                        {taskRecommendations.suggestedAuditor.harness}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#d6dbd7]">
                      <span className="text-[#a0a7a2]">Effort : </span>
                      <code className="font-mono text-[#ffd236]">
                        {getEffortHint(taskRecommendations.suggestedAuditor, 'auditor')}
                      </code>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-[11px] text-[#ffd236]">
                    Activez au moins 2 harnais distincts pour obtenir une paire de revue croisée indépendante.
                  </p>
                )}
              </div>

              {taskRecommendations.fallbacks.length > 0 && (
                <div className="mt-2.5 border-t border-white/[0.07] pt-2 text-[10px] text-[#a0a7a2]">
                  <span className="font-semibold text-[#d6dbd7]">Autres options : </span>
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
      <div className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#121513] shadow-xl">
        {/* Filters Bar */}
        <div className="space-y-3 border-b border-white/[0.08] bg-[#1d201e] p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] max-w-xs flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8d948f]" />
              <input
                type="text"
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                aria-label="Rechercher un modèle"
                placeholder="Modèle, fournisseur, benchmark, piège..."
                className="w-full rounded-lg border border-white/[0.12] bg-[#0b0e0c] py-2 pl-9 pr-3 text-xs text-[#f5f5f5] placeholder:text-[#8d948f] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5] focus:border-[#00c37b]"
              />
            </div>

            <select
              aria-label="Filtrer par harnais"
              value={modelHarness}
              onChange={(e) => setModelHarness(e.target.value as HarnessId | 'all')}
              className="rounded-lg border border-white/[0.12] bg-[#0b0e0c] px-2.5 py-2 text-xs text-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5] focus:border-[#00c37b]"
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
              className="rounded-lg border border-white/[0.12] bg-[#0b0e0c] px-2.5 py-2 text-xs text-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5] focus:border-[#00c37b]"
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
              className="rounded-lg border border-white/[0.12] bg-[#0b0e0c] px-2.5 py-2 text-xs text-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5] focus:border-[#00c37b]"
            >
              <option value="all">Tout contexte fiable</option>
              <option value="250">Fiable ≥ 250K</option>
              <option value="400">Fiable ≥ 400K</option>
            </select>

            <select
              aria-label="Filtrer par effort supporté"
              value={modelEffort}
              onChange={(e) => setModelEffort(e.target.value as EffortLevel | 'all')}
              className="rounded-lg border border-white/[0.12] bg-[#0b0e0c] px-2.5 py-2 text-xs text-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5] focus:border-[#00c37b]"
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
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-[#121513] px-2.5 py-2 text-[11px] font-medium text-[#d6dbd7] transition hover:border-white/25 hover:text-[#f5f5f5]"
              >
                <RotateCcw className="h-3 w-3" />
                Réinitialiser
              </button>
            )}

            <span role="status" className="ml-auto font-mono text-[11px] text-[#a0a7a2]">
              {filteredModels.length}/{MODELS.length} modèles
            </span>
          </div>

          {/* Capability Quick-Filter Chips + 1-Click Duel Shortcuts */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-labelledby={capsLabelId}>
              <span
                id={capsLabelId}
                className="mr-1 inline-flex items-center gap-1 text-[11px] text-[#a0a7a2]"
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
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                      active
                        ? cap.tone
                        : 'border-white/[0.1] bg-[#0b0e0c] text-[#a0a7a2] hover:border-white/20 hover:text-[#f5f5f5]'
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
                  className="inline-flex items-center gap-1 rounded-full border border-[#00c37b]/35 bg-[#0f301f]/65 px-2.5 py-0.5 text-[11px] font-medium text-[#a4f4cf] transition hover:border-[#00c37b] hover:bg-[#0f301f]"
                >
                  <GitCompareArrows className="h-3 w-3 text-[#00c37b]" />
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dedicated Scrollable Table Viewport with Frozen Column Header */}
        <div className="max-h-[calc(100vh-145px)] min-h-[420px] overflow-auto">
          <table
            aria-label="Catalogue des modèles : scores par rôle, efforts et contexte fiable"
            className="w-full min-w-[1140px] border-separate border-spacing-0 text-left text-xs">
            <thead className="sticky top-0 z-20 bg-[#0b0e0c] shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
              <tr className="text-[10px] uppercase tracking-wider text-[#a0a7a2]">
                <th
                  scope="col"
                  className="border-b border-white/[0.1] bg-[#0b0e0c] px-4 py-3 text-left"
                >
                  Modèle, Harnais &amp; Duel
                </th>
                <th
                  scope="col"
                  className="border-b border-white/[0.1] bg-[#0b0e0c] px-3 py-3 text-left"
                >
                  Efforts
                </th>
                <th
                  scope="col"
                  aria-sort={
                    sortKey === 'reliableContext'
                      ? sortDir === 'desc'
                        ? 'descending'
                        : 'ascending'
                      : undefined
                  }
                  className="border-b border-white/[0.1] bg-[#0b0e0c] px-3 py-3 text-left"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('reliableContext')}
                    className={`inline-flex items-center gap-1 rounded px-1 py-0.5 uppercase tracking-wider transition ${
                      sortKey === 'reliableContext'
                        ? 'bg-[#0f301f] text-[#5ee9b5]'
                        : 'text-[#d6dbd7] hover:text-[#f5f5f5]'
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
                  className="border-b border-white/[0.1] bg-[#0b0e0c] px-4 py-3 text-left"
                >
                  Synthèse factuelle &amp; Fiche
                </th>
              </tr>
            </thead>

            <tbody>
              {filteredModels.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-6 py-10 text-center text-xs text-[#a0a7a2]">
                    Aucun modèle ne correspond à ces filtres.{' '}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="ml-1 font-medium text-[#5ee9b5] underline hover:text-[#a4f4cf]"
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
                            ? 'bg-[#0f301f]/30 hover:bg-[#0f301f]/45'
                            : isExpanded
                              ? 'bg-white/[0.045]'
                              : 'hover:bg-white/[0.025]'
                        }`}
                      >
                        <td className="border-b border-white/[0.06] px-4 py-3 align-top">
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setExpandedModelId(isExpanded ? null : m.id)}
                                  aria-expanded={isExpanded}
                                  aria-controls={isExpanded ? sheetId(m.id) : undefined}
                                  aria-label={`${isExpanded ? 'Masquer' : 'Afficher'} la fiche de ${m.id}`}
                                  className="-ml-1 inline-flex items-center gap-1 rounded px-1 py-0.5 text-left font-mono text-xs font-semibold text-[#f5f5f5] hover:bg-white/[0.06]"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="h-3.5 w-3.5 text-[#00c37b]" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5 text-[#8d948f]" />
                                  )}
                                  {m.id}
                                </button>
                                {isInConfig && (
                                  <span
                                    className="rounded bg-[#0f301f] px-1.5 py-0.5 font-mono text-[9px] text-[#5ee9b5]"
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
                                <span className="text-[10px] text-[#8d948f]">{m.provider}</span>
                              </div>
                              <button
                                type="button"
                                disabled={compareFull}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleCompare(m.id);
                                }}
                                aria-pressed={isCompared}
                                aria-label={`${isCompared ? 'Retirer' : 'Ajouter'} ${m.id} ${isCompared ? 'de' : 'à'} la comparaison`}
                                className={`mt-2 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                                  isCompared
                                    ? 'border-[#00c37b] bg-[#00c37b] text-[#010f07]'
                                    : compareFull
                                      ? 'cursor-not-allowed border-white/[0.06] bg-white/[0.02] text-[#8d948f] opacity-55'
                                      : 'border-white/[0.12] bg-[#0b0e0c] text-[#a0a7a2] hover:border-[#00c37b]/50 hover:text-[#f5f5f5]'
                                }`}
                                title={
                                  compareFull
                                    ? `Maximum ${MAX_COMPARE} modèles en comparaison simultanée`
                                    : isCompared
                                      ? 'Retirer de la comparaison'
                                      : 'Ajouter à la comparaison côte à côte'
                                }
                              >
                                {isCompared ? (
                                  <>
                                    <Check className="h-3 w-3" />
                                    Sélectionné
                                  </>
                                ) : (
                                  <>
                                    <GitCompareArrows className="h-3 w-3" />
                                    Comparer
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </td>

                        <td className="max-w-[155px] border-b border-white/[0.06] px-3 py-3 align-top font-mono text-[10px] text-[#d6dbd7]">
                          <div>{m.supportedEfforts.join(', ')}</div>
                          {m.avoidEfforts.length > 0 && (
                            <div className="mt-1 text-[#ff8f91]">
                              Éviter : {m.avoidEfforts.map((a) => a.effort).join(', ')}
                            </div>
                          )}
                        </td>

                        <td className="max-w-[200px] border-b border-white/[0.06] px-3 py-3 align-top text-[11px] text-[#d6dbd7]">
                          <div className="font-mono text-[#5ee9b5]">{m.reliableContextLabel}</div>
                          <div className="mt-0.5 text-[10px] text-[#8d948f]">
                            Annoncé : {m.announcedContextLabel}
                          </div>
                          {m.pricingCliffK && (
                            <span className="mt-1 inline-block rounded bg-[#ff6568]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#ff8f91]">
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

                        <td className="max-w-[330px] border-b border-white/[0.06] px-4 py-3 align-top text-[11px] leading-relaxed text-[#d6dbd7]">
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
                              <span className="inline-flex items-center gap-0.5 rounded border border-[#ff6568]/35 bg-[#ff6568]/10 px-1.5 py-0.2 font-mono text-[9px] text-[#ff8f91]">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                {m.pitfalls.length} piège{m.pitfalls.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          {m.uncertainFields.length > 0 && (
                            <p className="mt-1 text-[10px] text-[#ffd236]/85">
                              Non documenté : {m.uncertainFields.join(' · ')}
                            </p>
                          )}
                        </td>
                      </tr>

                      {/* EXPANDED OPERATIONAL MODEL SHEET */}
                      {isExpanded && (
                        <tr id={sheetId(m.id)} className="bg-[#0b0e0c]">
                          <td colSpan={11} className="border-b border-white/[0.1] px-5 py-4">
                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                              {/* Left: Recommended & Avoided Efforts + Compact Rule */}
                              <div className="space-y-3 lg:col-span-5">
                                <div className="rounded-lg border border-white/[0.08] bg-[#121513] p-3">
                                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5ee9b5]">
                                    <Wrench className="h-3.5 w-3.5" />
                                    Efforts recommandés par rôle
                                  </div>
                                  <div className="mt-2 flex flex-wrap gap-1.5">
                                    {ROLE_COLUMNS.filter((r) => m.recommendedEfforts[r.id]).map(
                                      (r) => (
                                        <span
                                          key={r.id}
                                          className="rounded border border-white/[0.1] bg-[#0b0e0c] px-2 py-1 text-[10px] text-[#d6dbd7]"
                                        >
                                          <strong className="text-[#f5f5f5]">{r.shortHeader}</strong> :{' '}
                                          <code className="font-mono text-[#ffd236]">
                                            {getRecommendedEffort(m, r.id)}
                                          </code>
                                        </span>
                                      ),
                                    )}
                                    <span className="rounded border border-white/[0.08] bg-[#1d201e] px-2 py-1 text-[10px] text-[#a0a7a2]">
                                      Défaut : <code className="font-mono text-[#f5f5f5]">{m.defaultEffort}</code>
                                    </span>
                                  </div>

                                  {m.avoidEfforts.length > 0 && (
                                    <div className="mt-2.5 space-y-1">
                                      {m.avoidEfforts.map((av) => (
                                        <div
                                          key={av.effort}
                                          className="rounded border border-[#ff6568]/30 bg-[#ff6568]/10 px-2.5 py-1.5 text-[11px] text-[#ff8f91]"
                                        >
                                          <strong className="font-mono">Éviter {av.effort} :</strong>{' '}
                                          {av.reason}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>

                                <div className="rounded-lg border border-white/[0.08] bg-[#121513] p-3 text-[11px]">
                                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#ffd236]">
                                    Règle compacte à retenir (contrat)
                                  </div>
                                  <p className="mt-1 font-mono text-[11px] text-[#e8ece9]">
                                    {m.compactLimit}
                                  </p>
                                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-2 text-[10px] text-[#a0a7a2]">
                                    <span>
                                      Harnais compatibles :{' '}
                                      <code className="font-mono text-[#f5f5f5]">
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
                                          ? 'border-[#00c37b]/45 bg-[#0f301f] text-[#a4f4cf] hover:bg-[#0f301f]/75'
                                          : 'border-[#00c37b]/35 bg-[#1d201e] text-[#f5f5f5] hover:border-[#00c37b]'
                                      }`}
                                    >
                                      {isInConfig ? (
                                        <>
                                          <Check className="h-3 w-3 text-[#00c37b]" />
                                          Dans le Configurateur .md (retirer)
                                        </>
                                      ) : (
                                        <>
                                          <Plus className="h-3 w-3 text-[#00c37b]" />
                                          Ajouter au Configurateur .md
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              </div>

                              {/* Right: Detailed Field Pitfalls & Rules */}
                              <div className="lg:col-span-7">
                                <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#ff8f91]">
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                  Pièges &amp; limites terrain sourcés ({m.pitfalls.length})
                                </div>
                                {m.pitfalls.length === 0 ? (
                                  <div className="rounded-lg border border-white/[0.08] bg-[#121513] p-3 text-xs text-[#a0a7a2]">
                                    Aucun piège critique spécifique recensé au-delà de la limite compacte.
                                  </div>
                                ) : (
                                  <div className="space-y-2">
                                    {m.pitfalls.map((p) => (
                                      <div
                                        key={p.id}
                                        className="rounded-lg border border-white/[0.08] bg-[#121513] p-3 text-xs"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex items-center gap-1.5">
                                            <span
                                              className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase ${SEVERITY_STYLES[p.severity]}`}
                                            >
                                              {SEVERITY_LABELS[p.severity]}
                                            </span>
                                            <span className="font-semibold text-[#f5f5f5]">
                                              {p.summary}
                                            </span>
                                          </div>
                                          {p.issueRef && (
                                            <span className="rounded bg-black/45 px-1.5 py-0.5 font-mono text-[10px] text-[#ff8f91]">
                                              <IssueRefLinks issueRef={p.issueRef} />
                                            </span>
                                          )}
                                        </div>
                                        <p className="mt-1 text-[11px] text-[#a0a7a2]">
                                          <strong className="text-[#d6dbd7]">Impact : </strong>
                                          {p.impact}
                                        </p>
                                        <p className="mt-1.5 rounded border border-[#00c37b]/25 bg-[#0f301f]/55 px-2.5 py-1 text-[11px] text-[#a4f4cf]">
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] bg-[#0b0e0c] px-4 py-2.5 text-[11px] text-[#a0a7a2]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <Eye className="h-3.5 w-3.5 text-[#8d948f]" />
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
          <span className="font-mono text-[10px] text-[#8d948f]">
            Cliquer sur une ligne pour la fiche · « Comparer » pour un duel (2–3 modèles)
          </span>
        </div>
      </div>

      {/* FLOATING COMPARISON DOCK (when >= 1 model selected) */}
      {comparedModels.length > 0 && (
        <div
          role="region"
          aria-label="Modèles sélectionnés pour la comparaison"
          data-compare-dock=""
          tabIndex={-1}
          className="fixed bottom-4 left-1/2 z-30 w-[min(94vw,860px)] -translate-x-1/2 rounded-2xl border border-[#00c37b]/45 bg-[#121513]/95 px-4 py-3 shadow-2xl shadow-black/80 backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                role="status"
                className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#5ee9b5]"
              >
                <GitCompareArrows className="h-4 w-4 text-[#00c37b]" />
                Duel ({comparedModels.length}/{MAX_COMPARE})
              </span>
              {comparedModels.map((m) => (
                <span
                  key={m.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#1d201e] px-2.5 py-1 font-mono text-[11px] text-[#f5f5f5]"
                >
                  {m.id}
                  <button
                    type="button"
                    onClick={() => toggleCompare(m.id)}
                    className="rounded-full p-0.5 text-[#a0a7a2] hover:bg-white/10 hover:text-[#f5f5f5]"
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
                className="rounded-lg border border-white/[0.12] bg-[#1d201e] px-2.5 py-1.5 text-xs text-[#a0a7a2] transition hover:text-[#f5f5f5]"
              >
                Vider
              </button>
              <button
                type="button"
                disabled={comparedModels.length < 2}
                onClick={() => setCompareModalOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  comparedModels.length >= 2
                    ? 'bg-[#00c37b] text-[#010f07] hover:bg-[#00d294]'
                    : 'cursor-not-allowed border border-white/10 bg-white/5 text-[#8d948f]'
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
