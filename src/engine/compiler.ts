import {
  MODELS,
  ORCHESTRATORS,
  getModelById,
  getOrchestratorById,
  governanceData,
} from '../data/ssot';
import {
  GeneratorConfigSchema,
  type GeneratorConfig,
  type HarnessId,
  type ModelSpec,
  type Orchestrator,
  type TaskFamilyId,
} from '../types/schema';
import {
  analyzeBlindSpots,
  computeDocumentMetrics,
  type BlindSpotAlert,
  type DocumentMetrics,
} from './analyzer';

export interface FamilyRoutingAssignment {
  familyId: TaskFamilyId;
  familyLabel: string;
  tasksText: string;
  primary: ModelSpec | null;
  primaryEffort: string;
  fallbacks: ModelSpec[];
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

export interface CrossReviewMatrixResult {
  possible: boolean;
  pairs: CrossReviewPair[];
  criticalPrAuditor: ModelSpec | null;
  criticalPrEffort: string | null;
  degradationReason?: string;
}

export interface CompiledGuideResult {
  markdown: string;
  fileName: string;
  orchestrator: Orchestrator;
  activeModels: ModelSpec[];
  leadModel: ModelSpec | undefined;
  leadFallbacks: ModelSpec[];
  routing: FamilyRoutingAssignment[];
  crossReview: CrossReviewMatrixResult;
  alerts: BlindSpotAlert[];
  metrics: DocumentMetrics;
}

function modelLabel(model: ModelSpec, orchestrator: Orchestrator, compact: boolean): string {
  if (orchestrator.id === 'traycer' && compact) {
    return model.shortId;
  }
  return model.id;
}

function getEffortForRole(model: ModelSpec, role: TaskFamilyId | 'auditor' | 'lead'): string {
  const recommended = model.recommendedEfforts[role];
  if (recommended) {
    return recommended;
  }
  return model.defaultEffort;
}

function compareModelsForFamily(familyId: TaskFamilyId, a: ModelSpec, b: ModelSpec): number {
  // 1. Primary score on the task family (highest first)
  const scoreDiff = b.scores[familyId] - a.scores[familyId];
  if (scoreDiff !== 0) return scoreDiff;

  // 2. Domain-specific deterministic tie-breakers grounded in Report 02
  if (familyId === 'builders') {
    // Prefer Neon (high reliable context) -> Astra -> Sonnet -> others
    const ctxDiff = (b.reliableContextK ?? 0) - (a.reliableContextK ?? 0);
    if (ctxDiff !== 0) return ctxDiff;
  } else if (familyId === 'ui_systems') {
    if (a.capabilities.uiGreenfield !== b.capabilities.uiGreenfield) {
      return a.capabilities.uiGreenfield ? -1 : 1;
    }
    // Prefer Astra #1 WebDev/ThreeJS/SRE over Fable when both score 5
    if (a.id === 'gpt-6.3-astra') return -1;
    if (b.id === 'gpt-6.3-astra') return 1;
  } else if (familyId === 'surgeons') {
    // Prefer Sonnet 5.5 for daily brownfield <150K surgery (reference guide) over Opus when both score 5
    if (a.id === 'claude-sonnet-5-5') return -1;
    if (b.id === 'claude-sonnet-5-5') return 1;
  } else if (familyId === 'data_scouts') {
    // Prefer Helium -> Hydrogen -> Haiku -> Luna (matches Report 02 Section 2.5)
    const order = ['gemini-helium', 'gemini-4-hydrogen', 'claude-haiku-5-5', 'gpt-6-luna'];
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    if (ia !== -1 || ib !== -1) {
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    }
  } else if (familyId === 'joker') {
    // Prefer Carbon (96.2% GraphWalks 1M) -> Fable -> Astra -> Neon
    const ctxDiff = (b.reliableContextK ?? 0) - (a.reliableContextK ?? 0);
    if (ctxDiff !== 0) return ctxDiff;
    if (a.capabilities.cveSecurity !== b.capabilities.cveSecurity) {
      return a.capabilities.cveSecurity ? -1 : 1;
    }
  }

  // 3. Status preference: recommended > specialized > preview
  const statusRank = { recommended: 0, specialized: 1, preview: 2 };
  const statusDiff = statusRank[a.status] - statusRank[b.status];
  if (statusDiff !== 0) return statusDiff;

  // 4. Reference preset preference
  if (a.inReferencePreset !== b.inReferencePreset) {
    return a.inReferencePreset ? -1 : 1;
  }

  return a.id.localeCompare(b.id);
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
      degraded: true,
      degradationNote: 'Aucun modèle actif',
    };
  }

  const ranked = [...activeModels].sort((a, b) => compareModelsForFamily(familyId, a, b));
  const primary = ranked[0]!;
  const fallbacks = ranked.slice(1, 3);

  let degraded = false;
  let degradationNote: string | undefined;

  if (primary.scores[familyId] <= 3) {
    degraded = true;
    degradationNote = `Dégradé (score ${primary.scores[familyId]}/5)`;
  } else if (
    familyId === 'joker' &&
    !(primary.capabilities.massiveContext250kPlus && (primary.reliableContextK ?? 0) >= 300)
  ) {
    degraded = true;
    degradationNote = 'Dégradé (<250K uniquement)';
  } else if (familyId === 'ui_systems' && !primary.capabilities.uiGreenfield) {
    degraded = true;
    degradationNote = 'Dégradé (hors UI greenfield dédié)';
  }

  return {
    familyId,
    familyLabel: familyMeta.label,
    tasksText: familyMeta.compactTasks,
    primary,
    primaryEffort: getEffortForRole(primary, familyId),
    fallbacks,
    degraded,
    degradationNote,
  };
}

