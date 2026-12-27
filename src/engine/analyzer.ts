import { cardHref } from '../cardLink';
import { ofName } from './chantierGuide';
import { MODELS, governanceData } from '../data/ssot';
import type {
  DensityMode,
  EffortLevel,
  GeneratorConfig,
  HarnessId,
  ModelHarnessBug,
  ModelSpec,
  Orchestrator,
} from '../types/schema';
import {
  formatScore,
  getEffectiveHarness,
  getRecommendedEffort,
  handlesMassiveContext,
  isUnmeasured,
  isWeakLead,
  needsPlanCheck,
  rankLeadCandidates,
  CHECK_PLAN_LEAD_SCORE,
} from './ranking';

export type HealthLevel = 'green' | 'amber' | 'red';

export interface DocumentMetrics {
  lineCount: number;
  charCount: number;
  byteSize: number;
  estimatedTokensO200k: number;
  estimatedTokensClaude: number;
  healthLevel: HealthLevel;
  healthLabel: string;
  healthReason: string;
  healthPercent: number;
}

export interface BlindSpotAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  code: string;
  title: string;
  detail: string;
  remediation: string;
  issueRef?: string;
  /** Effort Lead de repli, appliqué par un bouton du Configurateur. */
  fallbackEffort?: EffortLevel;
  /** Fiches des modèles concernés (absent pour les modèles sans fiche). */
  cardLinks?: readonly { modelId: string; href: string }[];
}

/**
 * Profil de mesure : densité du guide Lead (`token-golf` / `documented`), SOP Workers
 * (`AGENTS.md` / `CLAUDE.md`), gabarit `HANDOFF.md` ou document « Gros chantier » (`docs/*.md`),
 * lu à la demande et donc mesuré avec les seuils documentés.
 */
export type MetricsProfile = DensityMode | 'sop' | 'handoff' | 'chantier';

interface LineOrTokenLimits {
  greenMax: number;
  amberMax: number;
}

interface ByteCap {
  limit: number;
  label: string;
}

