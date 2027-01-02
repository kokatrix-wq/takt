import { useId, type ReactNode } from 'react';
import { ChevronDown, Filter, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { DOCUMENTED_MODELS } from '../../data/cards';
import { governanceData } from '../../data/ssot';
import type { EffortLevel } from '../../types/schema';
import {
  countAdvancedFilters,
  countPanelFilters,
  type CatalogFilters,
  type ContextFilter,
} from './filters';
import { plural } from './format';
import { STATUS_LABELS } from './ModelBadges';
import { CAPABILITY_BADGES, ROLE_COLUMNS } from './roles';

const EFFORTS: readonly EffortLevel[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const PROVIDERS = [...new Set(DOCUMENTED_MODELS.map((m) => m.provider))];

const CONTEXT_LABELS: Record<Exclude<ContextFilter, 'all'>, string> = {
  'reliable-documented': 'Seuil fiable documenté',
  'no-pricing-cliff': 'Aucun palier de prix connu',
  'announced-1m-plus': 'Annoncé ≥ 1M',
};

const OPEN_BUGS_LABELS = {
  with: 'Au moins un',
  without: 'Aucun recensé',
} as const;

interface FilterSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  children: ReactNode;
}

function FilterSelect({ label, value, onChange, className = '', children }: FilterSelectProps) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-bg px-2 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus md:py-1.5"
      >
        {children}
      </select>
    </label>
  );
}

interface CatalogFilterBarProps {
  filters: CatalogFilters;
  onChange: (next: CatalogFilters) => void;
  /** `null` : rien à réinitialiser. */
  onReset: (() => void) | null;
  /** Compte des résultats, annoncé aux lecteurs d'écran. */
  resultText: string;
  /** Panneau déplié : filtres avancés sur bureau, ensemble des filtres et légende sur mobile. */
  panelOpen: boolean;
  onTogglePanel: () => void;
  /** Ids des blocs que le bouton mobile déplie ; le premier est rendu ici. */
  panelIds: readonly [string, string];
}

