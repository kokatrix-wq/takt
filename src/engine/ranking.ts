/**
 * Classement déterministe des modèles par rôle (M-12, m-17) — seule source de classement.
 *
 * Ordre de départage, pour chaque rôle :
 *   1. score du rôle (décroissant) ;
 *   2. critères de capacité propres au rôle (contexte fiable, UI greenfield, CVE…) ;
 *   3. `governance.rolePreferences` (Rapport 02 §2 et §3) ;
 *   4. statut (recommended > specialized > preview), puis preset de référence (actuel ou précédent), puis id.
 *
 * Exception Bâtisseurs : `rolePreferences.families.builders` (matrice §2 du Rapport 02) passe
 * avant le contexte fiable ; le contexte fiable départage ensuite les modèles non listés.
 *
 * Module pur : aucune dépendance à React ni à la configuration utilisateur.
 */
import { governanceData } from '../data/ssot';
import type {
  HarnessId,
  ModelSpec,
  Orchestrator,
  RoleId,
  TaskFamilyId,
} from '../types/schema';

const STATUS_RANK: Record<ModelSpec['status'], number> = {
  recommended: 0,
  specialized: 1,
  preview: 2,
};

/** Position dans une liste de préférences ; les modèles absents passent après tous les listés. */
function preferenceRank(list: readonly string[] | undefined, id: string): number {
  if (!list) return Number.MAX_SAFE_INTEGER;
  const idx = list.indexOf(id);
  return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
}

function compareByPreference(list: readonly string[] | undefined, a: ModelSpec, b: ModelSpec): number {
  const ra = preferenceRank(list, a.id);
  const rb = preferenceRank(list, b.id);
  if (ra === rb) return 0;
  return ra < rb ? -1 : 1;
}

/**
 * Modèles du preset de référence précédent. Ils gardent leur rang au départage pour qu'une ancienne
 * configuration (lien `#config=`, export JSON) produise le même routage qu'à sa création.
 */
const PREVIOUS_REFERENCE_MODEL_IDS: ReadonlySet<string> = new Set(['claude-opus-5-5', 'claude-sonnet-5-5']);

function isOrWasReference(model: ModelSpec): boolean {
  return model.inReferencePreset || PREVIOUS_REFERENCE_MODEL_IDS.has(model.id);
}

/** Départage final commun à tous les rôles : statut, preset de référence actuel ou précédent, id. */
function compareStatusPresetId(a: ModelSpec, b: ModelSpec): number {
  const statusDiff = STATUS_RANK[a.status] - STATUS_RANK[b.status];
  if (statusDiff !== 0) return statusDiff;
  const referenceDiff = compareBoolDesc(isOrWasReference(a), isOrWasReference(b));
  if (referenceDiff !== 0) return referenceDiff;
  return a.id.localeCompare(b.id);
}

function compareBoolDesc(a: boolean, b: boolean): number {
  if (a === b) return 0;
  return a ? -1 : 1;
}

/** Familles où `rolePreferences` passe avant les critères de capacité (décision 2026-12-22). */
const PREFERENCE_BEFORE_CAPABILITIES: ReadonlySet<TaskFamilyId> = new Set(['builders']);

/** Apte à 256K–1M. Un seuil fiable non documenté (`null`) n'est pas un seuil bas : la capacité de la fiche fait foi. */
export function handlesMassiveContext(model: ModelSpec): boolean {
  return model.capabilities.massiveContext250kPlus && (model.reliableContextK ?? Infinity) >= 300;
}

/** Critères de capacité propres à chaque famille. */
function compareFamilyCapabilities(familyId: TaskFamilyId, a: ModelSpec, b: ModelSpec): number {
  switch (familyId) {
    case 'builders':
      // Après rolePreferences.builders : contexte fiable élevé d'abord pour les modèles non listés.
      return (b.reliableContextK ?? 0) - (a.reliableContextK ?? 0);
    case 'ui_systems':
      return compareBoolDesc(a.capabilities.uiGreenfield, b.capabilities.uiGreenfield);
    case 'joker': {
      // Aptitude 256K–1M plutôt que le seuil chiffré : « Non documenté » ne doit pas valoir 0K.
      const massiveDiff = compareBoolDesc(handlesMassiveContext(a), handlesMassiveContext(b));
      if (massiveDiff !== 0) return massiveDiff;
      return compareBoolDesc(a.capabilities.cveSecurity, b.capabilities.cveSecurity);
    }
    case 'surgeons':
    case 'data_scouts':
      return 0;
  }
}