function compareAuditors(a: ModelSpec, b: ModelSpec): number {
  const scoreDiff = b.scores.auditor - a.scores.auditor;
  if (scoreDiff !== 0) return scoreDiff;
  // Report 02 Section 2.7 order: gpt-6.3-astra (#1 Kodus) > gemini-4-neon (#1 Qodex) > claude-opus-5-5 > kimi-k3.1-pro > claude-sonnet-5-5
  const pref = [
    'gpt-6.3-astra',
    'gemini-4-neon',
    'claude-opus-5-5',
    'kimi-k3.1-pro',
    'claude-sonnet-5-5',
    'gemini-4-carbon',
    'gpt-6.1-terra',
  ];
  const ia = pref.indexOf(a.id);
  const ib = pref.indexOf(b.id);
  if (ia !== -1 || ib !== -1) {
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  }
  return a.id.localeCompare(b.id);
}

export function computeCrossReviewMatrix(
  activeModels: readonly ModelSpec[],
): CrossReviewMatrixResult {
  const harnessOrder = governanceData.harnesses.map((h) => h.id);
  const activeHarnessIds = Array.from(new Set(activeModels.map((m) => m.harness))).sort(
    (a, b) => harnessOrder.indexOf(a) - harnessOrder.indexOf(b),
  );

  if (activeHarnessIds.length < 2) {
    return {
      possible: false,
      pairs: [],
      criticalPrAuditor: null,
      criticalPrEffort: null,
      degradationReason:
        'Impossible avec 1 seul harnais actif (harnais_auditeur ≠ harnais_worker non satisfait) : exiger revue humaine + SAST/CI.',
    };
  }

  const pairs: CrossReviewPair[] = [];
  for (const producerHarness of activeHarnessIds) {
    const candidates = activeModels
      .filter((m) => m.harness !== producerHarness)
      .sort(compareAuditors);
    const primaryAuditor = candidates[0];
    if (!primaryAuditor) continue;
    const fallbackAuditor = candidates[1] ?? null;
    const harnessMeta = governanceData.harnesses.find((h) => h.id === producerHarness);

    pairs.push({
      producerHarness,
      producerLabel: harnessMeta?.id ?? producerHarness,
      auditor: primaryAuditor,
      auditorEffort: getEffortForRole(primaryAuditor, 'auditor'),
      fallbackAuditor,
      fallbackEffort: fallbackAuditor ? getEffortForRole(fallbackAuditor, 'auditor') : null,
    });
  }

  const allAuditors = [...activeModels].sort(compareAuditors);
  const criticalPrAuditor = allAuditors[0] ?? null;

  return {
    possible: pairs.length > 0,
    pairs,
    criticalPrAuditor,
    criticalPrEffort: criticalPrAuditor ? getEffortForRole(criticalPrAuditor, 'auditor') : null,
  };
}

function selectLeadFallbacks(
  activeModels: readonly ModelSpec[],
  leadModel: ModelSpec | undefined,
  orchestrator: Orchestrator,
): ModelSpec[] {
  const blockedHarnesses = new Set(
    orchestrator.forbiddenLeadHarnesses
      .filter((f) => f.severity === 'block')
      .map((f) => f.harness),
  );

  return activeModels
    .filter((m) => m.id !== leadModel?.id && !blockedHarnesses.has(m.harness))
    .sort((a, b) => {
      const scoreDiff = b.scores.lead - a.scores.lead;
      if (scoreDiff !== 0) return scoreDiff;
      const pref = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-fable-5-2', 'gpt-6.3-astra', 'gpt-6.2-sol'];
      const ia = pref.indexOf(a.id);
      const ib = pref.indexOf(b.id);
      if (ia !== -1 || ib !== -1) {
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      }
      return a.id.localeCompare(b.id);
    })
    .slice(0, 2);
}

