import { governanceData } from '../data/ssot';
import type {
  DensityMode,
  GeneratorConfig,
  ModelSpec,
  Orchestrator,
} from '../types/schema';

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
}

export function computeDocumentMetrics(
  markdown: string,
  density: DensityMode,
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

  const thresholds = governanceData.healthThresholds;
  const lineLimits =
    density === 'token-golf' ? thresholds.orchestratorLines : thresholds.documentedLines;
  const tokenLimits =
    density === 'token-golf' ? thresholds.orchestratorTokens : thresholds.documentedTokens;

  const hardByteLimit = orchestrator.targetFile.maxBytes ?? thresholds.portableMaxBytes;
  const effectiveByteWarn = Math.min(hardByteLimit, thresholds.portableMaxBytes);

  let healthLevel: HealthLevel = 'green';
  let healthLabel = 'Optimal · Anti-Context Rot';
  let healthReason = `Dans la cible Rapport 04 (≤ ${lineLimits.greenMax} l. et ≤ ${tokenLimits.greenMax} tok o200k).`;

  if (
    byteSize > hardByteLimit ||
    lineCount > lineLimits.amberMax ||
    estimatedTokensO200k > tokenLimits.amberMax
  ) {
    healthLevel = 'red';
    healthLabel = 'Risque Context Rot / Troncature';
    const reasons: string[] = [];
    if (byteSize > hardByteLimit) {
      reasons.push(`taille ${(byteSize / 1024).toFixed(1)} Ko > plafond ${(hardByteLimit / 1024).toFixed(0)} Ko`);
    }
    if (lineCount > lineLimits.amberMax) {
      reasons.push(`${lineCount} lignes > seuil critique ${lineLimits.amberMax}`);
    }
    if (estimatedTokensO200k > tokenLimits.amberMax) {
      reasons.push(`~${estimatedTokensO200k} tok > ${tokenLimits.amberMax} tok`);
    }
    healthReason = `Dépassement des seuils Rapport 04 : ${reasons.join(' · ')}.`;
  } else if (
    byteSize > effectiveByteWarn ||
    lineCount > lineLimits.greenMax ||
    estimatedTokensO200k > tokenLimits.greenMax
  ) {
    healthLevel = 'amber';
    healthLabel = 'Vigilance · Densité élevée';
    healthReason = `Proche du plafond recommandé (${lineCount}/${lineLimits.amberMax} l., ~${estimatedTokensO200k}/${tokenLimits.amberMax} tok o200k).`;
  }

  // Compute gauge fill percentage relative to amberMax
  const lineRatio = lineCount / lineLimits.amberMax;
  const tokenRatio = estimatedTokensO200k / tokenLimits.amberMax;
  const healthPercent = Math.min(100, Math.round(Math.max(lineRatio, tokenRatio) * 100));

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

export function analyzeBlindSpots(
  config: GeneratorConfig,
  orchestrator: Orchestrator,
  activeModels: readonly ModelSpec[],
  leadModel: ModelSpec | undefined,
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

  // 1. Lead presence & compatibility with orchestrator
  if (!leadModel || !activeModels.some((m) => m.id === leadModel.id)) {
    alerts.push({
      id: 'lead-not-enabled',
      severity: 'critical',
      code: 'LEAD_DISABLED',
      title: 'Modèle Lead absent des modèles actifs',
      detail: `Le Lead configuré (${config.leadModelId}) n'est pas activé dans les abonnements courants.`,
      remediation: 'Activez le modèle Lead ou choisissez un autre Lead parmi vos modèles cochés.',
    });
  } else {
    // Check forbidden Lead harness rules on orchestrator
    const forbidden = orchestrator.forbiddenLeadHarnesses.find(
      (f) => f.harness === leadModel.harness,
    );
    if (forbidden) {
      alerts.push({
        id: `lead-forbidden-${orchestrator.id}-${leadModel.harness}`,
        severity: forbidden.severity === 'block' ? 'critical' : 'warning',
        code: 'LEAD_INCOMPATIBLE',
        title:
          forbidden.severity === 'block'
            ? `Lead bloqué sur ${orchestrator.shortName} : harnais ${leadModel.harness}`
            : `Lead déconseillé sur ${orchestrator.shortName} : harnais ${leadModel.harness}`,
        detail: forbidden.reason,
        remediation:
          orchestrator.id === 'traycer'
            ? 'Basculer le Lead sur Claude Code (claude-opus-5-5 medium) ou Codex.'
            : 'Assigner Claude Code, Antigravity ou OpenCode au rôle Planner/Lead, ou laisser appendSystemPrompt global vide.',
        issueRef: forbidden.issueRef,
      });
    }

    // Check if lead harness is supported by orchestrator
    const harnessSupported = leadModel.compatibleHarnesses.some((h) =>
      orchestrator.supportedHarnesses.includes(h),
    );
    if (!harnessSupported) {
      alerts.push({
        id: 'lead-harness-unsupported',
        severity: 'critical',
        code: 'HARNESS_UNSUPPORTED',
        title: `Harnais ${leadModel.harness} non listé nativement sur ${orchestrator.shortName}`,
        detail: `${leadModel.id} (${leadModel.provider}) ne figure pas dans les harnais nativement intégrés de ${orchestrator.name}.`,
        remediation: `Sélectionnez un Lead sur l'un des harnais supportés par ${orchestrator.shortName} (${orchestrator.supportedHarnesses.join(', ')}).`,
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
    }

    // Weak Lead score warning
    if (leadModel.scores.lead <= 2) {
      alerts.push({
        id: 'lead-low-score',
        severity: 'warning',
        code: 'LEAD_WEAK_ROLE',
        title: `Modèle Lead sous-dimensionné (${leadModel.id} : ${leadModel.scores.lead}/5 en Lead)`,
        detail: `${leadModel.id} est spécialisé sur d'autres rôles et risque une érosion rapide des Non-Goals en orchestration.`,
        remediation: 'Privilégiez claude-opus-5-5 (medium), claude-fable-5-2 ou gpt-6.3-astra.',
      });
    }
  }

  // 2. Single-harness check for cross-review
  const activeHarnesses = new Set(activeModels.map((m) => m.harness));
  if (config.includeCrossReview && activeHarnesses.size < 2) {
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

  // 3. Blind spot: Joker >250K indivisible context
  const hasMassiveContext = activeModels.some(
    (m) => m.capabilities.massiveContext250kPlus && (m.reliableContextK ?? 0) >= 300,
  );
  if (!hasMassiveContext) {
    alerts.push({
      id: 'missing-joker-250k',
      severity: 'warning',
      code: 'NO_JOKER_250K',
      title: 'Angle mort : aucun modèle adapté au rôle Joker >250K indivisible',
      detail:
        'Aucun modèle actif ne maintient une fiabilité prouvée >250K sans falaise tarifaire (GPT-6 double à 272K, Opus 5.5 décline à 66,8 % GraphWalks).',
      remediation:
        'Activez gemini-4-carbon (96,2 % GraphWalks 1M), gemini-4-neon (95,2 %) ou claude-fable-5-2, ou imposez un découpage strict <250K.',
    });
  }

  // 4. Blind spot: UI Greenfield & Visual UI Debug on screenshots
  const hasUiGreenfield = activeModels.some(
    (m) => m.capabilities.uiGreenfield && m.scores.ui_systems >= 4,
  );
  const hasVisualDebug = activeModels.some((m) => m.capabilities.visualUiDebug);

  if (!hasUiGreenfield) {
    alerts.push({
      id: 'missing-ui-greenfield',
      severity: 'warning',
      code: 'NO_UI_ARCHITECT',
      title: 'Angle mort : aucun Architecte UI / Systèmes dédié (score ≥ 4/5)',
      detail:
        'Votre pile active ne contient pas de modèle de référence pour la création UI/SVG/3D ou les migrations lourdes.',
      remediation: 'Activez gpt-6.3-astra (#1 WebDev/ThreeJS/Migration), claude-fable-5-2 ou gemini-4-neon.',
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
      remediation: 'Activez claude-opus-5-5, claude-sonnet-5-5 ou gemini-4-neon pour le debug visuel brownfield.',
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
      title: 'Paseo + Codex : laisser daemon.appendSystemPrompt global vide',
      detail:
        'Un System prompt global d’orchestration fait perdre son mode read-only à Codex Plan mode (#2231 / #9604).',
      remediation: 'Collez ce guide uniquement dans daemon.agentProfiles[].notes / systemPrompt.',
      issueRef: 'paseo#2231',
    });
  }

  return alerts;
}
