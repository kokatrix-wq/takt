import { getCardMeta } from '../../data/cards';
import { rankModelsForRole } from '../../engine/ranking';
import type { EffortLevel, HarnessId, ModelSpec, RoleId } from '../../types/schema';
import { HARNESS_META, type CapabilityKey } from './roles';

export type SortKey = 'default' | 'reliableContext' | RoleId;
export type SortDir = 'desc' | 'asc';
export type CardStatus = NonNullable<ModelSpec['cardStatus']>;

export interface CatalogFilters {
  search: string;
  provider: string | 'all';
  /** Harnais natif ou compatible. */
  harness: HarnessId | 'all';
  /** Note d'au moins 4 dans ce rôle. */
  role: RoleId | 'all';
  status: CardStatus | 'all';
  minContextK: number | null;
  openBugs: 'all' | 'with' | 'without';
  effort: EffortLevel | 'all';
  capabilities: CapabilityKey[];
}

export const NO_FILTERS: CatalogFilters = {
  search: '',
  provider: 'all',
  harness: 'all',
  role: 'all',
  status: 'all',
  minContextK: null,
  openBugs: 'all',
  effort: 'all',
  capabilities: [],
};

/** Filtres actifs hors recherche : ceux que le panneau replié cache sur mobile. */
export function countPanelFilters(filters: CatalogFilters): number {
  const active = (Object.keys(NO_FILTERS) as (keyof CatalogFilters)[]).filter(
    (key) => key !== 'search' && key !== 'capabilities' && filters[key] !== NO_FILTERS[key],
  );
  return active.length + filters.capabilities.length;
}

export interface FilterResult {
  matches: ModelSpec[];
  /**
   * Modèles retenus par tous les autres filtres, mais sans seuil fiable publié : on ne sait pas s'ils
   * atteignent le minimum demandé. Toujours vide quand aucun minimum n'est demandé.
   */
  undocumentedContext: ModelSpec[];
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const searchIndex = new WeakMap<ModelSpec, string>();

function searchText(model: ModelSpec): string {
  let text = searchIndex.get(model);
  if (text === undefined) {
    text = normalize(
      [
        model.id,
        getCardMeta(model.id)?.name ?? '',
        model.provider,
        ...model.compatibleHarnesses.flatMap((h) => [h, HARNESS_META.get(h)?.name ?? '']),
        ...model.aliases,
        model.rationale,
        model.compactLimit,
        ...model.pitfalls.map((p) => p.summary),
        ...(model.harnessBugs ?? []).flatMap((b) => [b.ref, b.symptom]),
      ].join('\n'),
    );
    searchIndex.set(model, text);
  }
  return text;
}

export function filterModels(models: readonly ModelSpec[], filters: CatalogFilters): FilterResult {
  const words = normalize(filters.search).split(/\s+/).filter(Boolean);
  const result: FilterResult = { matches: [], undocumentedContext: [] };
  for (const m of models) {
    if (filters.provider !== 'all' && m.provider !== filters.provider) continue;
    if (filters.harness !== 'all' && !m.compatibleHarnesses.includes(filters.harness)) continue;
    if (filters.role !== 'all' && m.scores[filters.role] < 4) continue;
    if (filters.status !== 'all' && m.cardStatus !== filters.status) continue;
    if (filters.effort !== 'all' && !m.supportedEfforts.includes(filters.effort)) continue;
    if (filters.capabilities.some((cap) => !m.capabilities[cap])) continue;
    if (filters.openBugs !== 'all') {
      const hasOpenBugs = (getCardMeta(m.id)?.openBugs ?? 0) > 0;
      if (hasOpenBugs !== (filters.openBugs === 'with')) continue;
    }
    if (!words.every((word) => searchText(m).includes(word))) continue;

    if (filters.minContextK === null) result.matches.push(m);
    else if (m.reliableContextK === null) result.undocumentedContext.push(m);
    else if (m.reliableContextK >= filters.minContextK) result.matches.push(m);
  }
  return result;
}

/**
 * Tri par rôle : l'ordre « meilleur d'abord » est exactement celui du moteur, le sens inverse en est le
 * miroir. Tri par contexte fiable : les seuils non documentés restent à la fin dans les deux sens.
 */
export function sortModels(models: readonly ModelSpec[], key: SortKey, dir: SortDir): ModelSpec[] {
  if (key === 'default') return [...models];
  if (key === 'reliableContext') {
    const sign = dir === 'desc' ? -1 : 1;
    const known = models.filter((m) => m.reliableContextK !== null);
    known.sort((a, b) => sign * (a.reliableContextK! - b.reliableContextK!) || a.id.localeCompare(b.id));
    return [...known, ...models.filter((m) => m.reliableContextK === null)];
  }
  const bestFirst = rankModelsForRole(key, models);
  return dir === 'desc' ? bestFirst : bestFirst.reverse();
}
