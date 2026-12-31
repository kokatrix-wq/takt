import { getCardMeta } from './data/cards';
import { getModelById, governanceData } from './data/ssot';
import {
  CHANGELOG_PAGE, CONFIGURATOR, NOTATION_PAGE, ORCHESTRATORS_PAGE, PITFALLS_PAGE, type View,
} from './navigation';

/** Même texte que le `<title>` d'index.html. */
export const DEFAULT_TITLE = 'Takt — Quelle IA pour quelle tâche ? Des notes, avec leurs raisons';

const PAGE_TITLES: Readonly<Record<string, string>> = {
  [CONFIGURATOR]: 'Configurateur .md : les guides de vos agents IA — Takt',
  [ORCHESTRATORS_PAGE]: 'Orchestrateurs d’agents IA comparés — Takt',
  [PITFALLS_PAGE]: 'Registre des pièges des modèles et des outils — Takt',
  [NOTATION_PAGE]: 'Comment Takt note les modèles — Takt',
  [CHANGELOG_PAGE]: 'Nouveautés du catalogue — Takt',
};

/** Titre de l'onglet du navigateur et de la page produite au build. Id inconnu : titre du site. */
export function viewTitle({ cardId, dossierId, reportId, href }: View): string {
  if (cardId) {
    const card = getCardMeta(cardId);
    return card ? `${card.name} : notes, prix et bugs connus — Takt` : DEFAULT_TITLE;
  }
  if (dossierId) {
    const name = getCardMeta(dossierId)?.name ?? getModelById(dossierId)?.id;
    return name ? `${name} : dossier de fond — Takt` : DEFAULT_TITLE;
  }
  if (reportId) {
    const report = governanceData.reportMeta.find((r) => r.id === reportId);
    return report ? `${report.shortTitle} — Takt` : DEFAULT_TITLE;
  }
  return PAGE_TITLES[href] ?? DEFAULT_TITLE;
}
