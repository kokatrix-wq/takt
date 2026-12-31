import {
  MODELS,
  ORCHESTRATORS,
  getModelById,
  getTargetById,
  governanceData,
  latestDataDate,
} from '../data/ssot';
import {
  GeneratorConfigSchema,
  type GeneratorConfig,
  type HarnessId,
  type ModelSpec,
  type Orchestrator,
  type RoleId,
  type TaskFamilyId,
} from '../types/schema';
import {
  analyzeBlindSpots,
  computeDocumentMetrics,
  sanitizeInlineLabel,
  type BlindSpotAlert,
  type DocumentMetrics,
} from './analyzer';
import {
  CHANTIER_PATH,
  LARGE_GUIDE_TEMPLATES,
  chantierLeadModelLine,
  hasChantierLeads,
  largeLeadNotice,
  largeModelLimit,
  largeOrchestratorText,
  passedNamesLine,
  standaloneTemplates,
  toolTexts,
  unusableLeadNote,
} from './chantierGuide';
import {
  handlesMassiveContext,
  isUnmeasured,
  rankLeadCandidates,
  getEffectiveHarness,
  getRecommendedEffort,
  partitionRoutableModels,
  rankAuditorsForProducer,
  rankModelsForRole,
  selectLeadFallbacks,
  selectMassiveContextJoker,
} from './ranking';

export interface FamilyRoutingAssignment {
  familyId: TaskFamilyId;
  familyLabel: string;
  tasksText: string;
  primary: ModelSpec | null;
  primaryEffort: string;
  fallbacks: ModelSpec[];
  /** Joker réservé aux contextes >250K, renseigné seulement quand `primary` n'y est pas apte. */
  massiveContext: { model: ModelSpec; effort: string } | null;
  degraded: boolean;
  degradationNote?: string;
}

export interface CrossReviewPair {
  producerHarness: HarnessId;
  producerLabel: string;
  auditor: ModelSpec;
  auditorEffort: string;
  fallbackAuditor: ModelSpec | null;
  fallbackEffort: string | null;
}

/** Producteur sans auditeur IA éligible : revue humaine + CI. */
export interface HumanReviewProducer {
  producerHarness: HarnessId;
  /** `weak-auditor` : seuls des candidats < `minAuditorScore` ; `no-candidate` : aucun autre harnais/famille. */
  reason: 'weak-auditor' | 'no-candidate';
  bestCandidate: ModelSpec | null;
}

export interface CriticalPrReviewer {
  model: ModelSpec;
  effort: string;
}

/**
 * Surcharge PR critique (Rapport 02 §3.3) pour un producteur qui partage le harnais
 * (ou la famille) de l'auditeur critique : double avis d'un autre harnais, sinon revue humaine.
 */
export interface CriticalPrOverride {
  producerHarness: HarnessId;
  reviewers: CriticalPrReviewer[];
  humanReviewOnly: boolean;
}

export interface CrossReviewMatrixResult {
  possible: boolean;
  pairs: CrossReviewPair[];
  criticalPrAuditor: ModelSpec | null;
  criticalPrEffort: string | null;
  degradationReason?: string;
  /** Harnais effectif de l'auditeur PR critique (null si aucun). */
  criticalPrHarness: HarnessId | null;
  /** Producteurs pour lesquels l'auditeur critique est interdit (même harnais ou même famille). */
  criticalPrOverrides: CriticalPrOverride[];
  /** Producteurs sans auditeur IA éligible (revue humaine + CI). */
  humanReviewProducers: HumanReviewProducer[];
  /** Outil utilisé seul : modèle de la relecture en session neuve (`null` : aucun assez fort). */
  sameToolReviewer?: CriticalPrReviewer | null;
}

export interface CompiledGuideResult {
  markdown: string;
  fileName: string;
  orchestrator: Orchestrator;
  /** Modèles cochés (connus), routables ou non. */
  activeModels: ModelSpec[];
  /** Modèles cochés exécutables sur l'orchestrateur (seuls utilisés pour le routage). */
  routableModels: ModelSpec[];
  /** Modèles cochés écartés : aucun harnais compatible supporté par l'orchestrateur. */
  incompatibleModels: ModelSpec[];
  leadModel: ModelSpec | undefined;
  leadFallbacks: ModelSpec[];
  routing: FamilyRoutingAssignment[];
  crossReview: CrossReviewMatrixResult;
  alerts: BlindSpotAlert[];
  metrics: DocumentMetrics;
  /** Avertissements d'assainissement des chaînes libres de la config (français). */
  configWarnings: string[];
}

// ---------------------------------------------------------------------------
// Entrées non fiables : commande Done Checks, code inline, gabarits (M-08, m-02)
// ---------------------------------------------------------------------------

export const DEFAULT_DONE_CHECKS_CMD =
  'npm run lint && npm run typecheck && npm run test && npm run build';
export const MAX_DONE_CHECKS_CMD_LENGTH = 500;

