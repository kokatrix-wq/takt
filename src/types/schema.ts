import { z } from 'zod';

export const HarnessIdSchema = z.enum([
  'claude',
  'codex',
  'antigravity',
  'muse',
  'kimi',
  'deepseek',
  'grok',
  'mistral',
  'qwen',
  'opencode',
  'copilot',
]);
export type HarnessId = z.infer<typeof HarnessIdSchema>;

export const EffortLevelSchema = z.enum([
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
]);
export type EffortLevel = z.infer<typeof EffortLevelSchema>;

export const TaskFamilyIdSchema = z.enum([
  'builders',
  'ui_systems',
  'surgeons',
  'data_scouts',
  'joker',
]);
export type TaskFamilyId = z.infer<typeof TaskFamilyIdSchema>;

export const RoleIdSchema = z.enum([
  'lead',
  'builders',
  'ui_systems',
  'surgeons',
  'data_scouts',
  'joker',
  'auditor',
]);
export type RoleId = z.infer<typeof RoleIdSchema>;

export const SeveritySchema = z.enum(['critical', 'high', 'medium']);
export type Severity = z.infer<typeof SeveritySchema>;

export const OrchestratorPitfallSchema = z.object({
  id: z.string().min(1),
  severity: SeveritySchema,
  title: z.string().min(1),
  trigger: z.string().min(1),
  workaround: z.string().min(1),
  issueRef: z.string().optional(),
});

export const OrchestratorSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  shortName: z.string().min(1),
  /** `standalone` : un outil utilisé seul, sans orchestrateur. Absent = `orchestrator`. */
  kind: z.enum(['orchestrator', 'standalone']).optional(),
  /** Un sous-agent peut-il lui-même créer des sous-agents ? Absent : non renseigné ou non documenté. */
  nestedAgents: z.boolean().optional(),
  type: z.string().min(1),
  maturity: z.string().min(1),
  license: z.string().min(1),
  platforms: z.array(z.string()).min(1),
  webLoginHarnessesSummary: z.string().min(1),
  supportedHarnesses: z.array(HarnessIdSchema).min(1),
  forbiddenLeadHarnesses: z.array(
    z.object({
      harness: HarnessIdSchema,
      severity: z.enum(['block', 'warning']),
      /** Portée quand le bug est corrigé en amont (ex. « avant Paseo 0.17 »), reprise dans le guide. */
      affectedVersions: z.string().min(1).optional(),
      reason: z.string().min(1),
      issueRef: z.string().optional(),
    }),
  ),
  targetFile: z.object({
    fileName: z.string().min(1),
    pathHint: z.string().min(1),
    /** Chemin relatif du guide dans l'archive / le dépôt (ex. `.traycer/agent-selection-guide.md`). */
    bundlePath: z.string().min(1),
    channelNote: z.string().min(1),
    maxBytes: z.number().int().positive().nullable(),
    /** Plafond du fichier de configuration natif (paseo.json, orca.yaml…), distinct du plafond du guide. */
    configMaxBytes: z.number().int().positive().optional(),
    maxLines: z.number().int().positive().nullable(),
    limitNote: z.string().min(1),
  }),
  sopFile: z.string().min(1),
  /** Noms que l'orchestrateur attend à la place des identifiants. Absent : les identifiants sont repris. */
  modelNaming: z
    .object({
      /** Commande ou outil qui liste les noms acceptés. */
      checkWith: z.string().min(1),
      /** Par identifiant de modèle : nom à passer, et version visée lisible. */
      names: z.record(z.string(), z.object({ name: z.string().min(1), version: z.string().min(1) })),
      /** Remplacements dans les limites de modèles qui citent une valeur refusée. */
      limitRewrites: z.record(z.string().min(1), z.string()),
    })
    .optional(),
  /** Guide Lead et SOP Workers sont toujours deux fichiers distincts. */
  guideSopStrategy: z.literal('separate-files'),
  worktreeSupport: z.object({
    native: z.boolean(),
    pathPattern: z.string().min(1),
    /** `gitignore-patterns` : `.worktreeinclude` accepte les motifs ; `none` : aucune copie documentée. */
    worktreeInclude: z.enum(['literal-only', 'script-required', 'gitignore-patterns', 'none']),
    setupFile: z
      .object({
        path: z.string().min(1),
        note: z.string().min(1),
      })
      .nullable(),
    summary: z.string().min(1),
  }),
  nativeReview: z.object({
    supported: z.boolean(),
    command: z.string().min(1),
    inlineDiffComments: z.boolean(),
    summary: z.string().min(1),
  }),
  injectionRules: z.object({
    mechanism: z.string().min(1),
    precedence: z.string().min(1),
    htmlCommentsStripped: z.union([z.boolean(), z.literal('unknown')]),
    leadOnlyNotice: z.string().min(1),
  }),
  nativePrimitives: z.array(z.string()).min(1),
  peculiarities: z.array(z.string()).min(1),
  knownPitfalls: z.array(OrchestratorPitfallSchema),
});
export type Orchestrator = z.infer<typeof OrchestratorSchema>;

