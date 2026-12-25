import { useEffect, useId, useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ExternalLink, FileText, Image as ImageIcon, Search, X } from 'lucide-react';
import { cardHref } from '../cardLink';
import { getCardMeta } from '../data/cards';
import {
  loadModelDossierMarkdown,
  type ModelDossierMeta,
} from '../data/modelReportsLoader';
import { MODELS, getModelById } from '../data/ssot';
import type { HarnessId } from '../types/schema';
import { formatDate } from './catalog/format';
import { modelName } from './catalog/ModelBadges';
import { HARNESS_STYLES } from './harnessStyles';
import { ReportReader } from './ReportReader';
import { tabKeyDown } from './tabKeyDown';

interface EnrichedDossier {
  dossier: ModelDossierMeta;
  displayName: string;
  provider: string;
  harness: HarnessId | null;
  hasCard: boolean;
}

interface ProviderGroup {
  provider: string;
  items: EnrichedDossier[];
}

interface ModelDossierReaderProps {
  dossier: ModelDossierMeta;
  displayName: string;
  hasCard: boolean;
  loadMarkdown: (id: string) => Promise<string>;
  initialMarkdown?: string;
  panelId: string;
  labelledById: string;
  onRetry: () => void;
}

/** Charge le Markdown d'un dossier à la demande et le passe au lecteur commun `ReportReader`. */
function ModelDossierReader({
  dossier,
  displayName,
  hasCard,
  loadMarkdown,
  initialMarkdown,
  panelId,
  labelledById,
  onRetry,
}: ModelDossierReaderProps) {
  const [markdown, setMarkdown] = useState<string | null>(initialMarkdown ?? null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialMarkdown !== undefined) return;
    let active = true;
    loadMarkdown(dossier.id).then(
      (loaded) => {
        if (active) setMarkdown(loaded);
      },
      (err) => {
        if (active) {
          setError(
            err instanceof Error && err.message
              ? err.message
              : 'Le contenu du dossier n’a pas pu être récupéré.',
          );
        }
      },
    );
    return () => {
      active = false;
    };
  }, [dossier.id, initialMarkdown, loadMarkdown]);

  const loading = markdown === null && error === null;

  return (
    <ReportReader
      title={dossier.title || displayName}
      searchLabel={`Recherche dans ${displayName}`}
      sourceFile={dossier.sourceFile}
      dateLabel="Recherche du"
      dateValue={formatDate(dossier.researchedAt, 'short')}
      extraHeaderMeta={
        <>
          <span className="tabular-nums">
            Sortie : <strong className="text-ink">{formatDate(dossier.releaseDate, 'short')}</strong>
          </span>
          {hasCard && (
            <a
              href={cardHref(dossier.id)}
              className="inline-flex items-center gap-1 rounded-md border border-action/40 bg-action-surface/60 px-2 py-0.5 text-xs font-medium text-action-text-strong transition hover:border-action hover:bg-action hover:text-action-ink"
            >
              Voir la fiche
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </>
      }
      markdown={markdown}
      loading={loading}
      error={error}
      onRetry={onRetry}
      resetSearchLabel="Voir tout le dossier"
      emptySearchSubject="ce dossier"
      tocAriaLabel={`Sommaire du dossier ${displayName}`}
      panelId={panelId}
      labelledById={labelledById}
    />
  );
}

export interface ModelDossiersSectionProps {
  dossiers: readonly ModelDossierMeta[];
  selectedDossierId: string | null;
  onSelectDossier: (id: string) => void;
  missingDossierId: string | null;
  onDismissMissingDossier: () => void;
  loadDossierMarkdown?: (id: string) => Promise<string>;
  initialDossierMarkdownById?: Readonly<Record<string, string>>;
  panelId: string;
  labelledById: string;
}

export function ModelDossiersSection({
  dossiers,
  selectedDossierId,
  onSelectDossier,
  missingDossierId,
  onDismissMissingDossier,
  loadDossierMarkdown: loadMarkdownProp = loadModelDossierMarkdown,
  initialDossierMarkdownById,
  panelId,
  labelledById,
}: ModelDossiersSectionProps) {
  const uid = useId();
  const dossierTabId = (id: string) => `${uid}-model-dossier-${id}`;
  const readerPanelId = `${uid}-model-dossier-panel`;
  const filterInputId = `${uid}-model-dossier-filter`;
  const quickSelectId = `${uid}-model-dossier-select`;

  const [selectorFilter, setSelectorFilter] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  const catalogOrder = useMemo(() => new Map(MODELS.map((m, idx) => [m.id, idx])), []);
  const providerOrder = useMemo(() => {
    const order = new Map<string, number>();
    for (const model of MODELS) {
      if (!order.has(model.provider)) order.set(model.provider, order.size);
    }
    return order;
  }, []);

  const enrichedDossiers = useMemo<EnrichedDossier[]>(() => {
    return dossiers
      .map((dossier) => {
        const model = getModelById(dossier.id);
        const card = getCardMeta(dossier.id);
        return {
          dossier,
          displayName: card?.name ?? (model ? modelName(model) : dossier.id),
          provider: model?.provider ?? 'Autre',
          harness: model?.harness ?? null,
          hasCard: card !== undefined,
        };
      })
      .sort((a, b) => {
        const pa = providerOrder.get(a.provider) ?? Number.MAX_SAFE_INTEGER;
        const pb = providerOrder.get(b.provider) ?? Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
        const ma = catalogOrder.get(a.dossier.id) ?? Number.MAX_SAFE_INTEGER;
        const mb = catalogOrder.get(b.dossier.id) ?? Number.MAX_SAFE_INTEGER;
        return ma !== mb ? ma - mb : a.displayName.localeCompare(b.displayName, 'fr');
      });
  }, [dossiers, providerOrder, catalogOrder]);

  const filteredDossiers = useMemo(() => {
    const q = selectorFilter.trim().toLowerCase();
    if (!q) return enrichedDossiers;
    return enrichedDossiers.filter(
      (item) =>
        item.displayName.toLowerCase().includes(q) ||
        item.dossier.id.toLowerCase().includes(q) ||
        item.provider.toLowerCase().includes(q),
    );
  }, [enrichedDossiers, selectorFilter]);

  const groupedAll = useMemo<ProviderGroup[]>(() => {
    const map = new Map<string, EnrichedDossier[]>();
    for (const item of enrichedDossiers) {
      const list = map.get(item.provider);
      if (list) list.push(item);
      else map.set(item.provider, [item]);
    }
    return [...map.entries()].map(([provider, items]) => ({ provider, items }));
  }, [enrichedDossiers]);

  const groupedVisible = useMemo<ProviderGroup[]>(() => {
    const map = new Map<string, EnrichedDossier[]>();
    for (const item of filteredDossiers) {
      const list = map.get(item.provider);
      if (list) list.push(item);
      else map.set(item.provider, [item]);
    }
    return [...map.entries()].map(([provider, items]) => ({ provider, items }));
  }, [filteredDossiers]);

  const activeItem = useMemo(() => {
    if (enrichedDossiers.length === 0) return null;
    return (
      enrichedDossiers.find((item) => item.dossier.id === selectedDossierId) ??
      enrichedDossiers[0]!
    );
  }, [enrichedDossiers, selectedDossierId]);

  const visibleIds = useMemo(
    () => filteredDossiers.map((item) => item.dossier.id),
    [filteredDossiers],
  );

  const documentedIdSet = useMemo(() => new Set(dossiers.map((d) => d.id)), [dossiers]);
  const undocumentedModels = useMemo(
    () => MODELS.filter((m) => !documentedIdSet.has(m.id)),
    [documentedIdSet],
  );

  const missingModel = missingDossierId ? getModelById(missingDossierId) : undefined;
  const missingHasCard = missingDossierId ? getCardMeta(missingDossierId) !== undefined : false;

  const showQuickFilter = enrichedDossiers.length > 6;
  const showMobileSelect = enrichedDossiers.length > 4;

  return (
    <div
      role="tabpanel"
      id={panelId}
      aria-labelledby={labelledById}
      className="space-y-5"
    >
      {missingDossierId && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-text"
        >
          <p className="min-w-0 [overflow-wrap:anywhere]">
            {missingModel ? (
              <>
                Aucun dossier de fond publié pour « {modelName(missingModel)} » pour le moment.
                {missingHasCard && (
                  <>
                    {' '}
                    <a
                      href={cardHref(missingModel.id)}
                      className="font-medium underline underline-offset-2 hover:text-ink"
                    >
                      Consulter sa fiche
                    </a>
                    .
                  </>
                )}
              </>
            ) : (
              `Aucun dossier « ${missingDossierId.slice(0, 80)} » dans l’Encyclopédie.`
            )}
          </p>
          <button
            type="button"
            onClick={onDismissMissingDossier}
            aria-label="Fermer le message"
            className="shrink-0 rounded p-0.5 hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {enrichedDossiers.length === 0 ? (
        <section className="rounded-xl border border-border bg-surface/60 px-5 py-8 text-center sm:px-8">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-active text-ink-muted">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-base font-semibold text-ink">
            Aucun dossier modèle publié pour le moment.
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-sm leading-relaxed text-ink-muted">
            Les recherches approfondies par modèle apparaîtront ici dès leur publication, avec le même
            lecteur que les rapports sources.
          </p>
        </section>
      ) : (
        <>
          {/* Sélecteur des dossiers modèles groupés par fournisseur */}
          <section
            aria-label="Sélection d’un dossier modèle"
            className="rounded-xl border border-border bg-surface/60 p-4"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Modèles documentés ({enrichedDossiers.length})
              </div>

              {showQuickFilter && (
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    id={filterInputId}
                    type="text"
                    aria-label="Filtrer les modèles documentés"
                    value={selectorFilter}
                    onChange={(e) => setSelectorFilter(e.target.value)}
                    placeholder="Filtrer modèle ou fournisseur..."
                    className="w-full rounded-lg border border-border bg-bg py-1.5 pl-8 pr-7 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action/60"
                  />
                  {selectorFilter && (
                    <button
                      type="button"
                      onClick={() => setSelectorFilter('')}
                      aria-label="Effacer le filtre des dossiers"
                      className="absolute right-2 top-2 text-ink-muted hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {showMobileSelect && activeItem && (
              <div className="mb-3 sm:hidden">
                <label htmlFor={quickSelectId} className="sr-only">
                  Choisir un dossier modèle
                </label>
                <select
                  id={quickSelectId}
                  value={activeItem.dossier.id}
                  onChange={(e) => onSelectDossier(e.target.value)}
                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
                >
                  {groupedAll.map((group) => (
                    <optgroup key={group.provider} label={group.provider}>
                      {group.items.map((item) => (
                        <option key={item.dossier.id} value={item.dossier.id}>
                          {item.displayName} — recherche {formatDate(item.dossier.researchedAt, 'short')}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}

            {groupedVisible.length === 0 ? (
              <p className="py-3 text-sm text-ink-muted">
                Aucun dossier documenté ne correspond à « {selectorFilter.trim()} ».
              </p>
            ) : (
              <div
                role="tablist"
                aria-label="Dossiers modèles publiés"
                className={`flex flex-wrap gap-x-5 gap-y-3.5 ${
                  showQuickFilter ? 'max-h-[42vh] overflow-y-auto pr-1 sm:max-h-none sm:overflow-visible sm:pr-0' : ''
                }`}
              >
                {groupedVisible.map((group) => (
                  <div key={group.provider} className="w-full space-y-1.5 sm:w-auto">
                    <div className="text-xs font-semibold text-ink-muted">
                      {group.provider}{' '}
                      <span className="font-normal tabular-nums">({group.items.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.items.map((item) => {
                        const selected = activeItem?.dossier.id === item.dossier.id;
                        const style = item.harness ? HARNESS_STYLES[item.harness] : null;
                        const chartCount = item.dossier.images.filter((img) => img.bytes >= 5000).length;
                        const activeVisibleId =
                          activeItem && visibleIds.includes(activeItem.dossier.id)
                            ? activeItem.dossier.id
                            : (visibleIds[0] ?? item.dossier.id);
                        return (
                          <button
                            key={item.dossier.id}
                            type="button"
                            role="tab"
                            id={dossierTabId(item.dossier.id)}
                            aria-selected={selected}
                            aria-controls={readerPanelId}
                            tabIndex={selected || (!activeItem && item.dossier.id === visibleIds[0]) ? 0 : -1}
                            onKeyDown={(e) =>
                              tabKeyDown(e, visibleIds, activeVisibleId, onSelectDossier, dossierTabId)
                            }
                            onClick={() => onSelectDossier(item.dossier.id)}
                            className={`w-full min-w-0 rounded-xl border px-3 py-2.5 text-left transition sm:w-80 ${
                              style
                                ? `${style.catalogCard} ${selected ? style.selectedCard : ''}`
                                : selected
                                  ? 'border-action/55 bg-action-surface/75 shadow-md'
                                  : 'border-border bg-surface hover:border-border-strong'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              {style && (
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`}
                                  aria-hidden="true"
                                />
                              )}
                              <span className="min-w-0 truncate text-sm font-semibold text-ink">
                                {item.displayName}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums text-ink-muted">
                              <span>Recherche : {formatDate(item.dossier.researchedAt, 'short')}</span>
                              <span aria-hidden="true">·</span>
                              <span>Sortie : {formatDate(item.dossier.releaseDate, 'short')}</span>
                            </div>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs tabular-nums text-ink-muted">
                              <span className="inline-flex items-center gap-1">
                                <FileText className="h-3 w-3" aria-hidden="true" />
                                {item.dossier.wordCount.toLocaleString('fr-FR')} mots
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{item.dossier.tableCount} tableaux</span>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-ink-secondary">
                                <ImageIcon className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                                {chartCount} graph.
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {activeItem && (
            <ModelDossierReader
              key={`${activeItem.dossier.id}:${retryCount}`}
              dossier={activeItem.dossier}
              displayName={activeItem.displayName}
              hasCard={activeItem.hasCard}
              loadMarkdown={loadMarkdownProp}
              initialMarkdown={initialDossierMarkdownById?.[activeItem.dossier.id]}
              panelId={readerPanelId}
              labelledById={dossierTabId(activeItem.dossier.id)}
              onRetry={() => setRetryCount((c) => c + 1)}
            />
          )}
        </>
      )}

      {/* Modèles pas encore documentés : mention compacte et repliée */}
      {undocumentedModels.length > 0 && (
        <details className="group rounded-xl border border-border-subtle bg-surface/40 px-4 py-3 text-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[13px] font-medium text-ink-muted hover:text-ink">
            <span>
              Modèles sans dossier pour le moment ({undocumentedModels.length})
            </span>
            <ChevronDown
              className="h-4 w-4 shrink-0 text-ink-muted transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <ul className="mt-3 flex flex-wrap gap-1.5 border-t border-border-subtle pt-3">
            {undocumentedModels.map((model) => {
              const style = HARNESS_STYLES[model.harness];
              const hasCard = getCardMeta(model.id) !== undefined;
              const label = modelName(model);
              return (
                <li key={model.id}>
                  {hasCard ? (
                    <a
                      href={cardHref(model.id)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs text-ink-secondary transition hover:border-border-strong hover:text-ink"
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
                      {label}
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border-subtle bg-bg px-2.5 py-0.5 text-xs text-ink-muted">
                      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
                      {label}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}