function buildAutoModelsBlock(
  activeModels: readonly ModelSpec[],
  orchestrator: Orchestrator,
  compact: boolean,
): string {
  const byHarness = new Map<HarnessId, ModelSpec[]>();
  for (const model of activeModels) {
    const list = byHarness.get(model.harness) ?? [];
    list.push(model);
    byHarness.set(model.harness, list);
  }

  const harnessOrder = governanceData.harnesses.map((h) => h.id);
  const sortedHarnesses = Array.from(byHarness.keys()).sort(
    (a, b) => harnessOrder.indexOf(a) - harnessOrder.indexOf(b),
  );

  const lines: string[] = [
    '<!-- AUTO-MODELS-START (script : exclure legacy & ignored) -->',
    `## Actifs (${governanceData.updatedAt})`,
  ];

  for (const harness of sortedHarnesses) {
    const list = byHarness.get(harness) ?? [];
    const names = list.map((m) => modelLabel(m, orchestrator, compact)).join(', ');
    lines.push(`- ${harness}: ${names}`);
  }

  lines.push('<!-- AUTO-MODELS-END -->');
  return lines.join('\n');
}

function formatShortEffort(effort: string): string {
  return effort
    .replace(/\bmedium\b/g, 'med')
    .replace(/\s*\(high[^)]*\)/g, '')
    .trim();
}