// eslint-disable-next-line no-control-regex
const LINE_BREAK_RE = /[\r\n\u2028\u2029\u0085\u000B\u000C]/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F-\u009F]/;
/** Marques bidi (Trojan Source) et caractères invisibles de largeur nulle. */
const BIDI_INVISIBLE_RE = /[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/;

/**
 * Valide la commande Done Checks issue de la config (entrée non fiable via `#config=` ou import).
 * Invalide ou vide -> `DEFAULT_DONE_CHECKS_CMD` + avertissement en français.
 */
export function sanitizeDoneChecksCmd(raw: unknown): { value: string; warnings: string[] } {
  const fallback = (reason: string) => ({
    value: DEFAULT_DONE_CHECKS_CMD,
    warnings: [`Commande Done Checks ${reason} : commande par défaut utilisée (${DEFAULT_DONE_CHECKS_CMD}).`],
  });
  if (typeof raw !== 'string') return fallback('absente ou non textuelle');
  const value = raw.trim();
  if (!value) return fallback('vide');
  if (value.length > MAX_DONE_CHECKS_CMD_LENGTH) {
    return fallback(`trop longue (${value.length} caractères > ${MAX_DONE_CHECKS_CMD_LENGTH})`);
  }
  if (LINE_BREAK_RE.test(value)) return fallback('refusée (retour à la ligne interdit)');
  if (CONTROL_CHAR_RE.test(value)) return fallback('refusée (caractère de contrôle interdit)');
  if (BIDI_INVISIBLE_RE.test(value)) {
    return fallback('refusée (caractère bidirectionnel ou invisible interdit)');
  }
  if (value.includes('```')) return fallback('refusée (triple backtick interdit)');
  return { value, warnings: [] };
}

/**
 * Code inline Markdown sûr : délimiteur plus long que toute suite de backticks du contenu,
 * espaces de garde si le contenu commence/finit par un backtick (CommonMark §6.1).
 */
export function toInlineCode(text: string): string {
  const flat = text.replace(/\r\n|[\r\n\u2028\u2029\u0085]/g, ' ');
  if (flat === '') return '` `';
  const longestRun = Math.max(0, ...(flat.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longestRun + 1);
  const needsPad =
    flat.startsWith('`') ||
    flat.endsWith('`') ||
    (flat.startsWith(' ') && flat.endsWith(' ') && flat.trim() !== '');
  const pad = needsPad ? ' ' : '';
  return `${fence}${pad}${flat}${pad}${fence}`;
}

/**
 * Remplit `{clé}` dans un gabarit via une fonction de remplacement (`$&`, `$1` restent littéraux).
 * Un placeholder entouré de backticks (`` `{clé}` ``) devient `toInlineCode(valeur)`.
 */
function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/(`?)\{(\w+)\}(`?)/g, (match, open: string, key: string, close: string) => {
    if (!Object.prototype.hasOwnProperty.call(values, key)) return match;
    const value = values[key]!;
    if (open && close) return toInlineCode(value);
    return `${open}${value}${close}`;
  });
}

/** Indice du premier ` : ` hors parenthèses (libellé d'une consigne), ou -1. */
function findLabelSeparator(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && text.startsWith(' : ', i)) return i;
  }
  return -1;
}

/** `Libellé : corps` -> `**Libellé :** corps` (gras construit, jamais par chaîne de `.replace`). */
function boldLabel(template: string, values: Readonly<Record<string, string>> = {}): string {
  const sep = findLabelSeparator(template);
  if (sep === -1) return `**${fillTemplate(template, values)}**`;
  const label = fillTemplate(template.slice(0, sep), values);
  const body = fillTemplate(template.slice(sep + 3), values);
  return `**${label} :** ${body}`;
}

/** Échappe les `|` d'une cellule de tableau GFM. */
function cell(text: string): string {
  return text.replace(/\|/g, '\\|');
}

// ---------------------------------------------------------------------------
// Routage
// ---------------------------------------------------------------------------

/** Nom à écrire là où le modèle est une valeur à utiliser. */
export function modelLabel(model: ModelSpec, orchestrator: Orchestrator, compact = false): string {
  const passed = orchestrator.modelNaming?.names[model.id]?.name;
  if (passed) return passed;
  if (orchestrator.id === 'traycer' && compact) {
    return model.shortId;
  }
  return model.id;
}

/** Limite d'un modèle, sans valeur que l'orchestrateur refuserait (préfixe compris). */
function passedLimit(model: ModelSpec, orchestrator: Orchestrator): string {
  const naming = orchestrator.modelNaming;
  if (!naming) return model.compactLimit;
  const rewritten = Object.entries(naming.limitRewrites).reduce(
    (text, [from, to]) => text.split(from).join(to),
    model.compactLimit,
  );
  return rewritten.replace(/^[\w.-]+(?= : )/, () => modelLabel(model, orchestrator));
}

export function selectModelsForFamily(
  familyId: TaskFamilyId,
  activeModels: readonly ModelSpec[],
): FamilyRoutingAssignment {
  const familyMeta = governanceData.taskFamilies.find((f) => f.id === familyId)!;

  if (activeModels.length === 0) {
    return {
      familyId,
      familyLabel: familyMeta.label,
      tasksText: familyMeta.compactTasks,
      primary: null,
      primaryEffort: '—',
      fallbacks: [],
      massiveContext: null,
      degraded: true,
      degradationNote: 'Aucun modèle actif',
    };
  }

  const ranked = rankModelsForRole(familyId, activeModels);
  const primary = ranked[0]!;
  const fallbacks = ranked.slice(1, 3);
  const needsMassiveJoker = familyId === 'joker' && !handlesMassiveContext(primary);
  const massiveModel = needsMassiveJoker ? selectMassiveContextJoker(activeModels) : null;

  let degraded = false;
  let degradationNote: string | undefined;

  const degradedScore = (model: ModelSpec, role: RoleId) =>
    isUnmeasured(model, role) ? 'non mesuré' : `score ${model.scores[role]}/5`;

  if (primary.scores[familyId] <= 3) {
    degraded = true;
    degradationNote = `Dégradé (${degradedScore(primary, familyId)})`;
  } else if (needsMassiveJoker && !massiveModel) {
    degraded = true;
    degradationNote = 'Dégradé (<250K uniquement)';
  } else if (massiveModel && massiveModel.scores.joker <= 3) {
    degraded = true;
    degradationNote = `Dégradé >250K (${degradedScore(massiveModel, 'joker')})`;
  } else if (familyId === 'ui_systems' && !primary.capabilities.uiGreenfield) {
    degraded = true;
    degradationNote = 'Dégradé (hors UI greenfield dédié)';
  }

  return {
    familyId,
    familyLabel: familyMeta.label,
    tasksText: familyMeta.compactTasks,
    primary,
    primaryEffort: getRecommendedEffort(primary, familyId),
    fallbacks,
    massiveContext: massiveModel
      ? { model: massiveModel, effort: getRecommendedEffort(massiveModel, familyId) }
      : null,
    degraded,
    degradationNote,
  };
}

