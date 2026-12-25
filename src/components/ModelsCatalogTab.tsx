import { Suspense, lazy, useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Compass, GitCompareArrows, LayoutGrid, Layers, Table2 } from 'lucide-react';
import { CATALOG_COUNTS, TOP_MODELS } from '../data/cards';
import { MODELS, getModelById } from '../data/ssot';
import type { HarnessId, ModelSpec, RoleId } from '../types/schema';
import { BacklogSection } from './catalog/BacklogSection';
import { CatalogFilterBar } from './catalog/CatalogFilterBar';
import { CompareDock } from './catalog/CompareDock';
import { NO_FILTERS, filterModels, sortModels, type SortDir, type SortKey } from './catalog/filters';
import { plural } from './catalog/format';
import type { ModelGroup } from './catalog/ModelBadges';
import { ModelCardsView } from './catalog/ModelCardsView';
import { ModelCompareModal } from './catalog/ModelCompareModal';
import { ModelTableView } from './catalog/ModelTableView';
import { MAX_COMPARE, QUICK_COMPARE_PRESETS, ROLE_COLUMNS } from './catalog/roles';
import { ScoreCell } from './catalog/ScoreCell';
import { ChunkErrorBoundary } from './ChunkErrorBoundary';

const ChoiceAssistant = lazy(() =>
  import('./catalog/ChoiceAssistant').then((m) => ({ default: m.ChoiceAssistant })),
);

interface ModelsCatalogTabProps {
  enabledModelIds: string[];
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
  onToggleModelInConfig,
  cardOpen = false,
}: ModelsCatalogTabProps) {
  const [guideOpen, setGuideOpen] = useState(false);
  /** Sans effet à partir de `md`, où tout est visible. */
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

  const { matches, undocumentedContext } = useMemo(() => {
    const pool = onlyActiveFromConfig ? TOP_MODELS.filter((m) => enabledSet.has(m.id)) : TOP_MODELS;
    const result = filterModels(pool, filters);
    return {
      matches: sortModels(result.matches, sortKey, sortDir),
      undocumentedContext: sortModels(result.undocumentedContext, sortKey, sortDir),
    };
  }, [onlyActiveFromConfig, enabledSet, filters, sortKey, sortDir]);

  const groups: ModelGroup[] = [
    { id: 'matches', notice: null, models: matches },
    {
      id: 'undocumented',
      notice: `Seuil fiable non documenté (${undocumentedContext.length}) : ces modèles passent vos autres filtres, mais aucune source ne dit s’ils tiennent ${filters.minContextK}K.`,
      models: undocumentedContext,
    },
  ].filter((g) => g.models.length > 0);

  const resultText =
    `${matches.length}/${TOP_MODELS.length} modèles` +
    (undocumentedContext.length > 0 ? ` + ${undocumentedContext.length} au seuil non documenté` : '');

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

  /** En-tête du tableau : décroissant, croissant, puis ordre du catalogue. */
  const handleSort = (nextKey: SortKey) => {
    if (sortKey !== nextKey) {
      setSortKey(nextKey);
      setSortDir('desc');
    } else if (sortDir === 'desc') {
      setSortDir('asc');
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

  return (
    <div className={compareIds.length > 0 ? 'pb-28' : ''}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-secondary">
          {plural(CATALOG_COUNTS.cards, 'fiche')}, dont {CATALOG_COUNTS.verified} vérifiées sur sources.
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
            title="Limiter l’assistant et la liste aux modèles cochés dans le Configurateur .md"
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Ma pile active ({enabledModelIds.length})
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

        <div
          id={displayPanelId}
          className={`flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-3 py-3 text-[13px] text-ink-secondary sm:px-4 ${
            filtersOpen ? '' : 'max-md:hidden'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-ink-muted">Notes par rôle :</span>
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
          <div className="flex flex-wrap items-center gap-2">
            {QUICK_COMPARE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyQuickCompare(preset.ids)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-bg px-3 py-1 text-left font-medium text-ink-strong transition hover:border-border-strong"
              >
                <GitCompareArrows className="h-3 w-3 shrink-0 text-ink-secondary" aria-hidden="true" />
                {preset.label}
              </button>
            ))}
            <label htmlFor={sortSelectId} className="sr-only">
              Trier la liste
            </label>
            <select
              id={sortSelectId}
              value={sortKey}
              onChange={(e) => {
                setSortKey(e.target.value as SortKey);
                setSortDir('desc');
              }}
              className="max-w-full rounded-lg border border-border bg-bg px-2 py-1.5 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
            >
              <option value="default">Ordre du catalogue</option>
              {ROLE_COLUMNS.map((r) => (
                <option key={r.id} value={r.id}>
                  Tri : {r.shortHeader}
                </option>
              ))}
              <option value="reliableContext">Tri : contexte fiable</option>
            </select>
            <div
              role="group"
              aria-label="Affichage du catalogue"
              className="inline-flex rounded-lg border border-border bg-bg p-1"
            >
              {VIEWS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={view === id}
                  onClick={() => setView(id)}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium transition ${
                    view === id
                      ? 'bg-action-surface text-ink ring-1 ring-action/50'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {groups.length === 0 ? (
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
            groups={groups}
            highlightedRole={ROLE_COLUMNS.find((r) => r.id === sortKey)?.id ?? highlightedRole}
            {...listProps}
          />
        ) : (
          <ModelTableView
            groups={groups}
            highlightedRole={highlightedRole}
            sortKey={sortKey}
            sortDir={sortDir}
            onSort={handleSort}
            {...listProps}
          />
        )}
      </div>

      {MODELS.length > TOP_MODELS.length && <BacklogSection {...listProps} />}

      {comparedModels.length > 0 && (
        <CompareDock
          models={comparedModels}
          onRemove={toggleCompare}
          onClear={() => setCompareIds([])}
          onOpen={() => setCompareModalOpen(true)}
        />
      )}
      {compareModalOpen && !cardOpen && comparedModels.length >= 2 && (
        <ModelCompareModal
          models={comparedModels}
          enabledSet={enabledSet}
          onClose={() => setCompareModalOpen(false)}
          onRemoveModel={toggleCompare}
          onToggleInConfig={onToggleModelInConfig}
        />
      )}
    </div>
  );
}
