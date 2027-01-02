import { z } from 'zod';
// Extension `.ts` explicite : ce module est aussi chargé par Node (scripts/*.mjs, type stripping).
import { costlyEffortErrors, EffortLevelSchema, ModelSchema, type HarnessId } from './schema.ts';

/** Date réelle `YYYY-MM-DD`. */
export const IsoDateSchema = z.iso.date();
/** Date de publication d'une mesure : jour ou mois ; `null` si la source ne la donne pas. */
const EvidenceDateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/)
  .nullable();
export const HttpsUrlSchema = z.url({ protocol: /^https$/, hostname: z.regexes.domain });
const TextSchema = z.string().trim().min(1);

export const CardHarnessIdSchema = z.enum([
  'claude',
  'codex',
  'antigravity',
  'muse-code',
  'kimi',
  'deepseek',
  'grok-build',
  'mistral-vibe',
  'qwen-code',
  'opencode',
  'copilot',
  'api',
]);
export type CardHarnessId = z.infer<typeof CardHarnessIdSchema>;

/** Harnais d'une fiche -> harnais cochable de l'Onglet 1 (`null` : accès API direct, non cochable). */
export const CARD_TO_ENGINE_HARNESS: Record<CardHarnessId, HarnessId | null> = {
  claude: 'claude',
  codex: 'codex',
  antigravity: 'antigravity',
  'muse-code': 'muse',
  kimi: 'kimi',
  deepseek: 'deepseek',
  'grok-build': 'grok',
  'mistral-vibe': 'mistral',
  'qwen-code': 'qwen',
  opencode: 'opencode',
  copilot: 'copilot',
  api: null,
};

/** Dossier `data/models/<slug>/` attendu pour chaque fournisseur. */
export const PROVIDER_DIRS: Record<string, string> = {
  Anthropic: 'anthropic',
  OpenAI: 'openai',
  Google: 'google',
  DeepSeek: 'deepseek',
  'Moonshot AI': 'moonshot',
  Meta: 'meta',
  'Mistral AI': 'mistral',
  Alibaba: 'alibaba',
  'SpaceXAI (xAI)': 'xai',
  Microsoft: 'microsoft',
  'Prime Intellect': 'prime-intellect',
  NVIDIA: 'nvidia',
  Subquadratic: 'subquadratic',
  Tencent: 'tencent',
  'Ant Group': 'ant-group',
  'China Telecom': 'china-telecom',
  'Agnes AI': 'agnes',
};

export const CardStatusSchema = z.enum(['active', 'watch_j7', 'legacy']);
/** `skeleton` : migré, non enquêté · `enriched` : enquêté par un worker · `audited` : contre-audité. */
export const EnrichmentSchema = z.enum(['skeleton', 'enriched', 'audited']);
export const BugStatusSchema = z.enum(['open', 'mitigated', 'fixed']);
export const BugSeveritySchema = z.enum(['critical', 'high', 'medium', 'low']);

const ScoreValueSchema = z.number().int().min(1).max(5);

const RoleScoreSchema = z
  .strictObject({
    score: ScoreValueSchema,
    justification: TextSchema,
    /** Aucun test ne couvre ce rôle : `score` ne sert qu'au moteur. */
    unmeasured: z.literal(true).optional(),
    confidence: z.enum(['high', 'medium', 'low']).optional(),
    /** Notes voisines entre lesquelles le cas est limite. */
    borderlineWith: z.array(ScoreValueSchema).min(1).max(2).optional(),
  })
  .superRefine((entry, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (entry.unmeasured) {
      for (const key of ['confidence', 'borderlineWith'] as const) {
        if (entry[key] !== undefined) fail(key, `Une note non mesurée n'a pas de ${key}`);
      }
    }
    const neighbours = entry.borderlineWith ?? [];
    if (neighbours.includes(entry.score)) fail('borderlineWith', 'borderlineWith ne peut pas citer la note elle-même');
    if (new Set(neighbours).size !== neighbours.length) fail('borderlineWith', 'borderlineWith contient un doublon');
  });