export function compareModelsForFamily(familyId: TaskFamilyId, a: ModelSpec, b: ModelSpec): number {
  const scoreDiff = b.scores[familyId] - a.scores[familyId];
  if (scoreDiff !== 0) return scoreDiff;
  const byPreference = () => compareByPreference(governanceData.rolePreferences.families[familyId], a, b);
  const byCapabilities = () => compareFamilyCapabilities(familyId, a, b);
  const [first, second] = PREFERENCE_BEFORE_CAPABILITIES.has(familyId)
    ? [byPreference, byCapabilities]
    : [byCapabilities, byPreference];
  const firstDiff = first();
  if (firstDiff !== 0) return firstDiff;
  const secondDiff = second();
  if (secondDiff !== 0) return secondDiff;
  return compareStatusPresetId(a, b);
}

export function compareAuditors(a: ModelSpec, b: ModelSpec): number {
  const scoreDiff = b.scores.auditor - a.scores.auditor;
  if (scoreDiff !== 0) return scoreDiff;
  const prefDiff = compareByPreference(governanceData.rolePreferences.auditor, a, b);
  if (prefDiff !== 0) return prefDiff;
  return compareStatusPresetId(a, b);
}

export function compareLeads(a: ModelSpec, b: ModelSpec): number {
  const scoreDiff = b.scores.lead - a.scores.lead;
  if (scoreDiff !== 0) return scoreDiff;
  const prefDiff = compareByPreference(governanceData.rolePreferences.lead, a, b);
  if (prefDiff !== 0) return prefDiff;
  return compareStatusPresetId(a, b);
}

/** Classe une copie de `models` pour l'un des 7 rôles (meilleur en premier). */
export function rankModelsForRole(role: RoleId, models: readonly ModelSpec[]): ModelSpec[] {
  const sorted = [...models];
  if (role === 'lead') return sorted.sort(compareLeads);
  if (role === 'auditor') return sorted.sort(compareAuditors);
  return sorted.sort((a, b) => compareModelsForFamily(role, a, b));
}

/**
 * Joker des contextes de plus de 250K : l'aptitude est un filtre, pas un départage. Un modèle inapte
 * n'est jamais proposé, même mieux noté ; `null` si aucun modèle n'est apte.
 */
export function selectMassiveContextJoker(models: readonly ModelSpec[]): ModelSpec | null {
  return rankModelsForRole('joker', models.filter(handlesMassiveContext))[0] ?? null;
}

/**
 * Classe les auditeurs candidats pour un harnais producteur :
 * `rolePreferences.auditorByProducer[producer]` d'abord (dans l'ordre), puis `compareAuditors`.
 * Ne filtre rien : le filtrage (harnais, score minimal) relève de l'appelant.
 */
export function rankAuditorsForProducer(
  producerHarness: HarnessId,
  candidates: readonly ModelSpec[],
): ModelSpec[] {
  const pref = governanceData.rolePreferences.auditorByProducer[producerHarness];
  return [...candidates].sort((a, b) => {
    const prefDiff = compareByPreference(pref, a, b);
    if (prefDiff !== 0) return prefDiff;
    return compareAuditors(a, b);
  });
}

/** Écrit à la place d'une note qu'aucun test ne couvre : le nombre du moteur n'est alors jamais montré. */
export const UNMEASURED_SHORT = 'n.m.';

export function isUnmeasured(model: ModelSpec, role: RoleId): boolean {
  return model.scoreFlags?.[role]?.unmeasured === true;
}

/** Meilleure note mesurée d'un rôle parmi ces modèles (0 si aucune ne l'est). */
export function bestMeasuredScore(models: readonly ModelSpec[], role: RoleId): number {
  return Math.max(0, ...models.filter((m) => !isUnmeasured(m, role)).map((m) => m.scores[role]));
}

/** Note d'un rôle telle qu'on l'écrit dans un texte : « 4/5 » ou « n.m. ». */
export function formatScore(model: ModelSpec, role: RoleId): string {
  return isUnmeasured(model, role) ? UNMEASURED_SHORT : `${model.scores[role]}/5`;
}

/** Effort recommandé (texte libre des données, ex. `medium (high sécu)`) ou effort par défaut. */
export function getRecommendedEffort(model: ModelSpec, role: RoleId): string {
  return model.recommendedEfforts[role] ?? model.defaultEffort;
}

// ---------------------------------------------------------------------------
// Compatibilité modèle × orchestrateur (M-04)
// ---------------------------------------------------------------------------

