import { Suspense, lazy, useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Compass, GitCompareArrows, LayoutGrid, Layers, Table2 } from 'lucide-react';
import { CATALOG_COUNTS, DOCUMENTED_MODELS } from '../data/cards';
import changelogLatest from '../data/changelog-latest.json';
import { MODELS, getModelById } from '../data/ssot';
import { CHANGELOG_PAGE } from '../navigation';
import type { HarnessId, ModelSpec, RoleId } from '../types/schema';
import { BacklogSection } from './catalog/BacklogSection';
import { CatalogFilterBar } from './catalog/CatalogFilterBar';
import { CompareDock } from './catalog/CompareDock';
import {
  NO_FILTERS,
  defaultSortDir,
  filterModels,
  sortModels,
  type SortDir,
  type SortKey,
} from './catalog/filters';
import { formatDate, formatStackButtonLabel, plural } from './catalog/format';
import { ModelCardsView } from './catalog/ModelCardsView';
import { ModelTableView } from './catalog/ModelTableView';
import { MAX_COMPARE, QUICK_COMPARE_PRESETS, ROLE_COLUMNS } from './catalog/roles';
import { ScoreCell } from './catalog/ScoreCell';
import { ChunkErrorBoundary } from './ChunkErrorBoundary';

const ChoiceAssistant = lazy(() =>
  import('./catalog/ChoiceAssistant').then((m) => ({ default: m.ChoiceAssistant })),
);
const ModelCompareModal = lazy(() =>
  import('./catalog/ModelCompareModal').then((m) => ({ default: m.ModelCompareModal })),
);

interface ModelsCatalogTabProps {
  enabledModelIds: string[];
  activePresetLabel?: string | null;
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
  /** Une fiche est ouverte par-dessus : le comparateur lui laisse la place. */
  cardOpen?: boolean;
}

const VIEWS = [
  { id: 'cards', label: 'Cartes', icon: LayoutGrid },
  { id: 'table', label: 'Tableau', icon: Table2 },
] as const;