export const OrchestratorsDataSchema = z.object({
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceReportId: z.string().min(1),
  orchestrators: z.array(OrchestratorSchema).min(5),
});
export type OrchestratorsData = z.infer<typeof OrchestratorsDataSchema>;

/** Fait vérifié dans la documentation officielle d’un outil. */
export const FactSourceSchema = z.object({
  fact: z.string().min(1),
  url: z.url({ protocol: /^https$/ }),
  consultedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type FactSource = z.infer<typeof FactSourceSchema>;

/** Cible « sans orchestrateur » : même forme qu’un orchestrateur, un seul harnais, faits sourcés. */
export const StandaloneTargetSchema = OrchestratorSchema.extend({
  kind: z.literal('standalone'),
  supportedHarnesses: z.array(HarnessIdSchema).length(1),
  sources: z.array(FactSourceSchema).min(1),
});
export type StandaloneTarget = z.infer<typeof StandaloneTargetSchema>;

export const StandaloneDataSchema = z.object({
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targets: z.array(StandaloneTargetSchema).length(3),
});
export type StandaloneData = z.infer<typeof StandaloneDataSchema>;

export const ModelPitfallSchema = z.object({
  id: z.string().min(1),
  severity: SeveritySchema,
  category: z.enum(['model', 'api', 'bug']),
  summary: z.string().min(1),
  impact: z.string().min(1),
  rule: z.string().min(1),
  issueRef: z.string().optional(),
});

/** Bug harnais × modèle projeté depuis une fiche atomique (`data/models/**`). */
export const ModelHarnessBugSchema = z.object({
  id: z.string().min(1),
  ref: z.string().min(1),
  url: z.url({ protocol: /^https$/ }),
  harness: HarnessIdSchema,
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  status: z.enum(['open', 'mitigated', 'fixed']),
  symptom: z.string().min(1),
  workaround: z.string().min(1),
  lastCheckedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type ModelHarnessBug = z.infer<typeof ModelHarnessBugSchema>;

/** Effort valable en Lead mais cher : le Configurateur avertit et propose le repli. */
export const CostlyEffortSchema = z.strictObject({
  effort: EffortLevelSchema,
  cost: z.string().min(1),
  fallbackEffort: EffortLevelSchema,
  fallbackCost: z.string().min(1),
  /** Ce que couvrent les deux coûts, ex. « par tâche de l'indice … ». */
  costUnit: z.string().min(1),
  /** Phrase complète : ce qu'on perd au repli. */
  consequence: z.string().min(1),
});

/** Efforts et replis doivent être supportés par le modèle, et différents. */
export function costlyEffortErrors(
  supported: readonly z.infer<typeof EffortLevelSchema>[],
  costly: readonly z.infer<typeof CostlyEffortSchema>[] = [],
): string[] {
  return costly.flatMap(({ effort, fallbackEffort }) => [
    ...[effort, fallbackEffort]
      .filter((e) => !supported.includes(e))
      .map((e) => `costlyEfforts cite « ${e} », non supporté par le modèle`),
    ...(effort === fallbackEffort ? [`costlyEfforts : « ${effort} » est son propre repli`] : []),
  ]);
}

/** Ce que les vues disent d'une note en plus du nombre, seul lu par le moteur. */
export const ScoreFlagsSchema = z.strictObject({
  /** Aucun test ne couvre ce rôle : l'interface écrit « n.m. », jamais le nombre. */
  unmeasured: z.literal(true).optional(),
  /** Notes voisines entre lesquelles le cas est limite. */
  borderlineWith: z.array(z.number().int().min(1).max(5)).min(1).max(2).optional(),
});
export type ScoreFlags = z.infer<typeof ScoreFlagsSchema>;

export const ModelSchema = z.object({
  id: z.string().min(1),
  /** Nom affiché d'un modèle sans fiche ; sinon le nom vient de la fiche. */
  name: z.string().min(1).optional(),
  shortId: z.string().min(1),
  aliases: z.array(z.string()),
  provider: z.string().min(1),
  harness: HarnessIdSchema,
  compatibleHarnesses: z.array(HarnessIdSchema).min(1),
  supportedEfforts: z.array(EffortLevelSchema).min(1),
  defaultEffort: EffortLevelSchema,
  recommendedEfforts: z.object({
    lead: z.string().optional(),
    builders: z.string().optional(),
    ui_systems: z.string().optional(),
    surgeons: z.string().optional(),
    data_scouts: z.string().optional(),
    joker: z.string().optional(),
    auditor: z.string().optional(),
  }),
  avoidEfforts: z.array(
    z.object({
      effort: EffortLevelSchema,
      reason: z.string().min(1),
    }),
  ),
  costlyEfforts: z.array(CostlyEffortSchema).optional(),
  announcedContextK: z.number().int().positive(),
  announcedContextLabel: z.string().min(1),
  reliableContextK: z.number().int().positive().nullable(),
  reliableContextLabel: z.string().min(1),
  pricingCliffK: z.number().int().positive().nullable(),
  status: z.enum(['recommended', 'specialized', 'preview']),
  inReferencePreset: z.boolean(),
  scores: z.object({
    lead: z.number().int().min(1).max(5),
    builders: z.number().int().min(1).max(5),
    ui_systems: z.number().int().min(1).max(5),
    surgeons: z.number().int().min(1).max(5),
    data_scouts: z.number().int().min(1).max(5),
    joker: z.number().int().min(1).max(5),
    auditor: z.number().int().min(1).max(5),
  }),
  /** Absent : rien à signaler sur les notes du modèle. */
  scoreFlags: z.partialRecord(RoleIdSchema, ScoreFlagsSchema).optional(),
  capabilities: z.object({
    visualUiDebug: z.boolean(),
    uiGreenfield: z.boolean(),
    massiveContext250kPlus: z.boolean(),
    cveSecurity: z.boolean(),
    lowHallucination: z.boolean(),
  }),
  rationale: z.string().min(1),
  compactLimit: z.string().min(1),
  pitfalls: z.array(ModelPitfallSchema),
  uncertainFields: z.array(z.string()),
  /** Statut de la fiche atomique ; absent pour les modèles sans fiche. */
  cardStatus: z.enum(['active', 'watch_j7', 'legacy']).optional(),
  harnessBugs: z.array(ModelHarnessBugSchema).optional(),
});
export type ModelSpec = z.infer<typeof ModelSchema>;

export const ModelsDataSchema = z.object({
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceReportId: z.string().min(1),
  models: z.array(ModelSchema).min(10),
}).superRefine(({ models }, ctx) => {
  models.forEach((model, i) => {
    for (const message of costlyEffortErrors(model.supportedEfforts, model.costlyEfforts)) {
      ctx.addIssue({ code: 'custom', path: ['models', i, 'costlyEfforts'], message: `${model.id} : ${message}` });
    }
  });
});
export type ModelsData = z.infer<typeof ModelsDataSchema>;

export const HarnessMetaSchema = z.object({
  id: HarnessIdSchema,
  name: z.string().min(1),
  provider: z.string().min(1),
  subscriptionLabel: z.string().min(1),
  accent: z.enum(['amber', 'indigo', 'cyan', 'emerald', 'violet', 'rose', 'slate']),
  tier: z.enum(['primary', 'secondary']),
  notes: z.string().min(1),
});
export type HarnessMeta = z.infer<typeof HarnessMetaSchema>;

export const TaskFamilyMetaSchema = z.object({
  id: TaskFamilyIdSchema,
  label: z.string().min(1),
  shortLabel: z.string().min(1),
  description: z.string().min(1),
  typicalTasks: z.string().min(1),
  compactTasks: z.string().min(1),
});
export type TaskFamilyMeta = z.infer<typeof TaskFamilyMetaSchema>;

export const HarnessPitfallEntrySchema = z.object({
  id: z.string().min(1),
  target: z.string().min(1),
  targetType: z.enum(['model', 'harness', 'orchestrator', 'transverse']),
  harness: HarnessIdSchema.nullable(),
  modelIds: z.array(z.string()),
  severity: SeveritySchema,
  category: z.enum(['model', 'api', 'bug', 'security', 'oauth', 'architecture']),
  title: z.string().min(1),
  trigger: z.string().min(1),
  impact: z.string().min(1),
  workaround: z.string().min(1),
  issueRef: z.string().optional(),
});
export type HarnessPitfallEntry = z.infer<typeof HarnessPitfallEntrySchema>;

const ModelIdListSchema = z.array(z.string().min(1));

/** Préférences de départage par rôle (après score et critères de capacité), Rapport 02 §2 et §3. */
export const RolePreferencesSchema = z.object({
  families: z.object({
    builders: ModelIdListSchema,
    ui_systems: ModelIdListSchema,
    surgeons: ModelIdListSchema,
    data_scouts: ModelIdListSchema,
    joker: ModelIdListSchema,
  }),
  auditor: ModelIdListSchema,
  lead: ModelIdListSchema,
  minAuditorScore: z.number().int().min(1).max(5),
  auditorByProducer: z.partialRecord(HarnessIdSchema, ModelIdListSchema),
  criticalPr: z.object({
    primary: z.string().min(1),
    fallbackDoubleReview: ModelIdListSchema,
  }),
});
export type RolePreferences = z.infer<typeof RolePreferencesSchema>;

export const IssueLinkSchema = z.object({
  label: z.string().min(1),
  url: z.url({ protocol: /^https$/ }),
});
export type IssueLink = z.infer<typeof IssueLinkSchema>;

/** Référence d'issue telle qu'écrite dans les données (ex. `paseo#2231 / #9604`) -> liens https. */
export const IssueUrlsSchema = z.record(z.string().min(1), z.array(IssueLinkSchema).min(1));
export type IssueUrls = z.infer<typeof IssueUrlsSchema>;

export const GovernanceDataSchema = z.object({
  updatedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceReportIds: z.array(z.string()).min(2),
  harnesses: z.array(HarnessMetaSchema).min(3),
  taskFamilies: z.array(TaskFamilyMetaSchema).length(5),
  transverseRoles: z.object({
    lead: z.object({ label: z.string(), description: z.string() }),
    auditor: z.object({ label: z.string(), description: z.string() }),
  }),
  healthThresholds: z.object({
    orchestratorLines: z.object({ greenMax: z.number().int(), amberMax: z.number().int() }),
    orchestratorTokens: z.object({ greenMax: z.number().int(), amberMax: z.number().int() }),
    documentedLines: z.object({ greenMax: z.number().int(), amberMax: z.number().int() }),
    documentedTokens: z.object({ greenMax: z.number().int(), amberMax: z.number().int() }),
    sopLinesRecommended: z.number().int(),
    portableMaxBytes: z.number().int(),
    antigravityMaxBytes: z.number().int(),
    codexMaxBytes: z.number().int(),
    claudeTokenizerFactor: z.number(),
    sourceNote: z.string().min(1),
  }),
  rolePreferences: RolePreferencesSchema,
  contractTemplates: z.object({
    upstreamFlow: z.object({ compact: z.string(), documented: z.string() }),
    isolation: z.object({ compact: z.string(), documented: z.string() }),
    retryLadder: z.object({ compact: z.string(), documented: z.string() }),
    doneChecks: z.object({ compact: z.string(), documented: z.string() }),
    handoff: z.object({
      compactSingleLead: z.string(),
      compactFallbackAllowed: z.string(),
      documentedSingleLead: z.string(),
      documentedFallbackAllowed: z.string(),
    }),
    crossReview: z.object({
      compact: z.string(),
      documented: z.string(),
      approvalGateCompact: z.string(),
      approvalGateDocumented: z.string(),
    }),
  }),
  pitfallsRegistry: z.array(HarnessPitfallEntrySchema).min(10),
  issueUrls: IssueUrlsSchema,
  reportMeta: z.array(
    z.object({
      id: z.string().min(1),
      code: z.string().min(1),
      shortTitle: z.string().min(1),
      summary: z.string().min(1),
    }),
  ),
});
export type GovernanceData = z.infer<typeof GovernanceDataSchema>;

export const DensityModeSchema = z.enum(['token-golf', 'documented']);
export type DensityMode = z.infer<typeof DensityModeSchema>;

export const ConfigVersionSchema = z.enum(['1.0', '1.1']);
export type ConfigVersion = z.infer<typeof ConfigVersionSchema>;

export const SopTargetSchema = z.enum(['AGENTS.md', 'CLAUDE.md']);

/** Bornes des champs libres du contexte projet (entrée non fiable via `#config=`). */
export const PROJECT_CONTEXT_LIMITS = {
  projectName: 120,
  stackSummary: 500,
  keyPaths: 1000,
  nonGoals: 2000,
} as const;

/** Contexte projet (config v1.1), aligné sur `ProjectContextInput` de companion.ts. */
export const ProjectContextSchema = z.object({
  projectName: z.string().max(PROJECT_CONTEXT_LIMITS.projectName),
  stackSummary: z.string().max(PROJECT_CONTEXT_LIMITS.stackSummary),
  keyPaths: z.string().max(PROJECT_CONTEXT_LIMITS.keyPaths),
  nonGoals: z.string().max(PROJECT_CONTEXT_LIMITS.nonGoals),
  sopTarget: SopTargetSchema,
});
export type ProjectContext = z.infer<typeof ProjectContextSchema>;

/** Taille du projet : `large` génère les fichiers « Gros chantier » (leads de chantier, SPEC, STATE). */
export const ProjectScaleSchema = z.enum(['simple', 'large']);
export type ProjectScale = z.infer<typeof ProjectScaleSchema>;

export const GeneratorConfigSchema = z.object({
  version: ConfigVersionSchema,
  orchestratorId: z.string().min(1),
  enabledHarnesses: z.array(HarnessIdSchema),
  enabledModelIds: z.array(z.string()),
  leadModelId: z.string().min(1),
  leadEffort: EffortLevelSchema,
  singleLeadStrict: z.boolean(),
  includeUpstreamFlow: z.boolean(),
  density: DensityModeSchema,
  /** Absent (anciens liens et exports) = `simple`. */
  projectScale: ProjectScaleSchema.optional(),
  includeWorktreeIsolation: z.boolean(),
  includeRetryLadder: z.boolean(),
  includeCrossReview: z.boolean(),
  requireExplicitReviewApproval: z.boolean(),
  selectiveLimitsOnly: z.boolean(),
  includeAutoModelsBlock: z.boolean(),
  // Volontairement non borné ici : `sanitizeDoneChecksCmd` (compiler.ts) remplace toute valeur
  // vide ou invalide par la commande par défaut avec un avertissement, au lieu de rejeter la config.
  customDoneChecksCmd: z.string(),
  projectContext: ProjectContextSchema.optional(),
});
export type GeneratorConfig = z.infer<typeof GeneratorConfigSchema>;
