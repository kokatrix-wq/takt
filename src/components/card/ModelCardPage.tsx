import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import { cardHref } from '../../cardLink';
import { DOCUMENTED_MODELS, loadCard, loadScoreDetails, type CardMeta } from '../../data/cards';
import { getModelById } from '../../data/ssot';
import type { ModelCard } from '../../types/model-card.schema';
import type { HarnessId } from '../../types/schema';
import type { ModelScoreDetails } from '../../types/score-detail';
import { ChunkErrorBoundary } from '../ChunkErrorBoundary';
import { ConfigToggle, modelName, OpenBugsBadge, StatusBadge, VerifiedBadge } from '../catalog/ModelBadges';

export interface LoadedCard {
  card: ModelCard;
  scoreDetails: ModelScoreDetails | null;
  body: typeof import('./ModelCardBody');
}

/** Charge la fiche, son corps et son détail ; un échec du seul détail renvoie `null` sans bloquer la fiche. */
export function loadCardPageData(
  id: string,
  { readCard = loadCard, readDetails = loadScoreDetails, readBody = () => import('./ModelCardBody') } = {},
): Promise<LoadedCard> {
  return Promise.all([readCard(id), readDetails(id).catch(() => null), readBody()]).then(
    ([card, scoreDetails, body]) => ({ card, scoreDetails, body }),
  );
}

interface ModelCardPageProps {
  meta: CardMeta;
  /** Contenu déjà téléchargé, affiché dès le premier rendu. */
  initial?: LoadedCard;
  enabled: boolean;
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
  onClose: () => void;
}

/** Fiche détaillée dans le flux du Répertoire. Le contenu (JSON et mise en page) est téléchargé à l'ouverture. */
export function ModelCardPage({ meta, initial, enabled, onToggleModelInConfig, onClose }: ModelCardPageProps) {
  const [loaded, setLoaded] = useState<LoadedCard | null>(initial ?? null);
  const [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const model = getModelById(meta.id);
  const index = DOCUMENTED_MODELS.findIndex((m) => m.id === meta.id);
  const previous = DOCUMENTED_MODELS[index - 1];
  const next = DOCUMENTED_MODELS[index + 1];

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [meta.id]);

  useEffect(() => {
    if (initial) return;
    let active = true;
    loadCardPageData(meta.id).then(
      (data) => active && setLoaded(data),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [initial, meta.id]);

  const loading = (
    <p role="status" className="flex items-center gap-2 py-10 text-sm text-ink-muted">
      <span className="h-3 w-3 animate-spin rounded-full border-2 border-border-strong border-t-ink" />
      Chargement de la fiche…
    </p>
  );
  const failure = {
    title: 'La fiche n’a pas pu être chargée.',
    advice:
      'Connexion perdue ou nouvelle version de Takt en ligne. Votre configuration est intacte : exportez-la si besoin, puis rechargez la page.',
  };

  const step =
    'inline-flex size-10 items-center justify-center rounded-lg border border-border bg-surface text-ink-secondary hover:border-action hover:text-ink';
  return (
    <article aria-labelledby="card-heading" className="min-w-0 [overflow-wrap:anywhere]">
      <header className="mb-3 grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 lg:grid-cols-[auto_1fr_auto]">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-10 items-center gap-1.5 justify-self-start rounded text-sm font-medium text-action-text hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" /> Modèles
        </button>
        <nav
          aria-label="Parcourir les modèles"
          className="flex items-center gap-2 lg:col-start-3 lg:row-start-1"
        >
          {previous && (
            <a
              href={cardHref(previous.id)}
              aria-label={`Modèle précédent : ${modelName(previous)}`}
              title={modelName(previous)}
              className={step}
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </a>
          )}
          <span className="text-xs tabular-nums text-ink-muted">
            {index + 1} / {DOCUMENTED_MODELS.length}
          </span>
          {next && (
            <a
              href={cardHref(next.id)}
              aria-label={`Modèle suivant : ${modelName(next)}`}
              title={modelName(next)}
              className={step}
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </a>
          )}
        </nav>
        <div className="col-span-2 flex flex-wrap items-baseline gap-x-3 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:border-l lg:border-border lg:pl-4">
          <h2
            ref={heading}
            id="card-heading"
            tabIndex={-1}
            className="text-2xl font-semibold tracking-tight text-ink"
          >
            {meta.name}
          </h2>
          <p className="text-sm text-ink-muted">
            {model?.provider} · <span className="font-mono text-xs">{meta.id}</span>
          </p>
        </div>
        <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge meta={meta} />
            <VerifiedBadge date={meta.lastVerifiedAt} />
            <OpenBugsBadge count={meta.openBugs} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {loaded && <loaded.body.DossierLink id={meta.id} />}
            {model && (
              <ConfigToggle
                className="min-h-10"
                model={model}
                enabled={enabled}
                onToggle={onToggleModelInConfig}
              />
            )}
          </div>
        </div>
      </header>
      {failed ? (
        <div
          role="alert"
          className="m-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger-text"
        >
          <p className="font-semibold">{failure.title}</p>
          <p className="mt-1 text-[13px]">{failure.advice}</p>
        </div>
      ) : loaded ? (
        <ChunkErrorBoundary {...failure} wrapperClassName="p-4">
          <loaded.body.ModelCardBody card={loaded.card} scoreDetails={loaded.scoreDetails} />
        </ChunkErrorBoundary>
      ) : (
        <div className="px-4 sm:px-6">{loading}</div>
      )}
    </article>
  );
}
