import { z } from 'zod';
import { CardStatusSchema, EnrichmentSchema, HttpsUrlSchema, IsoDateSchema } from '../src/types/model-card.schema.ts';

/** Horodatage UTC ISO 8601 (`2026-12-25T03:00:00.000Z`). */
export const IsoDateTimeSchema = z.iso.datetime();
const RepoSchema = z.string().regex(/^[\w.-]+\/[\w.-]+$/);
const UsdPerMSchema = z.number().nonnegative().nullable();

/** Une fiche ou un fichier de règles non revérifié depuis plus de 45 jours est obsolète. */
export const STALE_AFTER_DAYS = 45;
/** Une fiche `watch_j7` est due pour revue 7 jours après sa `releaseDate` (UTC, jour inclus). */
export const WATCH_J7_DAYS = 7;

export const RegistryModelSchema = z
  .strictObject({
    id: z.string().min(1),
    provider: z.string().min(1),
    tier: z.enum(['documented', 'backlog']),
    /** Vague d'enrichissement 1–5 ; `null` pour le backlog. */
    wave: z.number().int().min(1).max(5).nullable(),
    /** Chemin POSIX relatif à la racine du dépôt. */
    path: z.string().regex(/^data\/(models|backlog)\/[a-z0-9-]+\/[a-z0-9.-]+\.json$/),
    status: CardStatusSchema.nullable(),
    enrichment: EnrichmentSchema.nullable(),
    lastVerifiedAt: IsoDateSchema.nullable(),
    /** Dernier passage du radar sur cette fiche. */
    lastCheckedAt: IsoDateTimeSchema.nullable(),
    /** Identifiant OpenRouter confirmé (`anthropic/claude-…`) ; `null` si non apparié. */
    openrouterId: z.string().min(1).nullable(),
    note: z.string().min(1).nullable(),
    /** Revue programmée (UTC, jour inclus) d'un modèle du backlog ; la retirer une fois la décision prise. */
    reviewAt: IsoDateSchema.optional(),
  })
  .refine((m) => (m.tier === 'documented') === m.path.startsWith('data/models/'), {
    path: ['path'],
    message: 'documented -> data/models/, backlog -> data/backlog/',
  });