export function compileGuide(config: GeneratorConfig): CompiledGuideResult {
  const orchestrator = getOrchestratorById(config.orchestratorId) ?? ORCHESTRATORS[0]!;
  const enabledSet = new Set(config.enabledModelIds);
  const activeModels = MODELS.filter((m) => enabledSet.has(m.id));
  const leadModel = getModelById(config.leadModelId);
  const leadFallbacks = selectLeadFallbacks(activeModels, leadModel, orchestrator);

  const routing: FamilyRoutingAssignment[] = governanceData.taskFamilies.map((family) =>
    selectModelsForFamily(family.id, activeModels),
  );
  const crossReview = computeCrossReviewMatrix(activeModels);
  const alerts = analyzeBlindSpots(config, orchestrator, activeModels, leadModel);

  const compact = config.density === 'token-golf';
  const templates = governanceData.contractTemplates;

  const sections: string[] = [];

  // Title & Lead-only directive
  if (compact) {
    sections.push(
      `# Agent Selection Guide — ${orchestrator.shortName}\n> ${orchestrator.injectionRules.leadOnlyNotice}`,
    );
  } else {
    sections.push(
      [
        `# Guide d'Orchestration Multi-Agents — ${orchestrator.name}`,
        `> **Portée :** ${orchestrator.injectionRules.leadOnlyNotice}`,
        `> **Cible :** \`${orchestrator.targetFile.pathHint}\` · **SOP Workers :** \`${orchestrator.sopFile}\` · **Données SSOT :** ${governanceData.updatedAt}`,
      ].join('\n'),
    );
  }

  // Bloc 1: Lead & Règles
  const leadIdText = leadModel ? modelLabel(leadModel, orchestrator, compact) : config.leadModelId;
  const leadEffortShort = compact ? formatShortEffort(config.leadEffort) : config.leadEffort;
  const fallbackListText =
    leadFallbacks.length > 0
      ? leadFallbacks.map((m) => `${modelLabel(m, orchestrator, compact)} (high)`).join(' -> ')
      : 'aucun repli actif';

  const forbiddenClause =
    orchestrator.forbiddenLeadHarnesses.length > 0
      ? orchestrator.forbiddenLeadHarnesses
          .map(
            (f) =>
              `${f.harness} ${f.severity === 'block' ? 'interdit' : 'déconseillé'} en Lead${f.issueRef ? ` (${f.issueRef})` : ''}`,
          )
          .join(' · ')
      : null;

  if (compact) {
    const leadLines: string[] = ['## Lead & règles'];
    const leadHeader = config.singleLeadStrict
      ? `- **Lead unique (#1) :** \`${leadIdText}\` (${leadEffortShort}) — jamais délégué (0 sous-orchestrateur A2A).`
      : `- **Lead (#1) :** \`${leadIdText}\` (${leadEffortShort}). Repli : ${fallbackListText}.`;
    leadLines.push(forbiddenClause ? `${leadHeader} ${forbiddenClause}.` : leadHeader);

    const handoffLine = config.singleLeadStrict
      ? templates.handoff.compactSingleLead
      : templates.handoff.compactFallbackAllowed.replace('{fallbacks}', fallbackListText);
    leadLines.push(`- **${handoffLine.replace(/^Handoff/, 'Handoff**').replace(' :', ' :**')}`);
    leadLines.push(
      '- **Délégation :** découper, vérifier diffs + sorties brutes, arbitrer ; respecter modèle/effort. Non classifié -> bloquer/signaler.',
    );
    if (config.includeUpstreamFlow) {
      leadLines.push(`- **${templates.upstreamFlow.compact.replace('Flux amont :', 'Flux amont :**')}`);
    }
    if (config.includeCrossReview && config.requireExplicitReviewApproval) {
      leadLines.push(`- **${templates.crossReview.approvalGateCompact}**`);
    }
    sections.push(leadLines.join('\n'));
  } else {
    const leadLines: string[] = ['## 1. Souveraineté Lead & Règles d’Orchestration'];
    leadLines.push(
      `- **Lead principal :** \`${leadIdText}\` (effort \`${leadEffortShort}\`)${config.singleLeadStrict ? ' — **Lead unique**, rôle jamais délégué.' : ` — repli autorisé vers ${fallbackListText}.`}`,
    );
    if (forbiddenClause) {
      leadLines.push(`- **Restriction ${orchestrator.shortName} :** ${forbiddenClause}.`);
    }
    leadLines.push(
      `- ${
        config.singleLeadStrict
          ? templates.handoff.documentedSingleLead
          : templates.handoff.documentedFallbackAllowed.replace('{fallbacks}', fallbackListText)
      }`,
    );
    leadLines.push(
      '- **Périmètre & Délégation :** découper en lots atomiques indépendants, appliquer strictement les *Non-Goals*, vérifier les diffs et sorties brutes, bloquer/signaler toute tâche non classifiée ou action destructive.',
    );
    if (config.includeCrossReview && config.requireExplicitReviewApproval) {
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
    '| Famille & Tâches | Principal (effort) | Repli |',
    '|---|---|---|',
  ];

  for (const row of routing) {
    const primaryCell = row.primary
      ? `\`${modelLabel(row.primary, orchestrator, compact)}\` (${compact ? formatShortEffort(row.primaryEffort) : row.primaryEffort})${row.degraded ? ` ⚠️ ${row.degradationNote}` : ''}`
      : '⚠️ Aucun modèle actif';
    const fallbackCell =
      row.fallbacks.length > 0
        ? row.fallbacks
            .map((fb) => `${modelLabel(fb, orchestrator, compact)} (${formatShortEffort(getEffortForRole(fb, row.familyId))})`)
            .join(' / ')
        : '—';
    const labelCell = compact
      ? `**${row.familyLabel}** · ${row.tasksText}`
      : `**${row.familyLabel}** — ${governanceData.taskFamilies.find((f) => f.id === row.familyId)?.typicalTasks ?? row.tasksText}`;
    matrixRows.push(`| ${labelCell} | ${primaryCell} | ${fallbackCell} |`);
  }

  if (config.includeCrossReview) {
    const reviewTitle = config.requireExplicitReviewApproval
      ? '**Auditeurs** · Revue croisée (**accord utilisateur requis**)'
      : '**Auditeurs** · Revue croisée (harnais ≠ auteur)';
    if (crossReview.possible) {
      const mappingText = crossReview.pairs
        .map(
          (p) =>
            `${p.producerLabel}->\`${modelLabel(p.auditor, orchestrator, compact)}\`(${formatShortEffort(p.auditorEffort)})`,
        )
        .join(' · ');
      const fallbackAuditors = Array.from(
        new Set(
          crossReview.pairs
            .map((p) => (p.fallbackAuditor ? modelLabel(p.fallbackAuditor, orchestrator, compact) : null))
            .filter(Boolean),
        ),
      );
      matrixRows.push(
        `| ${reviewTitle} | Harnais ≠ : ${mappingText} | ${fallbackAuditors.length > 0 ? fallbackAuditors.join(' / ') : 'Revue humaine + CI'} |`,
      );
    } else {
      matrixRows.push(
        `| ${reviewTitle} | ⚠️ Revue inter-harnais impossible (1 harnais actif) | Revue humaine + SAST/CI |`,
      );
    }
  }

  sections.push(matrixRows.join('\n'));

  // Bloc 4 (Documented) / Integrated in Contrat (Compact): Selective Model Limits
  const limitModels = config.selectiveLimitsOnly ? activeModels : [...MODELS];

  if (!compact) {
    const secNum = config.includeUpstreamFlow ? 4 : 3;
    const limitLines: string[] = [
      `## ${secNum}. Contraintes sélectives des modèles actifs`,
      ...(limitModels.length > 0
        ? limitModels.map((m) => `- **\`${m.id}\` :** ${m.compactLimit}.`)
        : ['- Aucun modèle actif sélectionné.']),
    ];
    sections.push(limitLines.join('\n'));
  }

  // Bloc 5: Contrat d'exécution
  const doneCmd = config.customDoneChecksCmd.trim() || 'npm run lint && npm run typecheck && npm run test && npm run build';
  const reviewCmd = orchestrator.nativeReview.command;

  if (compact) {
    const contractLines: string[] = ['## Contrat'];
    let idx = 1;
    contractLines.push(
      `${idx++}. **Preuves :** ${templates.doneChecks.compact.replace('{cmd}', doneCmd).replace(/^Preuves :\s*/, '')}`,
    );
    if (config.includeCrossReview) {
      const gateTag = config.requireExplicitReviewApproval ? ' (accord requis)' : '';
      contractLines.push(
        `${idx++}. **Revue${gateTag} :** ${templates.crossReview.compact.replace('{reviewCmd}', reviewCmd).replace(/^Revue croisée :\s*/, '')}`,
      );
    }
    if (limitModels.length > 0) {
      const condensedLimits = limitModels.map((m) => m.compactLimit).join(' · ');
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
      contractLines.push(`${idx++}. **Isolation & Retry :** ${parts.join(' ')}`);
    }
    // Orchestrator native hint
    contractLines.push(
      `${idx++}. **${orchestrator.shortName} :** cible \`${orchestrator.targetFile.fileName}\` · primitives \`${orchestrator.nativePrimitives.slice(0, 3).join('`, `')}\`.`,
    );
    sections.push(contractLines.join('\n'));
  } else {
    const secNum = config.includeUpstreamFlow ? 5 : 4;
    const contractLines: string[] = [`## ${secNum}. Contrat d'exécution & Garde-fous (${orchestrator.shortName})`];
    contractLines.push(`### Done Checks (zéro auto-certification)\n${templates.doneChecks.documented.replace('{cmd}', doneCmd)}`);

    if (config.includeWorktreeIsolation) {
      contractLines.push(
        `### Isolation Worktree (${orchestrator.worktreeSupport.pathPattern})\n${templates.isolation.documented}\n- *Spécificité ${orchestrator.shortName} :* ${orchestrator.worktreeSupport.summary}`,
      );
    }
    if (config.includeRetryLadder) {
      contractLines.push(`### Échelle de Retry & Escalade\n${templates.retryLadder.documented}`);
    }
    if (config.includeCrossReview) {
      contractLines.push(
        `### Revue aveugle inter-harnais (${reviewCmd})\n${templates.crossReview.documented.replace('{reviewCmd}', reviewCmd)}${
          config.requireExplicitReviewApproval
            ? `\n- ${templates.crossReview.approvalGateDocumented}`
            : ''
        }`,
      );
    }
    contractLines.push(
      [
        `### Adaptation native ${orchestrator.shortName}`,
        `- **Injection :** ${orchestrator.injectionRules.mechanism}`,
        `- **Primitives natives :** ${orchestrator.nativePrimitives.map((p) => `\`${p}\``).join(', ')}`,
        `- **Points de vigilance :** ${orchestrator.peculiarities.slice(0, 2).join(' ')}`,
      ].join('\n'),
    );
    sections.push(contractLines.join('\n\n'));
  }

  // Bloc 6: Registre auto-généré en queue (préserve 100% du cache préfixe)
  if (config.includeAutoModelsBlock) {
    sections.push(buildAutoModelsBlock(activeModels, orchestrator, compact));
  }

  const markdown = `${sections.join('\n\n')}\n`;
  const metrics = computeDocumentMetrics(markdown, config.density, orchestrator);

  return {
    markdown,
    fileName: orchestrator.targetFile.fileName,
    orchestrator,
    activeModels,
    leadModel,
    leadFallbacks,
    routing,
    crossReview,
    alerts,
    metrics,
  };
}

export function serializeConfig(config: GeneratorConfig): string {
  const validated = GeneratorConfigSchema.parse(config);
  return `${JSON.stringify(validated, null, 2)}\n`;
}

export function parseConfigJson(rawJson: string): GeneratorConfig {
  const parsed: unknown = JSON.parse(rawJson);
  return GeneratorConfigSchema.parse(parsed);
}
