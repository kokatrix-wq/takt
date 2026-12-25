import { ChevronDown, Filter, RotateCcw, Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { TOP_MODELS } from '../../data/cards';
import { governanceData } from '../../data/ssot';
import type { EffortLevel } from '../../types/schema';
import { countPanelFilters, type CatalogFilters } from './filters';
import { plural } from './format';
import { STATUS_LABELS } from './ModelBadges';
import { CAPABILITY_BADGES, ROLE_COLUMNS } from './roles';

const EFFORTS: readonly EffortLevel[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const CONTEXT_STEPS_K = [200, 250, 300, 400];
const PROVIDERS = [...new Set(TOP_MODELS.map((m) => m.provider))];

interface FilterSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}

function FilterSelect({ label, value, onChange, children }: FilterSelectProps) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-xs font-medium text-ink-muted">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-bg px-2 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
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
  /** Sous `md` seulement : le panneau est replié par défaut. */
  panelOpen: boolean;
  onTogglePanel: () => void;
  /** Ids des blocs que le bouton « Filtres » déplie ; le premier est rendu ici. */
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
  const activeCount = countPanelFilters(filters);
  // Les options viennent des listes ci-dessous : la valeur lue est toujours du type du champ.
  const set = (key: keyof CatalogFilters) => (value: string) =>
    onChange({ ...filters, [key]: value } as CatalogFilters);

  return (
    <div className="space-y-3 rounded-t-xl border-b border-border-subtle bg-surface-active p-3 sm:p-4">
      <div className={`flex flex-wrap items-center gap-2.5 ${panelOpen ? '' : 'max-md:mb-0'}`}>
        <div className="relative min-w-0 flex-1 basis-64">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => set('search')(e.target.value)}
            aria-label="Rechercher un modèle"
            placeholder="Modèle, fournisseur, piège, issue (#2010)…"
            className="w-full rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-action focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
          />
        </div>
        <button
          type="button"
          onClick={onTogglePanel}
          aria-expanded={panelOpen}
          aria-controls={panelIds.join(' ')}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition md:hidden ${
            activeCount > 0
              ? 'border-action/55 bg-action-surface text-action-text-strong'
              : 'border-border bg-surface text-ink'
          }`}
        >
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          Filtres{activeCount > 0 && ` (${plural(activeCount, 'actif')})`}
          <ChevronDown
            className={`h-3.5 w-3.5 opacity-70 transition-transform ${panelOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Réinitialiser
          </button>
        )}
        <span role="status" className="text-[13px] tabular-nums text-ink-secondary">
          {resultText}
        </span>
      </div>

      <div id={panelIds[0]} className={`space-y-3 ${panelOpen ? '' : 'max-md:hidden'}`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
          <FilterSelect label="Fournisseur" value={filters.provider} onChange={set('provider')}>
            <option value="all">Tous</option>
            {PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Harnais compatible" value={filters.harness} onChange={set('harness')}>
            <option value="all">Tous</option>
            {governanceData.harnesses.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Famille (note ≥ 4)" value={filters.role} onChange={set('role')}>
            <option value="all">Toutes</option>
            {ROLE_COLUMNS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fullLabel}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Statut" value={filters.status} onChange={set('status')}>
            <option value="all">Tous</option>
            {Object.entries(STATUS_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            label="Contexte fiable min."
            value={filters.minContextK === null ? 'all' : String(filters.minContextK)}
            onChange={(v) => onChange({ ...filters, minContextK: v === 'all' ? null : Number(v) })}
          >
            <option value="all">Indifférent</option>
            {CONTEXT_STEPS_K.map((k) => (
              <option key={k} value={k}>
                ≥ {k}K
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Bugs ouverts" value={filters.openBugs} onChange={set('openBugs')}>
            <option value="all">Indifférent</option>
            <option value="with">Au moins un</option>
            <option value="without">Aucun recensé</option>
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