function formatKo(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} Ko`;
}

function resolveProfileLimits(
  profile: MetricsProfile,
  orchestrator: Orchestrator,
): {
  lines: LineOrTokenLimits;
  tokens: LineOrTokenLimits;
  hardLines: { limit: number; label: string } | null;
  hardBytes: ByteCap;
  warnBytes: ByteCap | null;
  targetLabel: string;
} {
  const t = governanceData.healthThresholds;
  if (profile === 'sop' || profile === 'handoff') {
    // SOP / HANDOFF lus par les CLIs natifs : cible ≤ sopLinesRecommended, plafond dur Codex 32 KiB,
    // et plafond cumulé Antigravity (24 Ko) en vigilance.
    return {
      lines: { greenMax: t.sopLinesRecommended, amberMax: t.documentedLines.amberMax },
      tokens: t.documentedTokens,
      hardLines: null,
      hardBytes: {
        limit: t.codexMaxBytes,
        label: `plafond dur Codex CLI ${(t.codexMaxBytes / 1024).toFixed(0)} KiB (project_doc_max_bytes)`,
      },
      warnBytes: {
        limit: t.antigravityMaxBytes,
        label: `plafond cumulé Antigravity ${(t.antigravityMaxBytes / 1000).toFixed(0)} Ko`,
      },
      targetLabel: profile === 'sop' ? 'SOP Workers' : 'HANDOFF.md',
    };
  }

  if (profile === 'chantier') {
    return {
      lines: t.documentedLines,
      tokens: t.documentedTokens,
      hardLines: null,
      hardBytes: {
        limit: t.portableMaxBytes,
        label: `plafond portable ${(t.portableMaxBytes / 1024).toFixed(0)} Ko`,
      },
      warnBytes: null,
      targetLabel: 'Document Gros chantier',
    };
  }

  const compact = profile === 'token-golf';
  const target = orchestrator.targetFile;
  const hardBytes: ByteCap =
    target.maxBytes !== null
      ? { limit: target.maxBytes, label: `plafond ${target.fileName} (${orchestrator.shortName})` }
      : {
          limit: t.portableMaxBytes,
          label: `plafond portable ${(t.portableMaxBytes / 1024).toFixed(0)} Ko (règle Antigravity)`,
        };
  return {
    lines: compact ? t.orchestratorLines : t.documentedLines,
    tokens: compact ? t.orchestratorTokens : t.documentedTokens,
    hardLines:
      target.maxLines !== null
        ? { limit: target.maxLines, label: `plafond ${target.fileName} (${orchestrator.shortName})` }
        : null,
    hardBytes,
    // Sans plafond propre à l'orchestrateur, le plafond portable est déjà le plafond dur.
    warnBytes:
      target.maxBytes !== null && target.maxBytes > t.portableMaxBytes
        ? { limit: t.portableMaxBytes, label: `plafond portable ${(t.portableMaxBytes / 1024).toFixed(0)} Ko` }
        : null,
    targetLabel: compact ? 'Guide Lead (Token-Golf)' : 'Guide Lead (Documenté)',
  };
}

export function computeDocumentMetrics(
  markdown: string,
  profile: MetricsProfile,
  orchestrator: Orchestrator,
): DocumentMetrics {
  const trimmed = markdown.trim();
  const lineCount = trimmed ? trimmed.split('\n').length : 0;
  const charCount = markdown.length;
  const byteSize = new TextEncoder().encode(markdown).length;

  // Calibrated against Report 04 benchmark: 3334 chars ≈ 953 tok o200k (3.5 chars/tok), Claude 5.5 +35%
  const estimatedTokensO200k = Math.ceil(charCount / 3.5);
  const estimatedTokensClaude = Math.ceil(
    estimatedTokensO200k * governanceData.healthThresholds.claudeTokenizerFactor,
  );

  const limits = resolveProfileLimits(profile, orchestrator);
  const lineLimits = limits.lines;
  const tokenLimits = limits.tokens;

  const redReasons: string[] = [];
  if (byteSize > limits.hardBytes.limit) {
    redReasons.push(`taille ${formatKo(byteSize)} > ${limits.hardBytes.label} (${formatKo(limits.hardBytes.limit)})`);
  }
  if (limits.hardLines && lineCount > limits.hardLines.limit) {
    redReasons.push(`${lineCount} lignes > ${limits.hardLines.label} (${limits.hardLines.limit} l.)`);
  }
  if (lineCount > lineLimits.amberMax) {
    redReasons.push(`${lineCount} lignes > seuil critique ${lineLimits.amberMax}`);
  }
  if (estimatedTokensO200k > tokenLimits.amberMax) {
    redReasons.push(`~${estimatedTokensO200k} tok > ${tokenLimits.amberMax} tok`);
  }

  const amberReasons: string[] = [];
  if (limits.warnBytes && byteSize > limits.warnBytes.limit) {
    amberReasons.push(`taille ${formatKo(byteSize)} > ${limits.warnBytes.label}`);
  }
  if (lineCount > lineLimits.greenMax) {
    amberReasons.push(`${lineCount} lignes > cible ${lineLimits.greenMax}`);
  }
  if (estimatedTokensO200k > tokenLimits.greenMax) {
    amberReasons.push(`~${estimatedTokensO200k} tok > cible ${tokenLimits.greenMax}`);
  }

  let healthLevel: HealthLevel = 'green';
  let healthLabel = 'Optimal · Anti-Context Rot';
  let healthReason = `${limits.targetLabel} dans la cible Rapport 04 (≤ ${lineLimits.greenMax} l., ≤ ${tokenLimits.greenMax} tok o200k, ${formatKo(byteSize)} ≤ ${limits.hardBytes.label}).`;

  if (redReasons.length > 0) {
    healthLevel = 'red';
    healthLabel = 'Risque Context Rot / Troncature';
    healthReason = `${limits.targetLabel} — dépassement des seuils Rapport 04 : ${redReasons.join(' · ')}.`;
  } else if (amberReasons.length > 0) {
    healthLevel = 'amber';
    healthLabel = 'Vigilance · Densité élevée';
    healthReason = `${limits.targetLabel} proche du plafond recommandé : ${amberReasons.join(' · ')} (seuil critique ${lineLimits.amberMax} l. / ${tokenLimits.amberMax} tok o200k).`;
  }

  // Compute gauge fill percentage relative to amberMax (and hard caps)
  const ratios = [
    lineCount / lineLimits.amberMax,
    estimatedTokensO200k / tokenLimits.amberMax,
    byteSize / limits.hardBytes.limit,
  ];
  if (limits.hardLines) ratios.push(lineCount / limits.hardLines.limit);
  const healthPercent = Math.min(100, Math.round(Math.max(...ratios) * 100));

  return {
    lineCount,
    charCount,
    byteSize,
    estimatedTokensO200k,
    estimatedTokensClaude,
    healthLevel,
    healthLabel,
    healthReason,
    healthPercent,
  };
}

/** Producteur pour lequel seul un auditeur sous `rolePreferences.minAuditorScore` existe. */
export interface WeakAuditorProducer {
  producerHarness: HarnessId;
  bestCandidate: ModelSpec | null;
}

/** Contexte de routage calculé par le compilateur (facultatif, rétrocompatible). */
export interface BlindSpotContext {
  /** Modèles cochés exécutables sur l'orchestrateur (défaut : tous les modèles actifs). */
  routableModels?: readonly ModelSpec[];
  /** Modèles cochés écartés car aucun harnais compatible n'est supporté par l'orchestrateur. */
  incompatibleModels?: readonly ModelSpec[];
  /** Producteurs sans auditeur IA assez fort (-> revue humaine + CI). */
  weakAuditorProducers?: readonly WeakAuditorProducer[];
}

function extractIssueNumbers(ref: string | undefined): Set<string> {
  return new Set(ref ? Array.from(ref.matchAll(/#(\d+)/g), (m) => m[1]!) : []);
}

/**
 * Remédiation d'un Lead interdit, dérivée des métadonnées : modèles actifs routables hors harnais
 * interdits en Lead (`rankLeadCandidates` : bloqués exclus, déconseillés rétrogradés), harnais autorisés, et contournement
 * des `knownPitfalls` partageant la même issue.
 */
function buildForbiddenLeadRemediation(
  orchestrator: Orchestrator,
  forbidden: Orchestrator['forbiddenLeadHarnesses'][number],
  routableModels: readonly ModelSpec[],
  leadModel: ModelSpec,
): string {
  const forbiddenHarnesses = new Set(orchestrator.forbiddenLeadHarnesses.map((f) => f.harness));
  // Même règle que les replis Lead : harnais bloqués exclus, déconseillés rétrogradés ;
  // le harnais fautif du Lead courant est en plus exclu.
  const alternatives = rankLeadCandidates(
    routableModels.filter(
      (m) => m.id !== leadModel.id && getEffectiveHarness(m, orchestrator) !== forbidden.harness,
    ),
    orchestrator,
  ).slice(0, 2);
  const allowedHarnesses = orchestrator.supportedHarnesses.filter((h) => !forbiddenHarnesses.has(h));

  const parts: string[] = [];
  if (alternatives.length > 0) {
    const list = alternatives
      .map((m) => `${m.id} (${getRecommendedEffort(m, 'lead')}, ${getEffectiveHarness(m, orchestrator)})`)
      .join(' ou ');
    parts.push(`Basculer le Lead sur ${list}.`);
  } else {
    parts.push(
      `Activer un Lead sur un harnais autorisé par ${orchestrator.shortName} : ${allowedHarnesses.join(', ')}.`,
    );
  }

  const issueNumbers = extractIssueNumbers(forbidden.issueRef);
  const pitfall = orchestrator.knownPitfalls.find((p) => {
    const nums = extractIssueNumbers(p.issueRef);
    return Array.from(nums).some((n) => issueNumbers.has(n));
  });
  if (pitfall) {
    parts.push(`Contournement documenté : ${pitfall.workaround}`);
  }
  return parts.join(' ');
}

/**
 * Remédiation d'un Lead sous-dimensionné : meilleurs Leads non sous-dimensionnés (`isWeakLead`) parmi les modèles actifs
 * routables, sinon parmi le catalogue routable sur l'orchestrateur (`rankLeadCandidates` :
 * harnais bloqués exclus, déconseillés rétrogradés).
 */
function buildWeakLeadRemediation(
  orchestrator: Orchestrator,
  routableModels: readonly ModelSpec[],
  leadModel: ModelSpec,
): string {
  const stronger = (models: readonly ModelSpec[]) =>
    rankLeadCandidates(
      models.filter((m) => m.id !== leadModel.id && !isWeakLead(m)),
      orchestrator,
    ).slice(0, 3);
  const active = stronger(routableModels);
  const picks = active.length > 0 ? active : stronger(MODELS);
  if (picks.length === 0) {
    return `Choisissez un Lead mieux noté en orchestration parmi les harnais supportés par ${orchestrator.shortName}.`;
  }
  const names = picks.map((m) => `${m.id} (${getRecommendedEffort(m, 'lead')})`);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} ou ${names[names.length - 1]}` : names[0];
  return `Privilégiez ${list}${active.length > 0 ? '' : ' (à activer)'}.`;
}