export const RegistryIssueSchema = z.strictObject({
  /** `owner/repo#123` */
  key: z.string().regex(/^[\w.-]+\/[\w.-]+#\d+$/),
  url: HttpsUrlSchema,
  title: z.string().nullable(),
  state: z.enum(['OPEN', 'CLOSED']).nullable(),
  /** `COMPLETED`, `NOT_PLANNED`, `DUPLICATE`… tel que renvoyé par GitHub. */
  stateReason: z.string().nullable(),
  closedAt: IsoDateTimeSchema.nullable(),
  lastCheckedAt: IsoDateTimeSchema.nullable(),
  referencedBy: z.array(z.string().min(1)).min(1),
});

export const RegistryRepoSchema = z.strictObject({
  repo: RepoSchema,
  kind: z.enum(['harness', 'orchestrator']),
  latestRelease: z
    .strictObject({ tag: z.string().min(1), publishedAt: IsoDateTimeSchema, url: HttpsUrlSchema })
    .nullable(),
  lastCheckedAt: IsoDateTimeSchema.nullable(),
});

export const OpenRouterSnapshotSchema = z.strictObject({
  id: z.string().min(1),
  contextLength: z.number().int().positive().nullable(),
  inputPerM: UsdPerMSchema,
  outputPerM: UsdPerMSchema,
});

export const RegistryAlertSchema = z.strictObject({
  type: z.enum(['stale_card', 'closed_issue', 'missing_issue']),
  target: z.string().min(1),
  message: z.string().min(1),
  since: IsoDateSchema,
});

export const RegistrySchema = z
  .strictObject({
    version: z.literal(1),
    lastRadarAt: IsoDateTimeSchema.nullable(),
    /** L'ordre fixe celui de `src/data/models.json`. */
    models: z.array(RegistryModelSchema).min(1),
    issues: z.array(RegistryIssueSchema),
    repos: z.array(RegistryRepoSchema),
    openrouter: z.strictObject({
      lastCheckedAt: IsoDateTimeSchema.nullable(),
      snapshot: z.array(OpenRouterSnapshotSchema),
    }),
    alerts: z.array(RegistryAlertSchema),
  })
  .superRefine((registry, ctx) => {
    const unique = (values: string[], path: string) => {
      const seen = new Set<string>();
      for (const value of values) {
        if (seen.has(value)) ctx.addIssue({ code: 'custom', path: [path], message: `Doublon : ${value}` });
        seen.add(value);
      }
    };
    unique(registry.models.map((m) => m.id), 'models');
    unique(registry.issues.map((i) => i.key), 'issues');
    unique(registry.repos.map((r) => r.repo), 'repos');
  });
export type Registry = z.infer<typeof RegistrySchema>;

export const ReviewDueSchema = z
  .strictObject({
    modelId: z.string().min(1),
    releaseDate: IsoDateSchema.nullable(),
    dueAt: IsoDateSchema.nullable(),
    reason: z.enum(['due', 'missing_release_date', 'scheduled']),
  })
  .refine(
    (entry) =>
      entry.reason === 'missing_release_date'
        ? entry.releaseDate === null && entry.dueAt === null
        : entry.dueAt !== null && (entry.releaseDate !== null) === (entry.reason === 'due'),
    { message: 'missing_release_date exige releaseDate et dueAt nuls ; due exige les deux dates ; scheduled exige dueAt seul.' },
  );
export type ReviewDue = z.infer<typeof ReviewDueSchema>;

export const StaleRuleSchema = z.strictObject({
  file: z.string().min(1),
  updatedAt: IsoDateSchema,
  ageDays: z.number().int().nonnegative(),
});
export type StaleRule = z.infer<typeof StaleRuleSchema>;

/** `research/delta.json` : uniquement ce qui exige une passe agentique ou une décision humaine. */
export const DeltaSchema = z.strictObject({
  version: z.literal(1),
  generatedAt: IsoDateTimeSchema,
  offline: z.boolean(),
  new_models: z.array(OpenRouterSnapshotSchema),
  model_changes: z.array(
    z.strictObject({
      modelId: z.string().min(1),
      openrouterId: z.string().min(1),
      field: z.enum(['contextLength', 'inputPerM', 'outputPerM']),
      before: z.number().nullable(),
      after: z.number().nullable(),
    }),
  ),
  closed_issues: z.array(
    z.strictObject({
      key: z.string().min(1),
      url: HttpsUrlSchema,
      stateReason: z.string().nullable(),
      closedAt: IsoDateTimeSchema.nullable(),
      modelIds: z.array(z.string().min(1)),
      ruleRefs: z.array(z.string().min(1)).default([]),
    }),
  ),
  stale_cards: z.array(
    z.strictObject({
      modelId: z.string().min(1),
      lastVerifiedAt: IsoDateSchema.nullable(),
      ageDays: z.number().int().nonnegative().nullable(),
      reason: z.enum(['never_verified', 'older_than_threshold']),
    }),
  ),
  reviews_due: z.array(ReviewDueSchema).default([]),
  stale_rules: z.array(StaleRuleSchema).default([]),
  harness_releases: z.array(
    z.strictObject({
      repo: RepoSchema,
      previousTag: z.string().nullable(),
      tag: z.string().min(1),
      publishedAt: IsoDateTimeSchema,
      url: HttpsUrlSchema,
    }),
  ),
  /** Vérifications qui ont échoué : jamais assimilées à « rien à signaler ». */
  errors: z.array(z.strictObject({ target: z.string().min(1), message: z.string().min(1) })),
});
export type Delta = z.infer<typeof DeltaSchema>;