/**
 * Matrice de revue croisée (Rapport 02 §3.2–3.3).
 *
 * Sans `orchestrator`, le harnais natif de chaque modèle fait foi (compatibilité v1.0).
 * Avec `orchestrator`, seuls les modèles routables comptent, sur leur harnais effectif.
 * Garanties : pour chaque producteur, auditeur standard et auditeur PR critique sont d'un
 * autre harnais effectif et d'une autre famille (fournisseur), avec un score auditeur
 * ≥ `rolePreferences.minAuditorScore` ; sinon revue humaine + CI.
 */
export function computeCrossReviewMatrix(
  activeModels: readonly ModelSpec[],
  orchestrator?: Orchestrator,
): CrossReviewMatrixResult {
  const prefs = governanceData.rolePreferences;
  const minScore = prefs.minAuditorScore;
  const harnessOf = (m: ModelSpec): HarnessId | null =>
    orchestrator ? getEffectiveHarness(m, orchestrator) : m.harness;

  const entries = activeModels
    .map((model) => ({ model, harness: harnessOf(model) }))
    .filter((e): e is { model: ModelSpec; harness: HarnessId } => e.harness !== null);
  const models = entries.map((e) => e.model);
  const harnessByModel = new Map(entries.map((e) => [e.model.id, e.harness]));
  const effHarness = (m: ModelSpec): HarnessId => harnessByModel.get(m.id)!;

  const harnessOrder = governanceData.harnesses.map((h) => h.id);
  const producerHarnesses = Array.from(new Set(entries.map((e) => e.harness))).sort(
    (a, b) => harnessOrder.indexOf(a) - harnessOrder.indexOf(b),
  );

  if (orchestrator && orchestrator.kind === 'standalone') {
    const reviewer = rankModelsForRole('auditor', models.filter((m) => m.scores.auditor >= minScore))[0];
    return {
      possible: false,
      pairs: [],
      criticalPrAuditor: null,
      criticalPrEffort: null,
      criticalPrHarness: null,
      criticalPrOverrides: [],
      humanReviewProducers: [],
      sameToolReviewer: reviewer ? { model: reviewer, effort: getRecommendedEffort(reviewer, 'auditor') } : null,
      degradationReason: `Avec ${orchestrator.shortName} seul, l’auteur et le relecteur viennent du même fournisseur : relecture par une session neuve (moins indépendante), sur votre accord, plus CI et relecture humaine.`,
    };
  }

  if (producerHarnesses.length < 2) {
    return {
      possible: false,
      pairs: [],
      criticalPrAuditor: null,
      criticalPrEffort: null,
      criticalPrHarness: null,
      criticalPrOverrides: [],
      humanReviewProducers: [],
      degradationReason:
        'Impossible avec 1 seul harnais actif (harnais_auditeur ≠ harnais_worker non satisfait) : exiger revue humaine + SAST/CI.',
    };
  }

  const providersOf = (producer: HarnessId) =>
    new Set(entries.filter((e) => e.harness === producer).map((e) => e.model.provider));
  /** Autre harnais effectif ET autre famille (fournisseur) que tous les modèles du producteur. */
  const isIndependentOf = (producer: HarnessId, m: ModelSpec) =>
    effHarness(m) !== producer && !providersOf(producer).has(m.provider);

  const pairs: CrossReviewPair[] = [];
  const humanReviewProducers: HumanReviewProducer[] = [];
  for (const producerHarness of producerHarnesses) {
    const candidates = models.filter((m) => isIndependentOf(producerHarness, m));
    const eligible = rankAuditorsForProducer(
      producerHarness,
      candidates.filter((m) => m.scores.auditor >= minScore),
    );
    const primaryAuditor = eligible[0];
    if (!primaryAuditor) {
      humanReviewProducers.push({
        producerHarness,
        reason: candidates.length > 0 ? 'weak-auditor' : 'no-candidate',
        bestCandidate: rankModelsForRole('auditor', candidates)[0] ?? null,
      });
      continue;
    }
    const fallbackAuditor = eligible[1] ?? null;
    pairs.push({
      producerHarness,
      producerLabel: producerHarness,
      auditor: primaryAuditor,
      auditorEffort: getRecommendedEffort(primaryAuditor, 'auditor'),
      fallbackAuditor,
      fallbackEffort: fallbackAuditor ? getRecommendedEffort(fallbackAuditor, 'auditor') : null,
    });
  }

  // PR critique : `criticalPr.primary` s'il est éligible, sinon le meilleur auditeur.
  const strong = models.filter((m) => m.scores.auditor >= minScore);
  const criticalPrAuditor =
    strong.find((m) => m.id === prefs.criticalPr.primary) ?? rankModelsForRole('auditor', strong)[0] ?? null;
  const criticalPrHarness = criticalPrAuditor ? effHarness(criticalPrAuditor) : null;

  const criticalPrOverrides: CriticalPrOverride[] = [];
  if (criticalPrAuditor) {
    for (const producerHarness of producerHarnesses) {
      if (isIndependentOf(producerHarness, criticalPrAuditor)) continue;
      // Un seul relecteur par harnais, le premier actif dans l'ordre de la liste : deux générations
      // d'un même modèle cochées ensemble ne font pas deux avis.
      const doubleReview = prefs.criticalPr.fallbackDoubleReview
        .map((id) => strong.find((m) => m.id === id))
        .filter((m): m is ModelSpec => m !== undefined && isIndependentOf(producerHarness, m))
        .filter((m, i, all) => all.findIndex((other) => effHarness(other) === effHarness(m)) === i);
      const pair = pairs.find((p) => p.producerHarness === producerHarness);
      const reviewers = doubleReview.length > 0 ? doubleReview : pair ? [pair.auditor] : [];
      criticalPrOverrides.push({
        producerHarness,
        reviewers: reviewers.map((model) => ({ model, effort: getRecommendedEffort(model, 'auditor') })),
        humanReviewOnly: reviewers.length === 0,
      });
    }
  }

  return {
    possible: pairs.length > 0,
    pairs,
    criticalPrAuditor,
    criticalPrEffort: criticalPrAuditor ? getRecommendedEffort(criticalPrAuditor, 'auditor') : null,
    criticalPrHarness,
    criticalPrOverrides,
    humanReviewProducers,
    ...(pairs.length === 0
      ? {
          degradationReason: `Aucun auditeur ≥ ${minScore}/5 sur un autre harnais : exiger revue humaine + SAST/CI.`,
        }
      : {}),
  };
}