export function ModelsCatalogTab({
  enabledModelIds,
  activePresetLabel = null,
  onToggleModelInConfig,
  cardOpen = false,
}: ModelsCatalogTabProps) {
  const [guideOpen, setGuideOpen] = useState(false);
  /** Replié par défaut : filtres avancés sur bureau, tous les filtres et légende sur mobile. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedTaskRole, setSelectedTaskRole] = useState<RoleId>('builders');
  const [onlyActiveFromConfig, setOnlyActiveFromConfig] = useState(false);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('cards');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareModalOpen, setCompareModalOpen] = useState(false);

  const guidePanelId = useId();
  const sortSelectId = useId();
  const filtersPanelId = useId();
  const displayPanelId = useId();
  const enabledSet = useMemo(() => new Set(enabledModelIds), [enabledModelIds]);
  const comparedModels = useMemo(
    () => compareIds.map(getModelById).filter((m): m is ModelSpec => m !== undefined),
    [compareIds],
  );

  const matches = useMemo(() => {
    const pool = onlyActiveFromConfig ? DOCUMENTED_MODELS.filter((m) => enabledSet.has(m.id)) : DOCUMENTED_MODELS;
    return sortModels(filterModels(pool, filters), sortKey, sortDir);
  }, [onlyActiveFromConfig, enabledSet, filters, sortKey, sortDir]);

  const resultText = `${matches.length}/${DOCUMENTED_MODELS.length} modèles`;

  // Le comparateur ne propose le retrait qu'à partir de 3 modèles : il ne descend jamais sous 2.
  const toggleCompare = (modelId: string) =>
    setCompareIds((prev) => {
      if (prev.includes(modelId)) return prev.filter((id) => id !== modelId);
      return prev.length < MAX_COMPARE ? [...prev, modelId] : prev;
    });

  const applyQuickCompare = (ids: string[]) => {
    const valid = ids.filter((id) => getModelById(id)).slice(0, MAX_COMPARE);
    setCompareIds(valid);
    if (valid.length >= 2) setCompareModalOpen(true);
  };

  /** En-tête du tableau : sens initial, sens inverse, puis ordre du catalogue. */
  const handleSort = (nextKey: SortKey) => {
    const initialDir = defaultSortDir(nextKey);
    if (sortKey !== nextKey) {
      setSortKey(nextKey);
      setSortDir(initialDir);
    } else if (sortDir === initialDir) {
      setSortDir(initialDir === 'desc' ? 'asc' : 'desc');
    } else {
      setSortKey('default');
      setSortDir('desc');
    }
  };

  const resetFilters = () => {
    setFilters(NO_FILTERS);
    setOnlyActiveFromConfig(false);
    setSortKey('default');
    setSortDir('desc');
  };
  const hasActiveFilters =
    onlyActiveFromConfig ||
    sortKey !== 'default' ||
    JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);

  const listProps = {
    enabledSet,
    onToggleModelInConfig,
    compareIds,
    onToggleCompare: toggleCompare,
  };
  const highlightedRole = guideOpen ? selectedTaskRole : null;

  const stackTitle = activePresetLabel
    ? `Sélection issue du profil « ${activePresetLabel} » (modifiable dans le Configurateur .md). Limite l’assistant et la liste à ces modèles.`
    : 'Sélection personnalisée (modifiable dans le Configurateur .md). Limite l’assistant et la liste à ces modèles.';

  return (
    <div className={compareIds.length > 0 ? 'pb-28' : ''}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2.5">
        <p className="text-sm text-ink-secondary">
          {plural(CATALOG_COUNTS.cards, 'fiche')}, dont {CATALOG_COUNTS.reviewed} avec revue croisée, et {CATALOG_COUNTS.backlog} à documenter.
          <span className="max-md:hidden">
            {' '}
            Ouvrez une fiche pour les preuves, les prix et les bugs suivis.
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyActiveFromConfig((v) => !v)}
            aria-pressed={onlyActiveFromConfig}
            className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
              onlyActiveFromConfig
                ? 'border-action/55 bg-action-surface text-action-text-strong'
                : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
            }`}
            title={stackTitle}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {formatStackButtonLabel(activePresetLabel, enabledModelIds.length)}
          </button>
          <button
            type="button"
            onClick={() => setGuideOpen((v) => !v)}
            aria-expanded={guideOpen}
            aria-controls={guideOpen ? guidePanelId : undefined}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Assistant de choix
            {guideOpen ? (
              <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {changelogLatest.latest && (
        <p className="mb-2 flex items-center gap-x-2 gap-y-0.5 text-[13px] leading-5 text-ink-muted max-sm:flex-wrap">
          <span className="shrink-0 font-medium text-ink-secondary">
            Dernier mouvement ({formatDate(changelogLatest.latest.date, 'short').replace(/ \d{4}$/, '')}) :
          </span>
          <span className="min-w-0 truncate text-ink-secondary max-sm:whitespace-normal">
            {changelogLatest.latest.summary}
          </span>
          <a
            href={CHANGELOG_PAGE}
            className="ml-auto shrink-0 font-medium text-action-text underline-offset-2 hover:text-action-text-strong hover:underline"
          >
            Nouveautés →
          </a>
        </p>
      )}

      {guideOpen && (
        <ChunkErrorBoundary
          wrapperClassName="mb-5"
          title="L’assistant n’a pas pu être chargé."
          advice="Connexion perdue ou nouvelle version de Takt en ligne : rechargez la page."
        >
          <Suspense fallback={<p role="status" className="mb-5 text-sm text-ink-muted">Chargement de l’assistant…</p>}>
            <ChoiceAssistant
              id={guidePanelId}
              selectedTaskRole={selectedTaskRole}
              onSelectRole={setSelectedTaskRole}
              onlyActiveFromConfig={onlyActiveFromConfig}
              enabledSet={enabledSet}
              onToggleModelInConfig={onToggleModelInConfig}
              onQuickCompare={applyQuickCompare}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

      <div className="rounded-xl border border-border bg-surface">
        <CatalogFilterBar
          filters={filters}
          onChange={setFilters}
          onReset={hasActiveFilters ? resetFilters : null}
          resultText={resultText}
          panelOpen={filtersOpen}
          onTogglePanel={() => setFiltersOpen((v) => !v)}
          panelIds={[filtersPanelId, displayPanelId]}
        />

        <div className="space-y-1.5 border-b border-border-subtle px-3 py-2 text-[13px] text-ink-secondary sm:px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              id={displayPanelId}
              className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 ${filtersOpen ? '' : 'max-md:hidden'}`}
            >
              <span className="text-ink-muted">Notes par rôle :</span>
              <span className="inline-flex items-center gap-1">
                <ScoreCell value={5} /> Premier choix
              </span>
              <span className="inline-flex items-center gap-1">
                <ScoreCell value={4} /> Solide
              </span>
              <span className="inline-flex items-center gap-1">
                <ScoreCell value={3} /> Tâche bornée
              </span>
              <span className="inline-flex items-center gap-1">
                <ScoreCell value={2} /> Dépannage
              </span>
              <span className="inline-flex items-center gap-1">
                <ScoreCell value={1} /> À éviter
              </span>
              <span>n.m. : non mesuré</span>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2 max-md:ml-0 max-md:w-full">
              <label htmlFor={sortSelectId} className="sr-only">
                Trier la liste
              </label>
              <select
                id={sortSelectId}
                value={sortKey}
                onChange={(e) => {
                  const next = e.target.value as SortKey;
                  setSortKey(next);
                  setSortDir(defaultSortDir(next));
                }}
                className="max-w-full rounded-lg border border-border bg-bg px-2 py-1 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus max-md:min-h-10 max-md:min-w-40 max-md:flex-1"
              >
                <option value="default">Ordre du catalogue</option>
                {ROLE_COLUMNS.map((r) => (
                  <option key={r.id} value={r.id}>
                    Tri : {r.shortHeader}
                  </option>
                ))}
                <option value="reliableContext">Tri : contexte fiable</option>
                <option value="apiInput">Tri : prix API (entrée)</option>
                <option value="speed">Tri : vitesse</option>
              </select>
              <div
                role="group"
                aria-label="Affichage du catalogue"
                className="inline-flex rounded-lg border border-border bg-bg p-0.5"
              >
                {VIEWS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={view === id}
                    onClick={() => setView(id)}
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium transition max-md:min-h-10 max-md:px-2 ${
                      view === id
                        ? 'bg-action-surface text-ink ring-1 ring-action/50'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 max-sm:hidden" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {QUICK_COMPARE_PRESETS.length > 0 && (
            <div className={`flex flex-wrap items-center gap-1.5 ${filtersOpen ? '' : 'max-md:hidden'}`}>
              {QUICK_COMPARE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyQuickCompare(preset.ids)}
                  className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-border bg-bg px-2.5 py-0.5 text-left text-xs font-medium text-ink-strong transition hover:border-border-strong max-md:min-h-10 max-md:py-1"
                >
                  <GitCompareArrows className="h-3 w-3 shrink-0 text-ink-secondary" aria-hidden="true" />
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {matches.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-ink-muted">
            Aucun modèle ne correspond à ces filtres.{' '}
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-action-text underline hover:text-action-text-strong"
            >
              Réinitialiser les filtres
            </button>
          </p>
        ) : view === 'cards' ? (
          <ModelCardsView
            models={matches}
            highlightedRole={ROLE_COLUMNS.find((r) => r.id === sortKey)?.id ?? highlightedRole}
            {...listProps}
          />
        ) : (
          <ModelTableView
            models={matches}
            highlightedRole={highlightedRole}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={handleSort}
            {...listProps}
          />
        )}
      </div>

      {MODELS.length > DOCUMENTED_MODELS.length && <BacklogSection {...listProps} />}

      {comparedModels.length > 0 && (
        <CompareDock
          models={comparedModels}
          onRemove={toggleCompare}
          onClear={() => setCompareIds([])}
          onOpen={() => setCompareModalOpen(true)}
        />
      )}
      {compareModalOpen && !cardOpen && comparedModels.length >= 2 && (
        <ChunkErrorBoundary
          title="Le comparateur n’a pas pu être chargé."
          advice="Vérifiez votre connexion et rechargez la page."
        >
          <Suspense fallback={<p role="status" className="text-center text-sm">Ouverture…</p>}>
            <ModelCompareModal
              models={comparedModels}
              enabledSet={enabledSet}
              onClose={() => setCompareModalOpen(false)}
              onRemoveModel={toggleCompare}
              onToggleInConfig={onToggleModelInConfig}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}
    </div>
  );
}
