import { Suspense, lazy, useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { loadCard, type CardMeta } from '../../data/cards';
import { getModelById } from '../../data/ssot';
import type { ModelCard } from '../../types/model-card.schema';
import type { HarnessId } from '../../types/schema';
import { ChunkErrorBoundary } from '../ChunkErrorBoundary';
import { ConfigToggle, OpenBugsBadge, StatusBadge, VerifiedBadge, cardTriggerId } from '../catalog/ModelBadges';
import { useModalDialog } from '../useModalDialog';

const importBody = () => import('./ModelCardBody');
const ModelCardBody = lazy(() => importBody().then((m) => ({ default: m.ModelCardBody })));

interface ModelCardDialogProps {
  meta: CardMeta;
  enabled: boolean;
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
  onClose: () => void;
}

/** Panneau de la fiche détaillée. Le contenu (JSON et mise en page) est téléchargé à l'ouverture. */
export function ModelCardDialog({ meta, enabled, onToggleModelInConfig, onClose }: ModelCardDialogProps) {
  const [card, setCard] = useState<ModelCard | null>(null);
  const [failed, setFailed] = useState(false);
  const titleId = useId();
  const model = getModelById(meta.id);
  const dialogRef = useModalDialog(onClose, {
    // Lien direct : aucun élément déclencheur, le focus va au nom du modèle dans la liste.
    fallbackFocus: () =>
      document.getElementById(cardTriggerId(meta.id)) ??
      document.querySelector<HTMLElement>('header [role="tab"][aria-selected="true"]'),
  });

  useEffect(() => {
    let active = true;
    // Un échec du module est signalé par ChunkErrorBoundary, qui le rend à l'affichage.
    importBody().catch(() => undefined);
    loadCard(meta.id).then(
      (loaded) => active && setCard(loaded),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [meta.id]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${meta.name} — Encyclopédie Takt`;
    return () => {
      document.title = previous;
    };
  }, [meta.name]);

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

  const dialog = (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-xs" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-5xl flex-col border-l border-border bg-bg shadow-2xl shadow-black/80"
      >
        <header className="shrink-0 border-b border-border bg-surface px-4 py-3 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={titleId} className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                {meta.name}
              </h2>
              <p className="font-mono text-xs text-ink-muted [overflow-wrap:anywhere]">
                {meta.id}
                {model && ` · ${model.provider}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {model && <ConfigToggle model={model} enabled={enabled} onToggle={onToggleModelInConfig} />}
              <button
                type="button"
                data-autofocus=""
                onClick={onClose}
                aria-label="Fermer la fiche"
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-border bg-surface-active text-ink-secondary transition hover:border-border-strong hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <StatusBadge status={meta.status} />
            <VerifiedBadge date={meta.lastVerifiedAt} />
            <OpenBugsBadge count={meta.openBugs} />
          </div>
        </header>
        {failed ? (
          <div role="alert" className="m-4 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger-text">
            <p className="font-semibold">{failure.title}</p>
            <p className="mt-1 text-[13px]">{failure.advice}</p>
          </div>
        ) : card ? (
          <ChunkErrorBoundary {...failure} wrapperClassName="p-4">
            <Suspense fallback={<div className="px-4 sm:px-6">{loading}</div>}>
              <ModelCardBody card={card} />
            </Suspense>
          </ChunkErrorBoundary>
        ) : (
          <div className="px-4 sm:px-6">{loading}</div>
        )}
      </div>
    </div>
  );
  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body);
}