function buildAutoModelsBlock(
  routableModels: readonly ModelSpec[],
  orchestrator: Orchestrator,
  compact: boolean,
): string {
  const byHarness = new Map<HarnessId, ModelSpec[]>();
  for (const model of routableModels) {
    const harness = getEffectiveHarness(model, orchestrator);
    if (!harness) continue;
    const list = byHarness.get(harness) ?? [];
    list.push(model);
    byHarness.set(harness, list);
  }

  const harnessOrder = governanceData.harnesses.map((h) => h.id);
  const sortedHarnesses = Array.from(byHarness.keys()).sort(
    (a, b) => harnessOrder.indexOf(a) - harnessOrder.indexOf(b),
  );

  const lines: string[] = [
    '<!-- AUTO-MODELS-START (script : exclure legacy & ignored) -->',
    `## Actifs (${latestDataDate()})`,
  ];

  if (sortedHarnesses.length === 0) {
    lines.push(`- Aucun modèle routable sur ${orchestrator.shortName}`);
  }
  for (const harness of sortedHarnesses) {
    const list = byHarness.get(harness) ?? [];
    const names = list.map((m) => modelLabel(m, orchestrator, compact)).join(', ');
    lines.push(`- ${harness}: ${names}`);
  }

  lines.push('<!-- AUTO-MODELS-END -->');
  return lines.join('\n');
}

/** Abréviation Token-Golf : `medium` -> `med`, sans perdre les consignes (`(high sécu)`…). */
function formatShortEffort(effort: string): string {
  return effort.replace(/\bmedium\b/g, 'med').trim();
}

/** Restrictions d'outils en Lead de l'orchestrateur, sur une ligne ; `null` s'il n'en a aucune. */
export function describeForbiddenLeadHarnesses(orchestrator: Orchestrator): string | null {
  if (orchestrator.forbiddenLeadHarnesses.length === 0) return null;
  return orchestrator.forbiddenLeadHarnesses
    .map(
      (f) =>
        `${f.harness} ${f.severity === 'block' ? 'interdit' : 'déconseillé'} en Lead${f.affectedVersions ? ` ${f.affectedVersions}` : ''}${f.issueRef ? ` (${f.issueRef})` : ''}`,
    )
    .join(' · ');
}

