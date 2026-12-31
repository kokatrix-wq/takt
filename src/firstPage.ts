import { lazy, type ComponentType } from 'react';
import { loadCardPageData, type LoadedCard } from './components/card/ModelCardPage';
import type { View } from './navigation';

const importOrchestrators = () => import('./components/OrchestratorsTab');
const importChangelog = () => import('./components/ChangelogTab');
// Les rapports Deep Research (plusieurs centaines de Ko) ne sont téléchargés qu'à l'ouverture des dossiers.
const importKnowledge = () => import('./components/KnowledgeBaseTab');
type KnowledgeProps = import('./components/KnowledgeBaseTab').KnowledgeBaseTabProps;

/** Vues téléchargées à la demande ; `loadFirstPage` remplace celle de la page ouverte par le composant lui-même. */
export const views = {
  OrchestratorsTab: lazy(() => importOrchestrators().then((m) => ({ default: m.OrchestratorsTab }))) as ComponentType,
  ChangelogTab: lazy(() => importChangelog().then((m) => ({ default: m.ChangelogTab }))) as ComponentType,
  KnowledgeBaseTab: lazy(() => importKnowledge().then((m) => ({ default: m.KnowledgeBaseTab }))) as ComponentType<KnowledgeProps>,
};

/** Textes de la page ouverte, disponibles dès le premier rendu. */
export const firstTexts = { dossiers: {} as Record<string, string>, cards: {} as Record<string, LoadedCard> };

/**
 * Télécharge ce que la page ouverte affiche, avant que React ne remplace son HTML : sinon « Chargement… » efface
 * le texte déjà lisible. `null` si rien n'est à attendre. Un échec n'est pas signalé ici : la vue refait l'essai
 * et montre son message d'erreur. À n'appeler qu'avant le premier rendu, car `views` change.
 */
export function loadFirstPage({ initialSection, cardId, dossierId }: View): Promise<unknown> | null {
  if (cardId) return Promise.allSettled([loadCardPageData(cardId).then((card) => { firstTexts.cards[cardId] = card; })]);
  switch (initialSection) {
    case 'models': return null;
    case 'orchestrators': return Promise.allSettled([importOrchestrators().then((m) => { views.OrchestratorsTab = m.OrchestratorsTab; })]);
    case 'changelog': return Promise.allSettled([importChangelog().then((m) => { views.ChangelogTab = m.ChangelogTab; })]);
    case 'reports': return Promise.allSettled([
      importKnowledge().then((m) => { views.KnowledgeBaseTab = m.KnowledgeBaseTab; }),
      dossierId && import('./data/modelReportsLoader')
        .then((m) => m.loadModelDossierMarkdown(dossierId))
        .then((markdown) => { firstTexts.dossiers[dossierId] = markdown; }),
    ]);
  }
}
