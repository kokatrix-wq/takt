import type { ModelCard } from '../types/model-card.schema';
import type { ModelSpec } from '../types/schema';
import type { ModelScoreDetails } from '../types/score-detail';
import catalogMeta from './catalog-meta.json';
import { MODELS } from './ssot';

/** Résumé d'une fiche, présent au démarrage. La fiche complète (environ 40 Ko) passe par `loadCard`. */
export interface CardMeta {
  id: string;
  name: string;
  status: ModelCard['status'];
  enrichment: ModelCard['enrichment'];
  lastVerifiedAt: string | null;
  /** Date de la recherche dédiée (dossier de fond) ; `null` : notes sans revue croisée, « En observation ». */
  reviewedAt: string | null;
  /** Raison du maintien en observation malgré un dossier de fond. */
  observation?: string;
  openBugs: number;
  /** Prix API standard (USD par million de tokens) ; `null` si absent. */
  apiInputPerM: number | null;
  apiOutputPerM: number | null;
  /** Vitesse de sortie en tokens/s ; `null` si absente. */
  speedTokPerSec: number | null;
}

export const CATALOG_COUNTS = catalogMeta.counts;
/** Date de la fiche vérifiée le plus récemment. */
export const CATALOG_UPDATED_AT = catalogMeta.updatedAt;

const META_BY_ID = new Map((catalogMeta.cards as CardMeta[]).map((c) => [c.id, c]));

/** `undefined` : aucune fiche (modèle pas encore documenté ou id inconnu). */
export function getCardMeta(id: string): CardMeta | undefined {
  return META_BY_ID.get(id);
}

/** Modèles qui ont une fiche : la liste principale grandit avec `data/models/`, sans limite de nombre. */
export const DOCUMENTED_MODELS: readonly ModelSpec[] = MODELS.filter((m) => META_BY_ID.has(m.id));
/** Modèles sans fiche, listés à part. */
export const BACKLOG_MODELS: readonly ModelSpec[] = MODELS.filter((m) => !META_BY_ID.has(m.id));

// Sans `eager` : Vite crée un fichier par fiche, téléchargé seulement à l'appel de sa fonction.
const LOADERS = new Map(
  Object.entries(import.meta.glob<ModelCard>('../../data/models/**/*.json', { import: 'default' })).map(
    ([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -'.json'.length), load],
  ),
);

const cache = new Map<string, Promise<ModelCard>>();

/** Charge une fiche complète, une seule fois par session. Un échec n'est pas mémorisé. */
export function loadCard(id: string): Promise<ModelCard> {
  const cached = cache.get(id);
  if (cached) return cached;
  const load = LOADERS.get(id);
  if (!load) return Promise.reject(new Error(`Fiche introuvable : ${id}`));
  const pending = load();
  cache.set(id, pending);
  pending.catch(() => cache.delete(id));
  return pending;
}

const DETAIL_LOADERS = new Map(
  Object.entries(import.meta.glob<ModelScoreDetails>('./notation-details/*.json', { import: 'default' })).map(
    ([path, load]) => [path.slice(path.lastIndexOf('/') + 1, -'.json'.length), load],
  ),
);

/** Chargeur mis en cache par id ; un échec est retiré du cache pour permettre une nouvelle tentative. */
export function createDetailLoader(loaders: ReadonlyMap<string, () => Promise<ModelScoreDetails>>) {
  const map = new Map<string, Promise<ModelScoreDetails | null>>();
  return (id: string): Promise<ModelScoreDetails | null> => {
    const cached = map.get(id);
    if (cached) return cached;
    const load = loaders.get(id);
    if (!load) return Promise.resolve(null);
    const pending = load();
    map.set(id, pending);
    pending.catch(() => map.delete(id));
    return pending;
  };
}

/** Charge le détail de calcul des notes d'une fiche, à la demande. `null` si absent de `mesures.json`. */
export const loadScoreDetails = createDetailLoader(DETAIL_LOADERS);
