import { Suspense, lazy, useLayoutEffect, useRef } from 'react';
import { BookMarked, Cpu, Layers, X, type LucideIcon } from 'lucide-react';
import { CATALOG_COUNTS, CATALOG_UPDATED_AT, getCardMeta } from '../data/cards';
import { DOSSIER_COUNT } from '../data/dossierCount';
import { ORCHESTRATORS, getModelById, governanceData, orchestratorsData } from '../data/ssot';
import type { HarnessId } from '../types/schema';
import { ModelCardPage } from './card/ModelCardPage';
import { cardTriggerId } from './catalog/ModelBadges';
import { formatDate } from './catalog/format';
import { ChunkErrorBoundary } from './ChunkErrorBoundary';
import { ModelsCatalogTab } from './ModelsCatalogTab';
import { tabKeyDown } from './tabKeyDown';

const OrchestratorsTab = lazy(() =>
  import('./OrchestratorsTab').then((m) => ({ default: m.OrchestratorsTab })),
);
// Les rapports Deep Research (plusieurs centaines de Ko) ne sont téléchargés qu'à l'ouverture des dossiers.
const KnowledgeBaseTab = lazy(() =>
  import('./KnowledgeBaseTab').then((m) => ({ default: m.KnowledgeBaseTab })),
);

export const ENCYCLOPEDIA_SECTIONS = ['models', 'orchestrators', 'reports'] as const;
export type EncyclopediaSection = (typeof ENCYCLOPEDIA_SECTIONS)[number];

/** `detail` complète le libellé ; il est masqué sous `md` pour garder les sous-onglets sur une ligne. */
const SECTION_META: Record<
  EncyclopediaSection,
  { label: string; detail: string; icon: LucideIcon; updatedAt: string }
> = {
  models: {
    label: 'Modèles',
    detail: `(${CATALOG_COUNTS.cards})`,
    icon: Cpu,
    updatedAt: CATALOG_UPDATED_AT,
  },
  orchestrators: {
    label: 'Orchestrateurs',
    detail: `A2A (${ORCHESTRATORS.length})`,
    icon: Layers,
    updatedAt: orchestratorsData.updatedAt,
  },
  reports: {
    label: 'Dossiers',
    detail: `de fond (${DOSSIER_COUNT})`,
    icon: BookMarked,
    updatedAt: governanceData.updatedAt,
  },
};

const sectionTabId = (id: EncyclopediaSection) => `encyclopedia-tab-${id}`;
const sectionPanelId = (id: EncyclopediaSection) => `encyclopedia-panel-${id}`;

interface EncyclopediaTabProps {
  section: EncyclopediaSection;
  onSectionChange: (section: EncyclopediaSection) => void;
  /** Id demandé par `#fiche=<id>` ; peut ne correspondre à aucune fiche. */
  cardId: string | null;
  onCloseCard: () => void;
  /** Id demandé par `#dossier=<id>` ; peut ne correspondre à aucun dossier publié. */
  dossierId: string | null;
  onClearDossierHash: () => void;
  enabledModelIds: string[];
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
}

export function EncyclopediaTab({
  section,
  onSectionChange,
  cardId,
  onCloseCard,
  dossierId,
  onClearDossierHash,
  enabledModelIds,
  onToggleModelInConfig,
}: EncyclopediaTabProps) {
  const card = cardId === null ? undefined : getCardMeta(cardId);

  // Conserver le premier modèle, même après plusieurs passages au modèle suivant.
  const origin = useRef<string | null>(null);
  const position = useRef(0);
  useLayoutEffect(() => {
    if (card) {
      origin.current ??= card.id;
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    if (origin.current && section === 'models') {
      document.getElementById(cardTriggerId(origin.current))?.focus({ preventScroll: true });
      window.scrollTo({ top: position.current, behavior: 'instant' });
    }
    origin.current = null;
    const save = () => { position.current = window.scrollY; };
    window.addEventListener('scroll', save);
    return () => window.removeEventListener('scroll', save);
  }, [card, section]);

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Répertoire</h2>
        <p className="text-[13px] text-ink-muted">Données du {formatDate(SECTION_META[section].updatedAt)}</p>
      </div>

      <div
        role="tablist"
        aria-label="Sections du Répertoire"
        onKeyDown={(e) => tabKeyDown(e, ENCYCLOPEDIA_SECTIONS, section, onSectionChange, sectionTabId)}
        className="mb-5 flex flex-wrap gap-x-1 border-b border-border"
      >
        {ENCYCLOPEDIA_SECTIONS.map((id) => {
          const { label, detail, icon: Icon } = SECTION_META[id];
          const selected = id === section;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              id={sectionTabId(id)}
              aria-selected={selected}
              aria-controls={selected ? sectionPanelId(id) : undefined}
              tabIndex={selected ? 0 : -1}
              onClick={() => onSectionChange(id)}
              className={`-mb-px inline-flex min-h-10 items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition ${
                selected ? 'border-action text-ink' : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0 max-md:hidden" aria-hidden="true" />
              <span>
                {label}
                <span className="max-md:hidden"> {detail}</span>
              </span>
            </button>
          );
        })}
      </div>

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

      <div hidden={!!card} role="tabpanel" id={sectionPanelId(section)} aria-labelledby={sectionTabId(section)}>
        {section === 'models' ? (
          <ModelsCatalogTab
            enabledModelIds={enabledModelIds}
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
              ) : (
                <KnowledgeBaseTab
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
