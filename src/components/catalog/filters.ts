import { getCardMeta, type CardMeta } from '../../data/cards';
import { rankModelsForRole } from '../../engine/ranking';
import type { EffortLevel, HarnessId, ModelSpec, RoleId } from '../../types/schema';
import { HARNESS_META, type CapabilityKey } from './roles';

export type SortKey = 'default' | 'reliableContext' | 'apiInput' | 'speed' | RoleId;
export type SortDir = 'desc' | 'asc';

/** Sens initial d'un tri : prix API du moins cher au plus cher, les autres du plus élevé au plus bas. */
export function defaultSortDir(key: SortKey): SortDir {
  return key === 'apiInput' ? 'asc' : 'desc';
}
/** `reviewed` et `watch` se déduisent du dossier de fond et du champ `observation`, pas du statut `watch_j7`, réservé au radar. */
export type StatusFilter = 'reviewed' | 'watch' | 'legacy';
export type ContextFilter = 'all' | 'reliable-documented' | 'no-pricing-cliff' | 'announced-1m-plus';

export interface CatalogFilters {
  search: string;
  provider: string | 'all';
  /** Harnais natif ou compatible. */
  harness: HarnessId | 'all';
  /** Note d'au moins 4 dans ce rôle. */
  role: RoleId | 'all';
  status: StatusFilter | 'all';
  context: ContextFilter;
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
  context: 'all',
  openBugs: 'all',
  effort: 'all',
  capabilities: [],
};

const ADVANCED_SCALAR_KEYS = ['status', 'context', 'openBugs', 'effort'] as const;

/** Filtres avancés actifs (repliés par défaut sur bureau) : statut, contexte, bugs, effort et capacités. */
export function countAdvancedFilters(filters: CatalogFilters): number {
  const scalars = ADVANCED_SCALAR_KEYS.filter((key) => filters[key] !== NO_FILTERS[key]).length;
  return scalars + filters.capabilities.length;
}

/** Filtres actifs hors recherche : ceux que le panneau replié cache sur mobile. */
export function countPanelFilters(filters: CatalogFilters): number {
  const active = (Object.keys(NO_FILTERS) as (keyof CatalogFilters)[]).filter(
    (key) => key !== 'search' && key !== 'capabilities' && filters[key] !== NO_FILTERS[key],
  );
  return active.length + filters.capabilities.length;
}

export function matchesStatus(meta: CardMeta | undefined, status: StatusFilter): boolean {
  if (!meta) return false;
  if (status === 'legacy') return meta.status === 'legacy';
  return (meta.reviewedAt !== null) === (status === 'reviewed');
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

export function filterModels(models: readonly ModelSpec[], filters: CatalogFilters): ModelSpec[] {
  const words = normalize(filters.search).split(/\s+/).filter(Boolean);
  const matches: ModelSpec[] = [];
  for (const m of models) {
    if (filters.provider !== 'all' && m.provider !== filters.provider) continue;
    if (filters.harness !== 'all' && !m.compatibleHarnesses.includes(filters.harness)) continue;
    if (filters.role !== 'all' && m.scores[filters.role] < 4) continue;
    if (filters.status !== 'all' && !matchesStatus(getCardMeta(m.id), filters.status)) continue;
    if (filters.context === 'reliable-documented' && m.reliableContextK === null) continue;
    if (filters.context === 'no-pricing-cliff' && m.pricingCliffK !== null) continue;
    if (filters.context === 'announced-1m-plus' && m.announcedContextK < 1000) continue;
    if (filters.effort !== 'all' && !m.supportedEfforts.includes(filters.effort)) continue;
    if (filters.capabilities.some((cap) => !m.capabilities[cap])) continue;
    if (filters.openBugs !== 'all') {
      const hasOpenBugs = (getCardMeta(m.id)?.openBugs ?? 0) > 0;
      if (hasOpenBugs !== (filters.openBugs === 'with')) continue;
    }
    if (!words.every((word) => searchText(m).includes(word))) continue;

    matches.push(m);
  }
  return matches;
}

type PricingSpeedMeta = Pick<CardMeta, 'apiInputPerM' | 'speedTokPerSec'>;

function sortByNullableNumber(
  models: readonly ModelSpec[],
  valueOf: (model: ModelSpec) => number | null | undefined,
  dir: SortDir,
): ModelSpec[] {
  const sign = dir === 'desc' ? -1 : 1;
  const known: { model: ModelSpec; value: number }[] = [];
  const unknown: ModelSpec[] = [];
  for (const model of models) {
    const value = valueOf(model);
    if (value === null || value === undefined) unknown.push(model);
    else known.push({ model, value });
  }
  known.sort((a, b) => sign * (a.value - b.value) || a.model.id.localeCompare(b.model.id));
  return [...known.map((entry) => entry.model), ...unknown];
}

/**
 * Tri par rôle : l'ordre « meilleur d'abord » est exactement celui du moteur, le sens inverse en est le
 * miroir. Tris numériques (contexte fiable, prix API d'entrée, vitesse) : valeurs inconnues à la fin
 * dans les deux sens.
 */
export function sortModels(
  models: readonly ModelSpec[],
  key: SortKey,
  dir: SortDir,
  metaOf: (id: string) => PricingSpeedMeta | undefined = getCardMeta,
): ModelSpec[] {
  if (key === 'default') return [...models];
  if (key === 'reliableContext') return sortByNullableNumber(models, (m) => m.reliableContextK, dir);
  if (key === 'apiInput') return sortByNullableNumber(models, (m) => metaOf(m.id)?.apiInputPerM, dir);
  if (key === 'speed') return sortByNullableNumber(models, (m) => metaOf(m.id)?.speedTokPerSec, dir);
  const bestFirst = rankModelsForRole(key, models);
  return dir === 'desc' ? bestFirst : bestFirst.reverse();
}
