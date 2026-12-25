import { GitCompareArrows, X } from 'lucide-react';
import type { ModelSpec } from '../../types/schema';
import { modelName } from './ModelBadges';
import { MAX_COMPARE } from './roles';

interface CompareDockProps {
  models: ModelSpec[];
  onRemove: (modelId: string) => void;
  onClear: () => void;
  onOpen: () => void;
}

/** Barre flottante des modèles choisis pour le comparateur. */
export function CompareDock({ models, onRemove, onClear, onOpen }: CompareDockProps) {
  const ready = models.length >= 2;
  return (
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
            Duel ({models.length}/{MAX_COMPARE})
          </span>
          {models.map((m) => (
            <span
              key={m.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-active px-2.5 py-1 text-[13px] text-ink"
            >
              {modelName(m)}
              <button
                type="button"
                onClick={() => onRemove(m.id)}
                className="rounded-full p-0.5 text-ink-muted hover:bg-white/10 hover:text-ink"
                aria-label={`Retirer ${modelName(m)} de la comparaison`}
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg border border-border bg-surface-active px-2.5 py-1.5 text-sm text-ink-muted transition hover:text-ink"
          >
            Vider
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={onOpen}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
              ready
                ? 'bg-action text-action-ink hover:bg-action-hover'
                : 'cursor-not-allowed border border-border-subtle bg-white/5 text-ink-muted'
            }`}
          >
            <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
            {ready ? `Comparer côte à côte (${models.length})` : 'Choisissez encore 1 modèle'}
          </button>
        </div>
      </div>
    </div>
  );
}