const RoleScoresSchema = z.strictObject({
  lead: RoleScoreSchema,
  builders: RoleScoreSchema,
  ui_systems: RoleScoreSchema,
  surgeons: RoleScoreSchema,
  data_scouts: RoleScoreSchema,
  joker: RoleScoreSchema,
  auditor: RoleScoreSchema,
});

const TaskScopeSchema = z.enum([
  'lead',
  'builders',
  'ui_systems',
  'surgeons',
  'data_scouts',
  'joker',
  'auditor',
  'general',
]);

export const BenchmarkSchema = z.strictObject({
  metric: TextSchema,
  score: TextSchema,
  /** Effort, harnais, version, taille d'échantillon : ce qui rend le score comparable. */
  context: TextSchema,
  sourceUrl: HttpsUrlSchema,
  date: EvidenceDateSchema,
});

const PriceSchema = z.number().nonnegative().nullable();

const EconomicsSchema = z.strictObject({
  /** USD par million de tokens, tarif standard. */
  apiInputPerM: PriceSchema,
  apiOutputPerM: PriceSchema,
  apiCacheReadPerM: PriceSchema,
  priceSourceUrl: HttpsUrlSchema.nullable(),
  realCostPerTask: z
    .strictObject({ value: TextSchema, context: TextSchema, sourceUrl: HttpsUrlSchema })
    .nullable(),
  speedTokPerSec: z
    .strictObject({ value: z.number().positive(), context: TextSchema, sourceUrl: HttpsUrlSchema })
    .nullable(),
  verbosityNote: z.strictObject({ claim: TextSchema, sourceUrl: HttpsUrlSchema }).nullable(),
});

const ContextWindowSchema = z.strictObject({
  advertised: z.strictObject({
    tokensK: z.number().int().positive().nullable(),
    label: TextSchema,
    sourceUrl: HttpsUrlSchema.nullable(),
  }),
  reliableThreshold: z.strictObject({
    tokensK: z.number().int().positive().nullable(),
    label: TextSchema,
    sourceUrl: HttpsUrlSchema.nullable(),
  }),
  rotBehavior: z.strictObject({ claim: TextSchema, sourceUrl: HttpsUrlSchema }).nullable(),
});

export const HarnessBugSchema = z
  .strictObject({
    id: TextSchema,
    repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
    issueNumber: z.number().int().positive(),
    url: HttpsUrlSchema,
    harness: CardHarnessIdSchema,
    severity: BugSeveritySchema,
    status: BugStatusSchema,
    symptom: TextSchema,
    workaround: TextSchema,
    lastCheckedAt: IsoDateSchema,
  })
  .superRefine((bug, ctx) => {
    const base = `https://github.com/${bug.repo}/`;
    const allowed = ['issues', 'pull', 'discussions'].map((k) => `${base}${k}/${bug.issueNumber}`);
    if (!allowed.includes(bug.url)) {
      ctx.addIssue({ code: 'custom', path: ['url'], message: `URL incohérente avec ${bug.repo}#${bug.issueNumber}` });
    }
  });
export type HarnessBug = z.infer<typeof HarnessBugSchema>;

export const SourceSchema = z.strictObject({
  title: TextSchema,
  url: HttpsUrlSchema,
  type: z.enum(['official_doc', 'system_card', 'benchmark', 'github_issue', 'field_report']),
  accessedAt: IsoDateSchema,
});

/** Champs de l'Onglet 1 sans équivalent dans les 5 blocs ; les autres sont dérivés par `toModelSpec`. */
export const EngineFieldsSchema = z.strictObject(
  ModelSchema.pick({
    shortId: true,
    aliases: true,
    harness: true,
    compatibleHarnesses: true,
    defaultEffort: true,
    avoidEfforts: true,
    costlyEfforts: true,
    pricingCliffK: true,
    status: true,
    inReferencePreset: true,
    capabilities: true,
    rationale: true,
    pitfalls: true,
    uncertainFields: true,
  }).shape,
);

