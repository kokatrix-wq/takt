import { Suspense, lazy, useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { getCardMeta } from '../data/cards';
import { getModelById } from '../data/ssot';
import { NOTATION_PAGE, PITFALLS_PAGE } from '../navigation';
import type { HarnessId } from '../types/schema';
import { ModelCardPage } from './card/ModelCardPage';
import { cardTriggerId } from './catalog/ModelBadges';
import { ChunkErrorBoundary } from './ChunkErrorBoundary';
import { ModelsCatalogTab } from './ModelsCatalogTab';

const OrchestratorsTab = lazy(() =>
  import('./OrchestratorsTab').then((m) => ({ default: m.OrchestratorsTab })),
);
const ChangelogTab = lazy(() =>
  import('./ChangelogTab').then((m) => ({ default: m.ChangelogTab })),
);
// Les rapports Deep Research (plusieurs centaines de Ko) ne sont téléchargés qu'à l'ouverture des dossiers.
const KnowledgeBaseTab = lazy(() =>
  import('./KnowledgeBaseTab').then((m) => ({ default: m.KnowledgeBaseTab })),
);

export const ENCYCLOPEDIA_SECTIONS = ['models', 'orchestrators', 'changelog', 'reports'] as const;
export type EncyclopediaSection = (typeof ENCYCLOPEDIA_SECTIONS)[number];

interface EncyclopediaTabProps {
  section: EncyclopediaSection;
  href: string;
  reportId: string | null;
  restoreScroll: boolean;
  /** Id demandé par `/modeles/<id>` ; peut ne correspondre à aucune fiche. */
  cardId: string | null;
  onCloseCard: () => void;
  /** Id demandé par `/dossiers/<id>` ; peut ne correspondre à aucun dossier publié. */
  dossierId: string | null;
  onClearDossierHash: () => void;
  enabledModelIds: string[];
  activePresetLabel?: string | null;
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
}

export function EncyclopediaTab({
  section,
  href,
  reportId,
  restoreScroll,
  cardId,
  onCloseCard,
  dossierId,
  onClearDossierHash,
  enabledModelIds,
  activePresetLabel = null,
  onToggleModelInConfig,
}: EncyclopediaTabProps) {
  const card = cardId === null ? undefined : getCardMeta(cardId);

  // Conserver le premier modèle, même après plusieurs passages au modèle suivant.
  const origin = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (card) {
      origin.current ??= card.id;
      return;
    }
    if (origin.current && section === 'models') {
      document.getElementById(cardTriggerId(origin.current))?.focus({ preventScroll: true });
    }
    origin.current = null;
  }, [card, section]);

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6">
      <h2 className="sr-only">Répertoire</h2>

      {cardId !== null && !card && (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-text"
        >
          <p className="min-w-0 [overflow-wrap:anywhere]">
            {getModelById(cardId)
              ? `« ${cardId} » est hors Top 20 : il n’a pas de fiche détaillée. Ses données sont en bas de cette page.`
              : `Aucune fiche « ${cardId.slice(0, 80)} » dans le Répertoire. Voici la liste complète.`}
          </p>
          <button
            type="button"
            onClick={onCloseCard}
            aria-label="Fermer le message"
            className="shrink-0 rounded p-0.5 hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <div hidden={!!card}>
        {section === 'models' ? (
          <ModelsCatalogTab
            enabledModelIds={enabledModelIds}
            activePresetLabel={activePresetLabel}
            onToggleModelInConfig={onToggleModelInConfig}
            cardOpen={card !== undefined}
          />
        ) : (
          <ChunkErrorBoundary
            resetKey={section}
            title="Cette section n’a pas pu être chargée."
            advice="Connexion perdue ou nouvelle version de Takt en ligne. Votre configuration est intacte : revenez au Configurateur, exportez-la en .json si besoin, puis rechargez la page."
          >
            <Suspense
              fallback={
                <p role="status" className="flex items-center gap-2 py-10 text-sm text-ink-muted">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-border-strong border-t-ink" />
                  Chargement…
                </p>
              }
            >
              {section === 'orchestrators' ? (
                <OrchestratorsTab />
              ) : section === 'changelog' ? (
                <ChangelogTab />
              ) : (
                <KnowledgeBaseTab
                  key={href}
                  restoreScroll={restoreScroll}
                  reportId={reportId}
                  initialSubView={href === PITFALLS_PAGE ? 'pitfalls' : href === NOTATION_PAGE ? 'notation' : 'reports'}
                  initialDossierId={dossierId}
                  onClearDossierHash={onClearDossierHash}
                />
              )}
            </Suspense>
          </ChunkErrorBoundary>
        )}
      </div>

      {card && (
        <ModelCardPage
          key={card.id}
          meta={card}
          enabled={enabledModelIds.includes(card.id)}
          onToggleModelInConfig={onToggleModelInConfig}
          onClose={onCloseCard}
        />
      )}
    </div>
  );
}