/**
 * Libellé court et sûr pour une valeur libre de la config (entrée non fiable : `#config=`, import JSON) :
 * retire caractères de contrôle, séparateurs de ligne Unicode, caractères bidi/invisibles et backticks,
 * puis tronque à `max` caractères.
 */
export function sanitizeInlineLabel(raw: string, max = 80): string {
  const cleaned = raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF`|*_<>[\]\\]/g, '')
    .trim();
  return cleaned.length > max ? `${cleaned.slice(0, max)}…` : cleaned;
}

const safeLabel = sanitizeInlineLabel;

/** Bug ouvert d'un harnais, avec les modèles cochés qui le partagent. */
interface TrackedBug {
  /** Version la plus sévère ; son texte est celui de la fiche `source`. */
  bug: ModelHarnessBug;
  source: ModelSpec;
  models: ModelSpec[];
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count > 1 ? 's' : ''}`;
}

/** Une alerte de bugs : `models` porte les liens, `tracked` le détail (critiques d'abord). */
function harnessBugAlert(
  id: string,
  title: string,
  tracked: readonly TrackedBug[],
  models: readonly ModelSpec[],
  remediation: string,
): BlindSpotAlert {
  const isCritical = (t: TrackedBug) => t.bug.severity === 'critical';
  const criticalCount = tracked.filter(isCritical).length;
  const detail = [...tracked]
    .sort((a, b) => Number(isCritical(b)) - Number(isCritical(a)))
    .map((t) => {
      const shared =
        t.models.length > 1 ? ` — ${t.models.map((m) => m.id).join(', ')} (texte : fiche ${t.source.id})` : '';
      return `[${isCritical(t) ? 'critique' : t.bug.severity === 'high' ? 'élevé' : 'modéré'}] ${t.bug.ref}${shared}\nSymptôme : ${t.bug.symptom}\nContournement : ${t.bug.workaround}`;
    })
    .join('\n\n');
  const cardLinks = models.filter((m) => m.cardStatus).map((m) => ({ modelId: m.id, href: cardHref(m.id) }));
  return {
    id,
    // Jamais `critical` : cette sévérité bloque les exports derrière une confirmation.
    severity: criticalCount > 0 ? 'warning' : 'info',
    code: 'HARNESS_BUG_OPEN',
    title: criticalCount > 0 ? `${title}, dont ${plural(criticalCount, 'critique')}` : title,
    detail,
    remediation,
    ...(cardLinks.length > 0 ? { cardLinks } : {}),
  };
}