export function compileGuide(inputConfig: GeneratorConfig): CompiledGuideResult {
  // Toujours assainir, même sans passage par normalizeConfig (entrée non fiable).
  const cmd = sanitizeDoneChecksCmd(inputConfig.customDoneChecksCmd);
  const config: GeneratorConfig = { ...inputConfig, customDoneChecksCmd: cmd.value };
  const configWarnings = [...cmd.warnings];

  const orchestrator = getTargetById(config.orchestratorId) ?? ORCHESTRATORS[0]!;
  const enabledSet = new Set(config.enabledModelIds);
  const activeModels = MODELS.filter((m) => enabledSet.has(m.id));
  const { routable: routableModels, incompatible: incompatibleModels } = partitionRoutableModels(
    activeModels,
    orchestrator,
  );
  const leadModel = getModelById(config.leadModelId);
  const leadFallbacks = selectLeadFallbacks(routableModels, leadModel, orchestrator);

  const routing: FamilyRoutingAssignment[] = governanceData.taskFamilies.map((family) => {
    const row = selectModelsForFamily(family.id, routableModels);
    if (!row.primary && activeModels.length > 0) {
      return { ...row, degradationNote: `Aucun modèle routable sur ${orchestrator.shortName}` };
    }
    return row;
  });
  const crossReview = computeCrossReviewMatrix(routableModels, orchestrator);
  const alerts = analyzeBlindSpots(config, orchestrator, activeModels, leadModel, {
    routableModels,
    incompatibleModels,
    weakAuditorProducers: crossReview.humanReviewProducers
      .filter((p) => p.reason === 'weak-auditor')
      .map((p) => ({ producerHarness: p.producerHarness, bestCandidate: p.bestCandidate })),
  });
  if (cmd.warnings.length > 0) {
    alerts.push({
      id: 'done-cmd-invalid',
      severity: 'warning',
      code: 'DONE_CMD_INVALID',
      title: 'Commande Done Checks remplacée par la commande par défaut',
      detail: cmd.warnings.join(' '),
      remediation: `Saisissez une commande sur une seule ligne, ≤ ${MAX_DONE_CHECKS_CMD_LENGTH} caractères, sans triple backtick ni caractère de contrôle.`,
    });
  }

  const compact = config.density === 'token-golf';
  const large = config.projectScale === 'large';
  const tool = toolTexts(orchestrator);
  const chantierLeads = hasChantierLeads(orchestrator);
  const scaledTemplates = large
    ? { ...governanceData.contractTemplates, ...LARGE_GUIDE_TEMPLATES }
    : governanceData.contractTemplates;
  const templates = tool ? standaloneTemplates(scaledTemplates, tool, large) : scaledTemplates;
  // Outil seul : la relecture en session neuve exige toujours un accord.
  const reviewApproval = tool !== null || config.requireExplicitReviewApproval;
  const leadNotice = large ? largeLeadNotice(orchestrator) : orchestrator.injectionRules.leadOnlyNotice;
  const native = (text: string) => (large ? largeOrchestratorText(orchestrator, text) : text);
  const fx = (effort: string) => (compact ? formatShortEffort(effort) : effort);
  const modelLines = [
    large && chantierLeads ? chantierLeadModelLine(orchestrator, leadModel, config.singleLeadStrict) : null,
    passedNamesLine(orchestrator, routableModels),
  ].flatMap((line) => (line ? [`- ${line}`] : []));

  const sections: string[] = [];

  // Title & Lead-only directive (aucune date en tête : préserve le cache préfixe)
  if (compact) {
    const title = tool ? 'Guide de délégation' : 'Agent Selection Guide';
    sections.push(`# ${title} — ${orchestrator.shortName}\n> ${leadNotice}`);
  } else {
    sections.push(
      [
        `# ${tool ? 'Guide du Lead et de ses sous-agents' : "Guide d'Orchestration Multi-Agents"} — ${orchestrator.name}`,
        `> **Portée :** ${leadNotice}`,
        `> **Cible :** ${toInlineCode(native(orchestrator.targetFile.pathHint))} · ${
          large
            ? `**Gros chantier :** ${toInlineCode(CHANTIER_PATH)}`
            : `**SOP ${tool ? 'sous-agents' : 'Workers'} :** ${toInlineCode(orchestrator.sopFile)}`
        }`,
      ].join('\n'),
    );
  }

  // Bloc 1: Lead & Règles
  const leadIdText = leadModel
    ? modelLabel(leadModel, orchestrator, compact)
    : sanitizeInlineLabel(config.leadModelId) || 'Lead inconnu';
  const leadIdCode = `${toInlineCode(leadIdText)}${unusableLeadNote(orchestrator, leadModel)}`;
  const leadEffortShort = fx(config.leadEffort);
  const fallbackListText =
    leadFallbacks.length > 0
      ? leadFallbacks
          .map((m) => `${modelLabel(m, orchestrator, compact)} (${fx(getRecommendedEffort(m, 'lead'))})`)
          .join(' -> ')
      : 'aucun repli actif';

  const forbidden = describeForbiddenLeadHarnesses(orchestrator);
  const forbiddenClause = forbidden && large ? `${forbidden} — vaut aussi pour les leads de chantier` : forbidden;

  if (compact) {
    const leadLines: string[] = ['## Lead & règles'];
    const levels = chantierLeads
      ? `Un seul niveau de leads de chantier (\`${CHANTIER_PATH}\`)`
      : `Chantiers menés l’un après l’autre (\`${CHANTIER_PATH}\`)`;
    const simpleHeader = config.singleLeadStrict
      ? `- **Lead unique (#1) :** ${leadIdCode} (${leadEffortShort}) — jamais délégué${tool ? '' : ' (0 sous-orchestrateur A2A)'}.`
      : `- **Lead (#1) :** ${leadIdCode} (${leadEffortShort}). Repli : ${fallbackListText}.`;
    const leadTitle = chantierLeads ? 'Lead global' : 'Lead';
    const largeHeader = config.singleLeadStrict
      ? `- **${leadTitle} unique (#1) :** ${leadIdCode} (${leadEffortShort}) — rôle jamais délégué ni doublé. ${levels}.`
      : `- **${leadTitle} (#1) :** ${leadIdCode} (${leadEffortShort}). Repli : ${fallbackListText} (un seul ${leadTitle} à la fois). ${levels}.`;
    const leadHeader = large ? largeHeader : simpleHeader;
    leadLines.push(forbiddenClause ? `${leadHeader} ${forbiddenClause}.` : leadHeader);
    leadLines.push(...modelLines);

    leadLines.push(
      `- ${
        config.singleLeadStrict
          ? boldLabel(templates.handoff.compactSingleLead)
          : boldLabel(templates.handoff.compactFallbackAllowed, { fallbacks: fallbackListText })
      }`,
    );
    if (tool) {
      const split = large
        ? `découper en lots ou chantiers (\`${CHANTIER_PATH}\`), lots`
        : 'petit changement ou petit projet : le faire soi-même, sans déléguer. Sinon, découper en lots';
      leadLines.push(
        `- **Délégation :** ${split} confiés à des sous-agents ; vérifier diffs + sorties brutes, arbitrer. Non classifié -> bloquer/signaler.`,
        `- **Modèle d’un sous-agent :** ${tool.subagentModel(routableModels)}`,
      );
    } else {
      leadLines.push(
        large
          ? `- ${LARGE_GUIDE_TEMPLATES.delegation.compact}`
          : '- **Délégation :** découper, vérifier diffs + sorties brutes, arbitrer ; respecter modèle/effort. Non classifié -> bloquer/signaler.',
      );
    }
    if (config.includeUpstreamFlow) {
      leadLines.push(`- ${boldLabel(templates.upstreamFlow.compact)}`);
    }
    if (config.includeCrossReview && reviewApproval) {
      leadLines.push(`- ${boldLabel(templates.crossReview.approvalGateCompact)}`);
    }
    sections.push(leadLines.join('\n'));
  } else {
    const leadLines: string[] = [tool ? '## 1. Lead & délégation' : '## 1. Souveraineté Lead & Règles d’Orchestration'];
    const relay = config.singleLeadStrict
      ? ' — **Lead unique**, rôle jamais délégué.'
      : ` — repli autorisé vers ${fallbackListText}.`;
    leadLines.push(
      `- **${large && chantierLeads ? 'Lead global' : 'Lead principal'} :** ${leadIdCode} (effort ${toInlineCode(leadEffortShort)})${relay}`,
    );
    if (large) {
      leadLines.push(
        chantierLeads
          ? `- **Leads de chantier :** un seul Lead global et exactement un niveau sous lui (Lead → Lead de chantier → ${tool ? 'sous-agents' : 'Workers'}) ; dimensionnement, briefs et déroulé dans \`${CHANTIER_PATH}\`.`
          : `- **Chantiers :** menés l’un après l’autre par le Lead, qui confie directement les lots à ses sous-agents ; dimensionnement, briefs et déroulé dans \`${CHANTIER_PATH}\`.`,
      );
    }
    if (forbiddenClause) {
      leadLines.push(`- **Restriction ${orchestrator.shortName} :** ${forbiddenClause}.`);
    }
    leadLines.push(...modelLines);
    leadLines.push(
      `- ${
        config.singleLeadStrict
          ? templates.handoff.documentedSingleLead
          : fillTemplate(templates.handoff.documentedFallbackAllowed, { fallbacks: fallbackListText })
      }`,
    );
    leadLines.push(
      large
        ? `- ${LARGE_GUIDE_TEMPLATES.delegation.documented}`
        : `- **Périmètre & Délégation :** ${tool ? 'petit changement ou petit projet : le faire soi-même, sans déléguer. Sinon, découper' : 'découper'} en lots atomiques indépendants, appliquer strictement les *Non-Goals*, vérifier les diffs et sorties brutes, bloquer/signaler toute tâche non classifiée ou action destructive.`,
    );
    if (tool) leadLines.push(`- **Modèle d’un sous-agent :** ${tool.subagentModel(routableModels)}`);
    if (config.includeCrossReview && reviewApproval) {
      leadLines.push(`- ${templates.crossReview.approvalGateDocumented}`);
    }
    sections.push(leadLines.join('\n'));

    if (config.includeUpstreamFlow) {
      sections.push(`## 2. Flux amont (Brainstorming & Prompt Building)\n${templates.upstreamFlow.documented}`);
    }
  }

  // Bloc 3: Matrice de routage (5 familles pérennes + Auditeurs)
  const matrixHeading = compact
    ? '## Matrice'
    : `## ${config.includeUpstreamFlow ? '3' : '2'}. Matrice de routage (Familles pérennes)`;
  const matrixRows: string[] = [
    matrixHeading,
    `| Famille & Tâches | ${tool?.matrixColumn ?? 'Principal (effort)'} | Repli |`,
    '|---|---|---|',
  ];
  const row3 = (a: string, b: string, c: string) => `| ${cell(a)} | ${cell(b)} | ${cell(c)} |`;
  const codeLabel = (m: ModelSpec) => toInlineCode(modelLabel(m, orchestrator, compact));

  for (const row of routing) {
    const primaryCell = row.primary
      ? `${codeLabel(row.primary)} (${fx(row.primaryEffort)})${row.massiveContext ? ` · **>250K :** ${codeLabel(row.massiveContext.model)} (${fx(row.massiveContext.effort)})` : ''}${row.degraded ? ` ⚠️ ${row.degradationNote}` : ''}`
      : `⚠️ ${row.degradationNote ?? 'Aucun modèle actif'}`;
    const fallbackCell =
      row.fallbacks.length > 0
        ? row.fallbacks
            .map(
              (fb) =>
                `${modelLabel(fb, orchestrator, compact)} (${formatShortEffort(getRecommendedEffort(fb, row.familyId))})`,
            )
            .join(' / ')
        : '—';
    const labelCell = compact
      ? `**${row.familyLabel}** · ${row.tasksText}`
      : `**${row.familyLabel}** — ${governanceData.taskFamilies.find((f) => f.id === row.familyId)?.typicalTasks ?? row.tasksText}`;
    matrixRows.push(row3(labelCell, primaryCell, fallbackCell));
  }

  if (config.includeCrossReview && tool) {
    const reviewer = crossReview.sameToolReviewer;
    matrixRows.push(
      row3(
        '**Relecture** · Session neuve (**accord utilisateur requis**)',
        reviewer
          ? `${codeLabel(reviewer.model)} (${fx(reviewer.effort)}) · ${tool.reviewShort} · moins indépendante`
          : `⚠️ Aucun modèle actif ≥ ${governanceData.rolePreferences.minAuditorScore}/5 en relecture`,
        'CI + relecture humaine',
      ),
      row3(
        '**PR critique** · Sécu/Auth/Paiement/Concurrence',
        'Relecture humaine + SAST/CI obligatoires',
        'Relecture en session neuve en complément (accord requis)',
      ),
    );
  } else if (config.includeCrossReview) {
    const reviewTitle = config.requireExplicitReviewApproval
      ? '**Auditeurs** · Revue croisée (**accord utilisateur requis**)'
      : '**Auditeurs** · Revue croisée (harnais ≠ auteur)';
    const humanReviewText = crossReview.humanReviewProducers
      .map((p) => `${p.producerHarness}->revue humaine + CI`)
      .join(' · ');
    if (crossReview.possible) {
      const mappingText = [
        ...crossReview.pairs.map(
          (p) => `${p.producerLabel}->${codeLabel(p.auditor)}(${formatShortEffort(p.auditorEffort)})`,
        ),
        ...(humanReviewText ? [humanReviewText] : []),
      ].join(' · ');
      const fallbackAuditors = Array.from(
        new Set(
          crossReview.pairs
            .map((p) => (p.fallbackAuditor ? modelLabel(p.fallbackAuditor, orchestrator, compact) : null))
            .filter((s): s is string => s !== null),
        ),
      );
      matrixRows.push(
        row3(
          reviewTitle,
          `Harnais ≠ : ${mappingText}`,
          fallbackAuditors.length > 0 ? fallbackAuditors.join(' / ') : 'Revue humaine + CI',
        ),
      );
    } else if (crossReview.humanReviewProducers.length > 0) {
      matrixRows.push(
        row3(
          reviewTitle,
          `⚠️ Aucun auditeur ≥ ${governanceData.rolePreferences.minAuditorScore}/5 d'un autre harnais`,
          'Revue humaine + SAST/CI',
        ),
      );
    } else {
      matrixRows.push(
        row3(reviewTitle, '⚠️ Revue inter-harnais impossible (1 harnais actif)', 'Revue humaine + SAST/CI'),
      );
    }

    // PR critique (Rapport 02 §3.3), explicite dans les deux densités
    const criticalTitle = '**PR critique** · Sécu/Auth/Paiement/Concurrence';
    if (crossReview.criticalPrAuditor) {
      const overridesText = crossReview.criticalPrOverrides
        .map((o) =>
          o.humanReviewOnly
            ? `${o.producerHarness}->revue humaine + SAST`
            : `${o.producerHarness}->${o.reviewers.length > 1 ? 'double avis ' : ''}${o.reviewers
                .map((r) => `${codeLabel(r.model)}(${formatShortEffort(r.effort)})`)
                .join(' + ')}`,
        )
        .join(' · ');
      matrixRows.push(
        row3(
          criticalTitle,
          `${codeLabel(crossReview.criticalPrAuditor)} (${fx(crossReview.criticalPrEffort ?? crossReview.criticalPrAuditor.defaultEffort)}) + SAST`,
          overridesText ? `Même harnais : ${overridesText}` : 'SAST + revue humaine si doute',
        ),
      );
    } else {
      matrixRows.push(row3(criticalTitle, '⚠️ Aucun auditeur IA éligible', 'Revue humaine + SAST/CI'));
    }
  }

  sections.push(matrixRows.join('\n'));

  // Bloc 4 (Documented) / Integrated in Contrat (Compact): Selective Model Limits
  const limitModels = config.selectiveLimitsOnly ? routableModels : [...MODELS];
  const limitOf = (m: ModelSpec) => {
    const limit = passedLimit(m, orchestrator);
    return large ? largeModelLimit(limit) : limit;
  };

  if (!compact) {
    const secNum = config.includeUpstreamFlow ? 4 : 3;
    const limitLines: string[] = [
      `## ${secNum}. Contraintes sélectives des modèles actifs`,
      ...(limitModels.length > 0
        ? limitModels.map((m) => `- **${toInlineCode(modelLabel(m, orchestrator))} :** ${limitOf(m)}.`)
        : ['- Aucun modèle actif routable.']),
    ];
    sections.push(limitLines.join('\n'));
  }

  // Bloc 5: Contrat d'exécution
  const doneCmd = config.customDoneChecksCmd;
  const reviewCmd = orchestrator.nativeReview.command;

  if (compact) {
    const contractLines: string[] = ['## Contrat'];
    let idx = 1;
    contractLines.push(
      `${idx++}. **Preuves :** ${fillTemplate(templates.doneChecks.compact, { cmd: doneCmd }).replace(/^Preuves :\s*/, '')}`,
    );
    if (config.includeCrossReview) {
      const gateTag = reviewApproval ? ' (accord requis)' : '';
      contractLines.push(
        `${idx++}. **${tool ? 'Relecture' : 'Revue'}${gateTag} :** ${fillTemplate(templates.crossReview.compact, { reviewCmd }).replace(/^(Revue croisée|Relecture) :\s*/, '')}`,
      );
    }
    if (limitModels.length > 0) {
      const condensedLimits = limitModels.map(limitOf).join(' · ');
      contractLines.push(`${idx++}. **Limites :** ${condensedLimits}.`);
    }
    if (config.includeWorktreeIsolation || config.includeRetryLadder) {
      const parts: string[] = [];
      if (config.includeWorktreeIsolation) {
        parts.push(templates.isolation.compact.replace(/^Isolation :\s*/, ''));
      }
      if (config.includeRetryLadder) {
        parts.push(templates.retryLadder.compact);
      }
      const retryLabel = config.includeWorktreeIsolation ? 'Isolation & Retry' : 'Retry';
      const largeLabel = config.includeRetryLadder ? retryLabel : 'Isolation';
      contractLines.push(`${idx++}. **${large ? largeLabel : 'Isolation & Retry'} :** ${parts.join(' ')}`);
    }
    // Orchestrator native hint
    contractLines.push(
      `${idx}. **${orchestrator.shortName} :** cible ${toInlineCode(orchestrator.targetFile.fileName)} · primitives ${orchestrator.nativePrimitives
        .slice(0, 3)
        .map(native)
        .map(toInlineCode)
        .join(', ')}.`,
    );
    sections.push(contractLines.join('\n'));
  } else {
    const secNum = config.includeUpstreamFlow ? 5 : 4;
    const contractLines: string[] = [`## ${secNum}. Contrat d'exécution & Garde-fous (${orchestrator.shortName})`];
    contractLines.push(
      `### Done Checks (zéro auto-certification)\n${fillTemplate(templates.doneChecks.documented, { cmd: doneCmd })}`,
    );

    if (config.includeWorktreeIsolation) {
      contractLines.push(
        `### Isolation Worktree (${orchestrator.worktreeSupport.pathPattern})\n${templates.isolation.documented}\n- *Spécificité ${orchestrator.shortName} :* ${orchestrator.worktreeSupport.summary}`,
      );
    }
    if (config.includeRetryLadder) {
      contractLines.push(`### Échelle de Retry & Escalade\n${templates.retryLadder.documented}`);
    }
    if (config.includeCrossReview) {
      const heading = tool ? 'Relecture par une session neuve' : `Revue aveugle inter-harnais (${reviewCmd})`;
      contractLines.push(
        `### ${heading}\n${fillTemplate(templates.crossReview.documented, { reviewCmd })}${
          reviewApproval
            ? `\n- ${templates.crossReview.approvalGateDocumented}`
            : ''
        }`,
      );
    }
    contractLines.push(
      [
        `### Adaptation native ${orchestrator.shortName}`,
        `- **Injection :** ${native(orchestrator.injectionRules.mechanism)}`,
        `- **Primitives natives :** ${orchestrator.nativePrimitives.map(native).map(toInlineCode).join(', ')}`,
        `- **Points de vigilance :** ${orchestrator.peculiarities.slice(0, 2).join(' ')}`,
      ].join('\n'),
    );
    sections.push(contractLines.join('\n\n'));
  }

  // Bloc 6: Registre auto-généré en queue (préserve 100% du cache préfixe).
  // La date SSOT y figure (titre « Actifs ») ; sans ce bloc, le mode documenté la place en pied.
  if (config.includeAutoModelsBlock) {
    sections.push(buildAutoModelsBlock(routableModels, orchestrator, compact));
  } else if (!compact) {
    sections.push(`*Données SSOT : ${latestDataDate()}*`);
  }

  const markdown = `${sections.join('\n\n')}\n`;
  const metrics = computeDocumentMetrics(markdown, config.density, orchestrator);

  return {
    markdown,
    fileName: orchestrator.targetFile.fileName,
    orchestrator,
    activeModels,
    routableModels,
    incompatibleModels,
    leadModel,
    leadFallbacks,
    routing,
    crossReview,
    alerts,
    metrics,
    configWarnings,
  };
}