export function CatalogFilterBar({
  filters,
  onChange,
  onReset,
  resultText,
  panelOpen,
  onTogglePanel,
  panelIds,
}: CatalogFilterBarProps) {
  const advancedPanelId = useId();
  const panelCount = countPanelFilters(filters);
  const advancedCount = countAdvancedFilters(filters);
  // Les options viennent des listes ci-dessous : la valeur lue est toujours du type du champ.
  const set = (key: keyof CatalogFilters) => (value: string) =>
    onChange({ ...filters, [key]: value } as CatalogFilters);

  const activeAdvancedBadges = [
    filters.status !== 'all' && {
      key: 'status',
      label: `Statut : ${STATUS_LABELS[filters.status]}`,
      clear: () => set('status')('all'),
    },
    filters.context !== 'all' && {
      key: 'context',
      label: `Contexte : ${CONTEXT_LABELS[filters.context]}`,
      clear: () => set('context')('all'),
    },
    filters.openBugs !== 'all' && {
      key: 'openBugs',
      label: `Bugs ouverts : ${OPEN_BUGS_LABELS[filters.openBugs]}`,
      clear: () => set('openBugs')('all'),
    },
    filters.effort !== 'all' && {
      key: 'effort',
      label: `Effort : ${filters.effort}`,
      clear: () => set('effort')('all'),
    },
    ...CAPABILITY_BADGES.filter((c) => filters.capabilities.includes(c.key)).map((c) => ({
      key: `cap-${c.key}`,
      label: c.label,
      clear: () => onChange({ ...filters, capabilities: filters.capabilities.filter((k) => k !== c.key) }),
    })),
  ].filter((item): item is { key: string; label: string; clear: () => void } => Boolean(item));

  return (
    <div className="space-y-2.5 rounded-t-xl border-b border-border-subtle bg-surface-active p-3 sm:px-4">
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-0 flex-1 basis-52">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted md:top-2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => set('search')(e.target.value)}
            aria-label="Rechercher un modèle"
            placeholder="Modèle, fournisseur, piège, issue (#2010)…"
            className="w-full rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-action focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus md:py-1.5"
          />
        </div>
        <button
          type="button"
          onClick={onTogglePanel}
          aria-expanded={panelOpen}
          aria-controls={`${panelIds[0]} ${advancedPanelId} ${panelIds[1]}`}
          className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition md:hidden ${
            panelCount > 0
              ? 'border-action/55 bg-action-surface text-action-text-strong'
              : 'border-border bg-surface text-ink'
          }`}
        >
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          Filtres{panelCount > 0 && ` (${plural(panelCount, 'actif')})`}
          <ChevronDown
            className={`h-3.5 w-3.5 opacity-70 transition-transform ${panelOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        <div
          id={panelIds[0]}
          className={`grid w-full grid-cols-1 gap-2 max-md:order-last sm:grid-cols-3 md:contents ${
            panelOpen ? '' : 'max-md:hidden'
          }`}
        >
          <FilterSelect
            label="Famille (note ≥ 4)"
            value={filters.role}
            onChange={set('role')}
            className="md:w-44 lg:w-48"
          >
            <option value="all">Toutes</option>
            {ROLE_COLUMNS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fullLabel}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            label="Fournisseur"
            value={filters.provider}
            onChange={set('provider')}
            className="md:w-36"
          >
            <option value="all">Tous</option>
            {PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            label="Harnais compatible"
            value={filters.harness}
            onChange={set('harness')}
            className="md:w-40 lg:w-44"
          >
            <option value="all">Tous</option>
            {governanceData.harnesses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </FilterSelect>
        </div>

        <button
          type="button"
          onClick={onTogglePanel}
          aria-expanded={panelOpen}
          aria-controls={advancedPanelId}
          className={`hidden min-h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition md:inline-flex ${
            advancedCount > 0
              ? 'border-action/55 bg-action-surface text-action-text-strong'
              : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Filtres avancés{advancedCount > 0 && ` (${advancedCount})`}
          <ChevronDown
            className={`h-3.5 w-3.5 opacity-70 transition-transform ${panelOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink max-md:min-h-10"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Réinitialiser
          </button>
        )}
        <span
          role="status"
          className="self-center text-[13px] tabular-nums text-ink-secondary md:self-end md:pb-1.5"
        >
          {resultText}
        </span>
      </div>

      {!panelOpen && activeAdvancedBadges.length > 0 && (
        <div role="group" className="flex flex-wrap items-center gap-1.5" aria-label="Filtres avancés actifs">
          {activeAdvancedBadges.map((badge) => (
            <button
              key={badge.key}
              type="button"
              onClick={badge.clear}
              aria-label={`Retirer le filtre ${badge.label}`}
              className="inline-flex min-h-7 items-center gap-1 rounded-full border border-action/45 bg-action-surface px-2.5 py-0.5 text-xs font-medium text-action-text-strong transition hover:border-action"
            >
              {badge.label}
              <X className="h-3 w-3 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      <div
        id={advancedPanelId}
        hidden={!panelOpen}
        className="space-y-2.5 border-t border-border-subtle pt-2.5"
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <FilterSelect label="Statut" value={filters.status} onChange={set('status')}>
            <option value="all">Tous</option>
            {Object.entries(STATUS_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Contexte" value={filters.context} onChange={set('context')}>
            <option value="all">Tous</option>
            {Object.entries(CONTEXT_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Bugs ouverts" value={filters.openBugs} onChange={set('openBugs')}>
            <option value="all">Indifférent</option>
            {Object.entries(OPEN_BUGS_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Effort supporté" value={filters.effort} onChange={set('effort')}>
            <option value="all">Indifférent</option>
            {EFFORTS.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </FilterSelect>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Capacités requises">
          <Filter className="mr-1 h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          {CAPABILITY_BADGES.map((cap) => {
            const active = filters.capabilities.includes(cap.key);
            return (
              <button
                key={cap.key}
                type="button"
                onClick={() =>
                  onChange({
                    ...filters,
                    capabilities: active
                      ? filters.capabilities.filter((c) => c !== cap.key)
                      : [...filters.capabilities, cap.key],
                  })
                }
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
      </div>
    </div>
  );
}