/**
 * Bugs ouverts `critical` / `high` sur le harnais réellement utilisé par chaque modèle
 * (harnais effectif sur l'orchestrateur, et coché) ; à défaut de bug grave, ses bugs `medium`. Une alerte par couple harnais × modèle ;
 * les bugs partagés par plusieurs modèles d'un harnais sont cités une seule fois, dans une
 * alerte commune à ce harnais. Alertes à bug critique d'abord.
 */
function buildHarnessBugAlerts(
  config: GeneratorConfig,
  orchestrator: Orchestrator,
  routableModels: readonly ModelSpec[],
): BlindSpotAlert[] {
  const byHarness = new Map<HarnessId, Map<string, TrackedBug>>();
  for (const model of routableModels) {
    const harness = getEffectiveHarness(model, orchestrator);
    if (!harness || !config.enabledHarnesses.includes(harness)) continue;
    const open = (model.harnessBugs ?? []).filter((b) => b.harness === harness && b.status === 'open');
    const serious = open.filter((b) => b.severity === 'critical' || b.severity === 'high');
    for (const bug of serious.length > 0 ? serious : open.filter((b) => b.severity === 'medium')) {
      const bugs = byHarness.get(harness) ?? new Map<string, TrackedBug>();
      byHarness.set(harness, bugs);
      const tracked = bugs.get(bug.ref);
      if (!tracked) {
        bugs.set(bug.ref, { bug, source: model, models: [model] });
        continue;
      }
      if (!tracked.models.includes(model)) tracked.models.push(model);
      if (bug.severity === 'critical' && tracked.bug.severity !== 'critical') {
        tracked.bug = bug;
        tracked.source = model;
      }
    }
  }

  const alerts: BlindSpotAlert[] = [];
  for (const { id: harness, name } of governanceData.harnesses) {
    const tracked = Array.from(byHarness.get(harness)?.values() ?? []);
    const shared = tracked.filter((t) => t.models.length > 1);
    if (shared.length > 0) {
      const models = routableModels.filter((m) => shared.some((t) => t.models.includes(m)));
      alerts.push(
        harnessBugAlert(
          `harness-bug-${harness}-shared`,
          `${name} : ${plural(shared.length, 'bug')} ${shared.length > 1 ? 'ouverts communs' : 'ouvert commun'} à ${models.length} modèles`,
          shared,
          models,
          `Appliquez les contournements du détail avant de déléguer sur ${name}.`,
        ),
      );
    }
    for (const model of routableModels) {
      const own = tracked.filter((t) => t.models.length === 1 && t.models[0] === model);
      if (own.length === 0) continue;
      const commonCount = shared.filter((t) => t.models.includes(model)).length;
      const common = commonCount > 0 ? ` (hors ${plural(commonCount, 'commun')})` : '';
      alerts.push(
        harnessBugAlert(
          `harness-bug-${harness}-${model.id}`,
          `${name} × ${model.id} : ${plural(own.length, 'bug')} ${own.length > 1 ? 'ouverts' : 'ouvert'}${common}`,
          own,
          [model],
          `Appliquez les contournements du détail avant de confier un lot à ${model.id} sur ${name}.`,
        ),
      );
    }
  }
  return alerts.sort((a, b) => Number(b.severity === 'warning') - Number(a.severity === 'warning'));
}