// ---------------------------------------------------------------------------
// Normalisation de config (M-10, M-11)
// ---------------------------------------------------------------------------

export interface NormalizedConfigResult {
  config: GeneratorConfig;
  /** Avertissements en français, lisibles par l'utilisateur. */
  warnings: string[];
}

function quote(raw: string): string {
  return `« ${sanitizeInlineLabel(raw) || '(vide)'} »`;
}

/**
 * Lead par défaut explicite : premier `rankLeadCandidates` parmi les modèles cochés
 * (routable, harnais bloqués exclus, harnais déconseillés rétrogradés).
 */
function pickDefaultLead(enabled: readonly ModelSpec[], orchestrator: Orchestrator): ModelSpec {
  const best = rankLeadCandidates(enabled, orchestrator)[0];
  if (best) return best;
  const preferred = governanceData.rolePreferences.lead
    .map((id) => getModelById(id))
    .find((m): m is ModelSpec => m !== undefined);
  return preferred ?? rankModelsForRole('lead', MODELS)[0]!;
}

/**
 * Valide et normalise une config non fiable (`#config=`, import JSON).
 * Lève une erreur (ZodError) si la structure est invalide ; sinon corrige et signale :
 * modèles inconnus ou en double, orchestrateur / Lead inconnus, commande Done Checks.
 * Version : `1.1` si `projectContext` est présent, `1.0` sinon.
 */
