import { governanceData } from './ssot';

// Compte les fichiers sans les charger : ni le manifeste ni le texte des dossiers au démarrage.
const MODEL_DOSSIER_COUNT = Object.keys(
  import.meta.glob('./model-reports/*.md', { query: '?raw', import: 'default' }),
).length;

/** Total des dossiers de fond : rapports sources + dossiers par modèle. */
export const DOSSIER_COUNT = governanceData.reportMeta.length + MODEL_DOSSIER_COUNT;
