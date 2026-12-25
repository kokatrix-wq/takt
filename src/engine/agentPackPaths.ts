/**
 * Liste et adresses des packs pré-générés que lit le LLM d'un utilisateur, et configuration de chacun.
 * Module pur : ni React, ni E/S, ni date, ni hasard.
 */
import { MODELS, TARGETS, getTargetById } from '../data/ssot';
import type { EffortLevel, GeneratorConfig, ModelSpec, ProjectContext } from '../types/schema';
import { REFERENCE_TRAYCER_MODEL_IDS } from './presets';
import { rankLeadCandidates } from './ranking';

/** Abonnements couverts par les packs, dans l'ordre canonique des adresses. */
export const PACK_HARNESSES = ['claude', 'codex', 'antigravity'] as const;
export type PackHarness = (typeof PACK_HARNESSES)[number];

export type PackSize = 'simple' | 'gros';

export interface PackRef {
  targetId: string;
  targetName: string;
  harnesses: readonly PackHarness[];
  /** Harnais joints par « - », dans l'ordre de `PACK_HARNESSES`. */
  combo: string;
  size: PackSize;
}

/**
 * Valeurs à remplacer par le LLM. Forme `{{…}}` : les crochets (`[NOM_PROJET]`) seraient échappés en
 * `\[NOM_PROJET\]` par `normalizeProjectContext`, et la recherche du marqueur échouerait.
 */
export const PACK_PROJECT_CONTEXT: Readonly<ProjectContext> = {
  projectName: '{{NOM_PROJET}}',
  stackSummary: '{{STACK}}',
  keyPaths: '{{DOSSIERS}}',
  nonGoals: '{{INTERDITS}}',
  sopTarget: 'AGENTS.md',
};

export const PACK_DONE_CHECKS_CMD = '{{COMMANDE_VERIF}}';

const COMBOS: readonly (readonly PackHarness[])[] = [
  ['claude'],
  ['codex'],
  ['antigravity'],
  ['claude', 'codex'],
  ['claude', 'antigravity'],
  ['codex', 'antigravity'],
  ['claude', 'codex', 'antigravity'],
];

const SIZES: readonly PackSize[] = ['simple', 'gros'];

/** Modèles de référence des harnais demandés, dans l'ordre du preset. */
function referenceModels(harnesses: readonly PackHarness[]): ModelSpec[] {
  return REFERENCE_TRAYCER_MODEL_IDS.flatMap((id) => {
    const model = MODELS.find((m) => m.id === id);
    return model && (harnesses as readonly string[]).includes(model.harness) ? [model] : [];
  });
}

/** Un pack existe si la cible accepte chaque harnais et qu'un Lead y est autorisé. */
export function listPacks(): readonly PackRef[] {
  return TARGETS.flatMap((target) =>
    COMBOS.filter(
      (harnesses) =>
        harnesses.every((h) => target.supportedHarnesses.includes(h)) &&
        rankLeadCandidates(referenceModels(harnesses), target).length > 0,
    ).flatMap((harnesses) =>
      SIZES.map((size) => ({
        targetId: target.id,
        targetName: target.name,
        harnesses,
        combo: harnesses.join('-'),
        size,
      })),
    ),
  );
}

export function packPath(ref: PackRef, extension: 'zip' | 'md'): string {
  return `/packs/${ref.targetId}/${ref.combo}/${ref.size}.${extension}`;
}

/** Premier effort cité par la recommandation Lead (`medium (high archi)` -> `medium`), sinon le défaut. */
function packLeadEffort(model: ModelSpec): EffortLevel {
  const recommended = model.recommendedEfforts.lead?.match(/^[a-z]+/)?.[0];
  return model.supportedEfforts.find((effort) => effort === recommended) ?? model.defaultEffort;
}

export function buildPackConfig(ref: PackRef): GeneratorConfig {
  const target = getTargetById(ref.targetId);
  const models = referenceModels(ref.harnesses);
  const lead = target && rankLeadCandidates(models, target)[0];
  if (!target || !lead) {
    throw new Error(`Aucun pack possible pour « ${ref.targetId} » avec ${ref.combo}.`);
  }
  return {
    version: '1.1',
    orchestratorId: target.id,
    enabledHarnesses: [...ref.harnesses],
    enabledModelIds: models.map((m) => m.id),
    leadModelId: lead.id,
    leadEffort: packLeadEffort(lead),
    singleLeadStrict: true,
    includeUpstreamFlow: true,
    density: 'token-golf',
    projectScale: ref.size === 'gros' ? 'large' : 'simple',
    includeWorktreeIsolation: true,
    includeRetryLadder: true,
    includeCrossReview: true,
    requireExplicitReviewApproval: true,
    selectiveLimitsOnly: true,
    includeAutoModelsBlock: true,
    customDoneChecksCmd: PACK_DONE_CHECKS_CMD,
    projectContext: { ...PACK_PROJECT_CONTEXT },
  };
}