export function analyzeBlindSpots(
  config: GeneratorConfig,
  orchestrator: Orchestrator,
  activeModels: readonly ModelSpec[],
  leadModel: ModelSpec | undefined,
  context: BlindSpotContext = {},
): BlindSpotAlert[] {
  const alerts: BlindSpotAlert[] = [];

  if (activeModels.length === 0) {
    alerts.push({
      id: 'no-active-models',
      severity: 'critical',
      code: 'NO_MODELS',
      title: 'Aucun modèle actif sélectionné',
      detail: 'La matrice de routage ne peut affecter aucun worker ni aucun Lead.',
      remediation: 'Activez au moins un harnais et un modèle dans le panneau de configuration.',
    });
    return alerts;
  }

  const routableModels = context.routableModels ?? activeModels;
  const incompatibleModels = context.incompatibleModels ?? [];
  const standalone = orchestrator.kind === 'standalone';
  /** Outil seul : ne conseiller que des modèles du catalogue qu'il exécute ; `fallback` s'il n'y en a aucun. */
  const toolRemediation = (suits: (m: ModelSpec) => boolean, general: string, fallback: string) => {
    if (!standalone) return general;
    const ids = MODELS.filter((m) => getEffectiveHarness(m, orchestrator) !== null && suits(m))
      .slice(0, 3)
      .map((m) => m.id);
    return ids.length > 0 ? `Activez ${ids.join(', ')}.` : fallback;
  };

  // 0. Compatibilité modèle × orchestrateur (M-04)
  if (incompatibleModels.length > 0) {
    const names = incompatibleModels
      .map((m) => `${m.id} (${standalone ? m.harness : m.compatibleHarnesses.join('/')})`)
      .join(', ');
    const noneLeft = routableModels.length === 0;
    alerts.push({
      id: 'model-incompatible',
      severity: noneLeft ? 'critical' : 'warning',
      code: 'MODEL_INCOMPATIBLE',
      title: noneLeft
        ? `Aucun modèle actif n'est exécutable sur ${orchestrator.shortName}`
        : `${incompatibleModels.length} modèle(s) écarté(s) : non exécutable(s) sur ${orchestrator.shortName}`,
      detail: standalone
        ? `Ignorés par le guide : ${names}. ${orchestrator.shortName} seul n’exécute que les modèles du harnais ${orchestrator.supportedHarnesses.join(', ')}.`
        : `Écartés du routage (workers, auditeurs, replis Lead) : ${names}. Harnais supportés par ${orchestrator.shortName} : ${orchestrator.supportedHarnesses.join(', ')}.`,
      remediation: standalone
        ? noneLeft
          ? `Cochez au moins un modèle ${ofName(orchestrator.shortName)}, ou choisissez une autre cible.`
          : `Laissez-les cochés (ils sont ignorés), décochez-les, ou choisissez une cible qui les exécute.`
        : noneLeft
          ? `Activez au moins un modèle dont un harnais compatible est supporté par ${orchestrator.shortName}, ou changez d'orchestrateur.`
          : `Décochez ces modèles ou choisissez un orchestrateur qui supporte leur harnais.`,
    });
    if (noneLeft) {
      return alerts;
    }
  }

  // 1. Lead presence & compatibility with orchestrator
  if (!leadModel || !activeModels.some((m) => m.id === leadModel.id)) {
    alerts.push({
      id: 'lead-not-enabled',
      severity: 'critical',
      code: 'LEAD_DISABLED',
      title: 'Modèle Lead absent des modèles actifs',
      detail: `Le Lead configuré (${safeLabel(config.leadModelId)}) n'est pas activé dans les abonnements courants.`,
      remediation: 'Activez le modèle Lead ou choisissez un autre Lead parmi vos modèles cochés.',
    });
  } else {
    // Check forbidden Lead harness rules on orchestrator (harnais effectif s'il est routable)
    const leadHarness = getEffectiveHarness(leadModel, orchestrator) ?? leadModel.harness;
    const forbidden = orchestrator.forbiddenLeadHarnesses.find((f) => f.harness === leadHarness);
    if (forbidden) {
      alerts.push({
        id: `lead-forbidden-${orchestrator.id}-${leadHarness}`,
        severity: forbidden.severity === 'block' ? 'critical' : 'warning',
        code: 'LEAD_INCOMPATIBLE',
        title:
          forbidden.severity === 'block'
            ? `Lead bloqué sur ${orchestrator.shortName} : harnais ${leadHarness}`
            : `Lead déconseillé sur ${orchestrator.shortName} : harnais ${leadHarness}`,
        detail: forbidden.reason,
        remediation: buildForbiddenLeadRemediation(orchestrator, forbidden, routableModels, leadModel),
        issueRef: forbidden.issueRef,
      });
    }

    // Check if lead harness is supported by orchestrator
    if (getEffectiveHarness(leadModel, orchestrator) === null) {
      alerts.push({
        id: 'lead-harness-unsupported',
        severity: 'critical',
        code: 'HARNESS_UNSUPPORTED',
        title: standalone
          ? `Le Lead ${leadModel.id} ne tourne pas dans ${orchestrator.shortName}`
          : `Harnais ${leadModel.harness} non listé nativement sur ${orchestrator.shortName}`,
        detail: standalone
          ? `${leadModel.id} (${leadModel.provider}) n’est pas un modèle ${ofName(orchestrator.shortName)} : le guide ne peut pas l’utiliser tel quel.`
          : `${leadModel.id} (${leadModel.provider}) ne figure pas dans les harnais nativement intégrés de ${orchestrator.name}.`,
        remediation: standalone
          ? `Choisissez un Lead ${ofName(orchestrator.shortName)}, ou une cible qui exécute ce modèle.`
          : `Sélectionnez un Lead sur l'un des harnais supportés par ${orchestrator.shortName} (${orchestrator.supportedHarnesses.join(', ')}).`,
      });
    }

    // Check lead effort validity and avoidEfforts
    if (!leadModel.supportedEfforts.includes(config.leadEffort)) {
      alerts.push({
        id: 'lead-effort-unsupported',
        severity: 'critical',
        code: 'EFFORT_HTTP_400',
        title: `Effort "${config.leadEffort}" rejeté (HTTP 400) par ${leadModel.id}`,
        detail: `${leadModel.id} accepte uniquement : ${leadModel.supportedEfforts.join(', ')}.`,
        remediation: `Réglez l'effort du Lead sur "${leadModel.defaultEffort}".`,
      });
    } else {
      const avoided = leadModel.avoidEfforts.find((a) => a.effort === config.leadEffort);
      if (avoided) {
        alerts.push({
          id: 'lead-effort-discouraged',
          severity: 'warning',
          code: 'EFFORT_OVERTHINKING',
          title: `Effort "${config.leadEffort}" contre-productif sur ${leadModel.id}`,
          detail: avoided.reason,
          remediation: `Ramenez l'effort du Lead sur "${leadModel.defaultEffort}" ou "high".`,
        });
      }
      const costly = avoided ? undefined : leadModel.costlyEfforts?.find((c) => c.effort === config.leadEffort);
      if (costly) {
        alerts.push({
          id: 'lead-effort-costly',
          severity: 'warning',
          code: 'EFFORT_COSTLY',
          title: `Effort "${costly.effort}" coûteux sur ${leadModel.id}`,
          detail: `${costly.cost} à ${costly.effort} contre ${costly.fallbackCost} à ${costly.fallbackEffort}, ${costly.costUnit}. ${costly.consequence}`,
          remediation: `"${costly.effort}" reste un choix valable et recommandé ; pour payer moins, repliez le Lead sur "${costly.fallbackEffort}".`,
          fallbackEffort: costly.fallbackEffort,
        });
      }
    }

    // Weak Lead score warning
    if (isWeakLead(leadModel)) {
      alerts.push({
        id: 'lead-low-score',
        severity: 'warning',
        code: 'LEAD_WEAK_ROLE',
        title: `Modèle Lead sous-dimensionné (${leadModel.id} : ${formatScore(leadModel, 'lead')} en Lead)`,
        detail: `${leadModel.id} est spécialisé sur d'autres rôles et risque une érosion rapide des Non-Goals en orchestration.`,
        remediation: buildWeakLeadRemediation(orchestrator, routableModels, leadModel),
      });
    } else if (needsPlanCheck(leadModel)) {
      alerts.push({
        id: 'lead-check-plan',
        severity: 'info',
        code: 'LEAD_CHECK_PLAN',
        title: `Plan à vérifier (${leadModel.id} : ${formatScore(leadModel, 'lead')} en Lead)`,
        detail: isUnmeasured(leadModel, 'lead')
          ? `Aucun test ne mesure ${leadModel.id} en Lead.`
          : `Une note de ${CHECK_PLAN_LEAD_SCORE}/5 veut dire : utilisable sur une tâche bornée et vérifiée.`,
        remediation: 'Relisez le plan avant de lancer les workers.',
      });
    }
  }

  // 2. Single-harness check for cross-review (harnais effectifs des modèles routables)
  const activeHarnesses = new Set(
    routableModels.map((m) => getEffectiveHarness(m, orchestrator) ?? m.harness),
  );
  if (config.includeCrossReview && standalone) {
    // Limite propre à la cible, pas un défaut de la sélection : information, jamais bloquante.
    alerts.push({
      id: 'single-harness-cross-review',
      severity: 'info',
      code: 'MONO_HARNESS',
      title: `Relecture moins indépendante avec ${orchestrator.shortName} seul`,
      detail:
        'L’auteur et le relecteur viennent du même fournisseur : ils partagent une partie de leurs angles morts.',
      remediation: 'Relecture par une session neuve sur votre accord, plus CI et relecture humaine.',
    });
  } else if (config.includeCrossReview && activeHarnesses.size < 2) {
    const onlyHarness = Array.from(activeHarnesses)[0] ?? 'unique';
    alerts.push({
      id: 'single-harness-cross-review',
      severity: 'critical',
      code: 'MONO_HARNESS',
      title: `Revue croisée inter-harnais impossible (1 seul harnais actif : ${onlyHarness})`,
      detail:
        "L'auto-évaluation intra-famille subit un biais d'auto-préférence (jusqu'à 20×) et ~60 % d'erreurs corrélées (ICML 2025 / COLM 2026).",
      remediation:
        'Activez un second harnais (ex. Codex ou Antigravity en complément de Claude) ou imposez une revue humaine + SAST/CI déterministe.',
    });
  }

  // 2b. Auditeurs trop faibles (M-05) : revue humaine + CI pour ces producteurs
  const weak = context.weakAuditorProducers ?? [];
  if (config.includeCrossReview && weak.length > 0) {
    const minScore = governanceData.rolePreferences.minAuditorScore;
    const producers = weak.map((w) => w.producerHarness).join(', ');
    const best = weak
      .map((w) =>
        w.bestCandidate
          ? `${w.producerHarness} : meilleur candidat ${w.bestCandidate.id} (${formatScore(w.bestCandidate, 'auditor')})`
          : null,
      )
      .filter((s): s is string => s !== null);
    const suggestions = Array.from(
      new Set(
        weak.flatMap((w) => governanceData.rolePreferences.auditorByProducer[w.producerHarness] ?? []),
      ),
    ).slice(0, 3);
    alerts.push({
      id: 'weak-auditor',
      severity: 'warning',
      code: 'WEAK_AUDITOR',
      title: `Aucun auditeur IA ≥ ${minScore}/5 sur un autre harnais pour : ${producers}`,
      detail: `Seuls des auditeurs sous le score minimal (${minScore}/5) sont disponibles${best.length > 0 ? ` (${best.join(' · ')})` : ''} : la revue IA est remplacée par une revue humaine + CI pour ces producteurs.`,
      remediation: `Imposer une revue humaine + SAST/CI, ou activer un auditeur de rang supérieur sur un autre harnais${suggestions.length > 0 ? ` (ex. ${suggestions.join(', ')})` : ''}.`,
    });
  }

  // 3. Blind spot: Joker >250K indivisible context
  const hasMassiveContext = routableModels.some(handlesMassiveContext);
  if (!hasMassiveContext) {
    alerts.push({
      id: 'missing-joker-250k',
      severity: 'warning',
      code: 'NO_JOKER_250K',
      title: 'Angle mort : aucun modèle adapté au rôle Joker >250K indivisible',
      detail:
        'Aucun modèle actif ne maintient une fiabilité prouvée >250K sans falaise tarifaire (GPT-6 double à 272K, Opus 5.5 décline à 66,8 % GraphWalks).',
      remediation: toolRemediation(
        handlesMassiveContext,
        'Activez gemini-4-carbon (96,2 % GraphWalks 1M), gemini-4-neon (95,2 %) ou claude-fable-5-2, ou imposez un découpage strict <250K.',
        'Imposez un découpage strict <250K.',
      ),
    });
  }

  // 4. Blind spot: UI Greenfield & Visual UI Debug on screenshots
  const hasUiGreenfield = routableModels.some(
    (m) => m.capabilities.uiGreenfield && m.scores.ui_systems >= 4,
  );
  const hasVisualDebug = routableModels.some((m) => m.capabilities.visualUiDebug);

  if (!hasUiGreenfield) {
    alerts.push({
      id: 'missing-ui-greenfield',
      severity: 'warning',
      code: 'NO_UI_ARCHITECT',
      title: 'Angle mort : aucun Architecte UI / Systèmes dédié (score ≥ 4/5)',
      detail:
        'Votre pile active ne contient pas de modèle de référence pour la création UI/SVG/3D ou les migrations lourdes.',
      remediation: toolRemediation(
        (m) => m.capabilities.uiGreenfield && m.scores.ui_systems >= 4,
        'Activez gpt-6.3-astra (#1 WebDev/ThreeJS/Migration), claude-fable-5-2 ou gemini-4-neon.',
        'Faites valider l’interface par un humain.',
      ),
    });
  }

  if (!hasVisualDebug) {
    alerts.push({
      id: 'missing-visual-debug',
      severity: 'warning',
      code: 'NO_VISUAL_DEBUG',
      title: 'Angle mort : aucun modèle fiable pour le debug UI sur captures d’écran',
      detail:
        'gpt-6.3-astra chute à 43,1 % sur les captures UI statiques (Vals AI), contre 70,2 % pour claude-opus-5-5.',
      remediation: toolRemediation(
        (m) => m.capabilities.visualUiDebug,
        'Activez claude-sonnet-5-6, claude-opus-5-5 ou gemini-4-neon pour le debug visuel brownfield.',
        'Vérifiez vous-même les captures d’écran.',
      ),
    });
  }

  // 5. Orchestrator-specific advisory alerts
  if (orchestrator.id === 't3code' && config.includeWorktreeIsolation) {
    alerts.push({
      id: 't3code-worktreeinclude',
      severity: 'info',
      code: 'T3_WORKTREE_SCRIPT',
      title: 'T3 Code : copier .env via runOnWorktreeCreate dans t3.json',
      detail: '.worktreeinclude n’est pas confirmé natif sur T3 Code (absent en v0.1.7, #6905).',
      remediation: 'Déclarez un script runOnWorktreeCreate dans <repo>/t3.json pour vos fichiers gitignorés.',
      issueRef: 't3code#6905',
    });
  }

  if (orchestrator.id === 'paseo' && activeHarnesses.has('codex')) {
    alerts.push({
      id: 'paseo-codex-system-prompt',
      severity: 'info',
      code: 'PASEO_CODEX_PROMPT',
      title: 'Paseo antérieur à 0.17 + Codex : laisser daemon.appendSystemPrompt global vide',
      detail:
        'Avant Paseo 0.17, un System prompt global d’orchestration fait perdre son mode read-only à Codex Plan mode (#2231 / #9604). Corrigé le 16 nov. 2026, livré à partir de 0.17.',
      remediation: 'Mettez Paseo à jour (0.17 ou plus). Sinon, collez ce guide uniquement dans daemon.agentProfiles[].notes / systemPrompt.',
      issueRef: 'paseo#2231',
    });
  }

  // 6. Bugs ouverts des couples harnais × modèle (hors `.md` : Onglet 1 seulement)
  alerts.push(...buildHarnessBugAlerts(config, orchestrator, routableModels));

  return alerts;
}