/**
 * Harnais effectif d'un modèle sur un orchestrateur : son harnais natif s'il est supporté,
 * sinon le premier `compatibleHarnesses` supporté, sinon `null` (non routable).
 * Un outil utilisé seul (`standalone`) n'exécute que les modèles de son propre harnais.
 */
export function getEffectiveHarness(model: ModelSpec, orchestrator: Orchestrator): HarnessId | null {
  const supported = orchestrator.supportedHarnesses;
  if (supported.includes(model.harness)) return model.harness;
  if (orchestrator.kind === 'standalone') return null;
  return model.compatibleHarnesses.find((h) => supported.includes(h)) ?? null;
}

export function isRoutableOn(model: ModelSpec, orchestrator: Orchestrator): boolean {
  return getEffectiveHarness(model, orchestrator) !== null;
}

/** Sépare les modèles exécutables sur l'orchestrateur des modèles écartés (ordre préservé). */
export function partitionRoutableModels(
  models: readonly ModelSpec[],
  orchestrator: Orchestrator,
): { routable: ModelSpec[]; incompatible: ModelSpec[] } {
  const routable: ModelSpec[] = [];
  const incompatible: ModelSpec[] = [];
  for (const m of models) {
    (isRoutableOn(m, orchestrator) ? routable : incompatible).push(m);
  }
  return { routable, incompatible };
}

/** Harnais bloqués en Lead (`severity: 'block'`) sur l'orchestrateur. */
export function getBlockedLeadHarnesses(orchestrator: Orchestrator): Set<HarnessId> {
  return new Set(
    orchestrator.forbiddenLeadHarnesses.filter((f) => f.severity === 'block').map((f) => f.harness),
  );
}

/** Harnais déconseillés en Lead (`severity: 'warning'`) sur l'orchestrateur. */
export function getDiscouragedLeadHarnesses(orchestrator: Orchestrator): Set<HarnessId> {
  return new Set(
    orchestrator.forbiddenLeadHarnesses.filter((f) => f.severity === 'warning').map((f) => f.harness),
  );
}

/** Score Lead au-delà duquel un modèle est sous-dimensionné en orchestration (alerte LEAD_WEAK_ROLE). */
export const WEAK_LEAD_MAX_SCORE = 2;

/** Seule source du seuil « Lead sous-dimensionné » : score Lead ≤ `WEAK_LEAD_MAX_SCORE`. */
export function isWeakLead(model: ModelSpec): boolean {
  return model.scores.lead <= WEAK_LEAD_MAX_SCORE;
}

/** Score Lead qui reste utilisable, mais dont le plan se relit (information LEAD_CHECK_PLAN). */
export const CHECK_PLAN_LEAD_SCORE = 3;

export function needsPlanCheck(model: ModelSpec): boolean {
  return model.scores.lead === CHECK_PLAN_LEAD_SCORE;
}

/**
 * Candidats Lead sur l'orchestrateur : modèles routables hors harnais effectif bloqué, en 4 groupes :
 * (a) non faibles sur harnais autorisé, (b) non faibles sur harnais déconseillé,
 * (c) faibles (`isWeakLead`) sur harnais autorisé, (d) faibles sur harnais déconseillé.
 * Ordre `rankModelsForRole('lead')` inchangé dans chaque groupe. Rétrogradés, jamais exclus.
 */
export function rankLeadCandidates(models: readonly ModelSpec[], orchestrator: Orchestrator): ModelSpec[] {
  const blocked = getBlockedLeadHarnesses(orchestrator);
  const discouraged = getDiscouragedLeadHarnesses(orchestrator);
  const groups: [ModelSpec[], ModelSpec[], ModelSpec[], ModelSpec[]] = [[], [], [], []];
  const candidates = models.filter((m) => {
    const effective = getEffectiveHarness(m, orchestrator);
    return effective !== null && !blocked.has(effective);
  });
  for (const m of rankModelsForRole('lead', candidates)) {
    const demoted = discouraged.has(getEffectiveHarness(m, orchestrator)!);
    groups[(isWeakLead(m) ? 2 : 0) + (demoted ? 1 : 0)]!.push(m);
  }
  return groups.flat();
}

/**
 * Replis Lead : `rankLeadCandidates` hors Lead courant (harnais bloqués exclus,
 * harnais déconseillés rétrogradés en fin de liste).
 */
export function selectLeadFallbacks(
  models: readonly ModelSpec[],
  leadModel: ModelSpec | undefined,
  orchestrator: Orchestrator,
  limit = 2,
): ModelSpec[] {
  return rankLeadCandidates(
    models.filter((m) => m.id !== leadModel?.id),
    orchestrator,
  ).slice(0, limit);
}