export function normalizeConfig(raw: unknown): NormalizedConfigResult {
  const parsed = GeneratorConfigSchema.parse(raw);
  const warnings: string[] = [];

  // Harnais en double
  const harnesses = Array.from(new Set(parsed.enabledHarnesses));
  if (harnesses.length !== parsed.enabledHarnesses.length) {
    warnings.push('Harnais en double retirés de la configuration.');
  }

  // Modèles inconnus / en double
  const seen = new Set<string>();
  const enabledModelIds: string[] = [];
  const unknownIds: string[] = [];
  const duplicateIds: string[] = [];
  for (const id of parsed.enabledModelIds) {
    if (!getModelById(id)) {
      unknownIds.push(id);
    } else if (seen.has(id)) {
      duplicateIds.push(id);
    } else {
      seen.add(id);
      enabledModelIds.push(id);
    }
  }
  if (unknownIds.length > 0) {
    warnings.push(
      `Modèle(s) inconnu(s) retiré(s) : ${unknownIds.slice(0, 10).map(quote).join(', ')}${unknownIds.length > 10 ? ` (+${unknownIds.length - 10})` : ''}.`,
    );
  }
  if (duplicateIds.length > 0) {
    warnings.push(`Modèle(s) en double retiré(s) : ${Array.from(new Set(duplicateIds)).map(quote).join(', ')}.`);
  }

  // Orchestrateur ou outil seul
  let orchestrator = getTargetById(parsed.orchestratorId);
  if (!orchestrator) {
    orchestrator = ORCHESTRATORS[0]!;
    warnings.push(
      `Orchestrateur inconnu ${quote(parsed.orchestratorId)} : remplacé par « ${orchestrator.id} » (${orchestrator.name}).`,
    );
  }

  // Lead
  let leadModelId = parsed.leadModelId;
  let leadEffort = parsed.leadEffort;
  if (!getModelById(leadModelId)) {
    const enabledModels = enabledModelIds.map((id) => getModelById(id)!);
    const lead = pickDefaultLead(enabledModels, orchestrator);
    warnings.push(`Modèle Lead inconnu ${quote(parsed.leadModelId)} : remplacé par « ${lead.id} ».`);
    leadModelId = lead.id;
    if (!lead.supportedEfforts.includes(leadEffort)) {
      warnings.push(
        `Effort Lead « ${leadEffort} » non supporté par ${lead.id} : remplacé par « ${lead.defaultEffort} ».`,
      );
      leadEffort = lead.defaultEffort;
    }
  }

  // Commande Done Checks
  const cmd = sanitizeDoneChecksCmd(parsed.customDoneChecksCmd);
  warnings.push(...cmd.warnings);

  const { projectContext, ...rest } = parsed;
  const config: GeneratorConfig = {
    ...rest,
    version: projectContext ? '1.1' : '1.0',
    orchestratorId: orchestrator.id,
    enabledHarnesses: harnesses,
    enabledModelIds,
    leadModelId,
    leadEffort,
    customDoneChecksCmd: cmd.value,
    ...(projectContext ? { projectContext } : {}),
  };
  return { config, warnings };
}

export function serializeConfig(config: GeneratorConfig): string {
  const validated = GeneratorConfigSchema.parse(config);
  return `${JSON.stringify(validated, null, 2)}\n`;
}

/** Import JSON : normalise et renvoie aussi les avertissements. Lève si JSON ou structure invalide. */
export function parseConfigJsonWithWarnings(rawJson: string): NormalizedConfigResult {
  const parsed: unknown = JSON.parse(rawJson);
  return normalizeConfig(parsed);
}

export function parseConfigJson(rawJson: string): GeneratorConfig {
  return parseConfigJsonWithWarnings(rawJson).config;
}
