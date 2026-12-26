import { useEffect, useId, useMemo, useState } from 'react';
import { BookOpen, ChevronDown, ExternalLink, X } from 'lucide-react';
import { cardHref } from '../cardLink';
import { getCardMeta } from '../data/cards';
import {
  loadModelDossierMarkdown,
  type ModelDossierMeta,
} from '../data/modelReportsLoader';
import { MODELS, getModelById } from '../data/ssot';
import { formatDate } from './catalog/format';
import { modelName } from './catalog/ModelBadges';
import { HARNESS_STYLES } from './harnessStyles';
import { ReportReader } from './ReportReader';

interface ModelDossierReaderProps {
  dossier: ModelDossierMeta;
  displayName: string;
  hasCard: boolean;
  loadMarkdown: (id: string) => Promise<string>;
  initialMarkdown?: string;
  restoreScroll?: boolean;
  onRetry: () => void;
}

/** Charge le Markdown d'un dossier à la demande et le passe au lecteur commun `ReportReader`. */
function ModelDossierReader({
  dossier,
  displayName,
  hasCard,
  loadMarkdown,
  initialMarkdown,
  restoreScroll,
  onRetry,
}: ModelDossierReaderProps) {
  const uid = useId();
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
    <>
      <h3 className="sr-only" id={uid}>{displayName}</h3>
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
        panelId={uid + '-reader'}
        labelledById={uid}
        {...{ restoreScroll }}
      />
    </>
  );
}

export interface ModelDossiersSectionProps {
  dossiers: readonly ModelDossierMeta[];
  selectedDossierId: string | null;
  onDismissMissingDossier?: () => void;
  loadDossierMarkdown?: (id: string) => Promise<string>;
  initialDossierMarkdownById?: Readonly<Record<string, string>>;
  restoreScroll?: boolean;
}

export function ModelDossiersSection({
  dossiers,
  selectedDossierId,
  onDismissMissingDossier,
  loadDossierMarkdown: loadMarkdownProp = loadModelDossierMarkdown,
  initialDossierMarkdownById,
  restoreScroll,
}: ModelDossiersSectionProps) {
  const [retryCount, setRetryCount] = useState(0);

  const active = selectedDossierId ? dossiers.find((d) => d.id === selectedDossierId) : dossiers[0];
  const missingDossierId = active?.id === selectedDossierId ? null : selectedDossierId;
  const model = active && getModelById(active.id);
  const card = active && getCardMeta(active.id);
  const documentedIdSet = useMemo(() => new Set(dossiers.map((d) => d.id)), [dossiers]);
  const undocumentedModels = useMemo(
    () => MODELS.filter((m) => !documentedIdSet.has(m.id)),
    [documentedIdSet],
  );

  const missingModel = missingDossierId ? getModelById(missingDossierId) : undefined;
  const missingHasCard = missingDossierId ? getCardMeta(missingDossierId) !== undefined : false;

  return (
    <div className="space-y-5">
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
              `Aucun dossier « ${missingDossierId.slice(0, 80)} » dans le Répertoire.`
            )}
          </p>
          <button
            type="button"
            onClick={onDismissMissingDossier}
            aria-label="Fermer le message"
            className="grid size-10 shrink-0 place-items-center rounded hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {!dossiers.length ? (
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
        active && <ModelDossierReader
          key={`${active.id}:${retryCount}`}
          dossier={active}
          displayName={card?.name ?? (model ? modelName(model) : active.id)}
          hasCard={!!card}
          loadMarkdown={loadMarkdownProp}
          initialMarkdown={initialDossierMarkdownById?.[active.id]}
          restoreScroll={restoreScroll}
          onRetry={() => setRetryCount((c) => c + 1)}
        />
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