export const ModelCardSchema = z
  .strictObject({
    schemaVersion: z.literal(2),
    enrichment: EnrichmentSchema,

    // 1. Identité, accès & fraîcheur
    id: z.string().regex(/^[a-z0-9][a-z0-9.-]*$/),
    name: TextSchema,
    provider: TextSchema,
    harnesses: z.array(CardHarnessIdSchema).min(1),
    status: CardStatusSchema,
    /** Raison de garder « En observation » un modèle qui a pourtant un dossier de fond. */
    observation: z.string().min(1).optional(),
    releaseDate: IsoDateSchema.nullable(),
    lastVerifiedAt: IsoDateSchema.nullable(),
    verifiedBy: z.strictObject({ workerModel: TextSchema.nullable(), auditorModel: TextSchema.nullable() }),
    effortsSupported: z.array(EffortLevelSchema),
    recommendedEffortByRole: z.strictObject(ModelSchema.shape.recommendedEfforts.shape),
    roleScores: RoleScoresSchema.nullable(),
    variants: z
      .array(
        z.strictObject({
          id: TextSchema,
          label: TextSchema,
          differences: z.array(z.strictObject({ claim: TextSchema, sourceUrl: HttpsUrlSchema })).min(1),
        }),
      )
      .optional(),

    // 2. Bénéfices réels prouvés
    strengths: z.array(
      z.strictObject({ taskFamily: TaskScopeSchema, claim: TextSchema, sourceUrl: HttpsUrlSchema }),
    ),
    benchmarks: z.strictObject({ independent: z.array(BenchmarkSchema), vendor: z.array(BenchmarkSchema) }),
    economics: EconomicsSchema,

    // 3. Limites intrinsèques
    contextWindow: ContextWindowSchema,
    effortPitfalls: z.array(
      z.strictObject({
        effort: EffortLevelSchema.nullable(),
        kind: z.enum(['unsupported', 'overthinking', 'non_monotonic', 'cost', 'other']),
        claim: TextSchema,
        sourceUrl: HttpsUrlSchema,
      }),
    ),
    intrinsicLimits: z.array(
      z.strictObject({
        category: z.enum([
          'sql',
          'rust',
          'brownfield',
          'ui_capture',
          'scope_creep',
          'hallucination',
          'latency',
          'context',
          'security',
          'tooling',
          'other',
        ]),
        claim: TextSchema,
        sourceUrl: HttpsUrlSchema,
      }),
    ),

    // 4. Contraintes API, abonnement & quotas
    pricingCliffs: z.array(
      z.strictObject({
        thresholdTokensK: z.number().int().positive().nullable(),
        effect: TextSchema,
        sourceUrl: HttpsUrlSchema,
      }),
    ),
    subscriptionConstraints: z.array(
      z.strictObject({
        surface: z.enum(['cli', 'app', 'api', 'subscription', 'all']),
        claim: TextSchema,
        sourceUrl: HttpsUrlSchema,
      }),
    ),

    // 5. Bugs actifs, règle injectable & preuves
    harnessBugs: z.array(HarnessBugSchema),
    /** Injectée telle quelle dans le `.md` compilé (mode Token-Golf) : courte, impérative, une ligne. */
    injectableRule: z
      .string()
      .trim()
      .min(1)
      .max(220)
      .regex(/^[^\r\n]+$/)
      .nullable(),
    fieldNotes: z.array(
      z.strictObject({
        origin: z.enum(['user', 'community']),
        note: TextSchema,
        date: EvidenceDateSchema,
        sourceUrl: HttpsUrlSchema.nullable(),
      }),
    ),
    sources: z.array(SourceSchema),

    /** `null` uniquement pour un squelette sans données V1 : la fiche reste alors hors de l'Onglet 1. */
    engine: EngineFieldsSchema.nullable(),
  })
  .superRefine((card, ctx) => {
    const fail = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });

    const duplicates = (values: string[]) => values.filter((v, i) => values.indexOf(v) !== i);
    for (const url of duplicates(card.sources.map((s) => s.url))) fail(['sources'], `Source en double : ${url}`);
    for (const id of duplicates(card.harnessBugs.map((b) => b.id))) fail(['harnessBugs'], `Bug en double : ${id}`);

    if (card.engine) {
      if (!card.roleScores) fail(['roleScores'], 'roleScores requis dès que `engine` est renseigné');
      if (!card.injectableRule) fail(['injectableRule'], 'injectableRule requise dès que `engine` est renseigné');
      if (card.contextWindow.advertised.tokensK === null) {
        fail(['contextWindow', 'advertised', 'tokensK'], 'Fenêtre annoncée requise dès que `engine` est renseigné');
      }
      if (!card.effortsSupported.includes(card.engine.defaultEffort)) {
        fail(['engine', 'defaultEffort'], 'defaultEffort absent de effortsSupported');
      }
      for (const message of costlyEffortErrors(card.effortsSupported, card.engine.costlyEfforts)) {
        fail(['engine', 'costlyEfforts'], message);
      }
    }

    const { apiInputPerM, apiOutputPerM, apiCacheReadPerM, priceSourceUrl } = card.economics;
    if ([apiInputPerM, apiOutputPerM, apiCacheReadPerM].some((p) => p !== null) && !priceSourceUrl) {
      fail(['economics', 'priceSourceUrl'], 'Tout prix doit citer sa source');
    }

    if (card.enrichment === 'skeleton') return;

    // Fiche enquêtée : aucune affirmation sans source listée et datée.
    if (!card.engine) fail(['engine'], 'engine requis hors squelette');
    if (!card.lastVerifiedAt) fail(['lastVerifiedAt'], 'lastVerifiedAt requis hors squelette');
    if (!card.verifiedBy.workerModel) fail(['verifiedBy', 'workerModel'], 'workerModel requis hors squelette');
    if (card.enrichment === 'audited' && !card.verifiedBy.auditorModel) {
      fail(['verifiedBy', 'auditorModel'], 'auditorModel requis pour une fiche auditée');
    }
    if (card.strengths.length === 0) fail(['strengths'], 'Au moins un point fort sourcé');
    if (card.intrinsicLimits.length === 0) fail(['intrinsicLimits'], 'Au moins une limite sourcée');
    for (const [role, entry] of Object.entries(card.roleScores ?? {})) {
      if (entry.justification.startsWith(MIGRATED_JUSTIFICATION)) {
        fail(['roleScores', role, 'justification'], 'Justification factuelle à rédiger');
      }
    }
    for (const key of ['advertised', 'reliableThreshold'] as const) {
      const entry = card.contextWindow[key];
      if (entry.tokensK !== null && !entry.sourceUrl) fail(['contextWindow', key, 'sourceUrl'], 'Seuil chiffré sans source');
    }

    const listed = new Set(card.sources.map((s) => s.url));
    for (const { path, url } of citedUrls(card)) {
      if (!listed.has(url)) fail(path, `URL citée absente de sources[] : ${url}`);
    }
  });
export type ModelCard = z.infer<typeof ModelCardSchema>;

export const MIGRATED_JUSTIFICATION = 'Note migrée de la V1';

/** Toutes les URLs citées comme preuve dans la fiche (hors `sources[]`). */
export function citedUrls(card: object): { path: (string | number)[]; url: string }[] {
  const out: { path: (string | number)[]; url: string }[] = [];
  const visit = (value: unknown, path: (string | number)[]): void => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => visit(item, [...path, i]));
    } else if (value !== null && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        if (path.length === 0 && (key === 'sources' || key === 'engine')) continue;
        const isBugUrl = path[0] === 'harnessBugs' && key === 'url';
        if (typeof child === 'string' && (key === 'sourceUrl' || key === 'priceSourceUrl' || isBugUrl)) {
          out.push({ path: [...path, key], url: child });
        } else {
          visit(child, [...path, key]);
        }
      }
    }
  };
  visit(card, []);
  return out;
}
