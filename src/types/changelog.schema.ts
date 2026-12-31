import { z } from 'zod';
// Extension `.ts` explicite : ce module est aussi chargé par Node (scripts/changelog.mjs).
import { IsoDateSchema } from './model-card.schema.ts';
import { RoleIdSchema } from './schema.ts';

export const ChangelogTypeSchema = z.enum(['new_model', 'score', 'bug_fixed', 'status', 'scale']);
export type ChangelogType = z.infer<typeof ChangelogTypeSchema>;

const NonEmptySchema = z.string().trim().min(1);

export const ChangelogEntrySchema = z
  .strictObject({
    date: IsoDateSchema,
    type: ChangelogTypeSchema,
    model: NonEmptySchema.nullable(),
    role: RoleIdSchema.nullable(),
    before: NonEmptySchema.nullable(),
    after: NonEmptySchema.nullable(),
    summary: NonEmptySchema,
  })
  .superRefine((entry, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (entry.type === 'scale') {
      if (entry.model !== null) fail('model', 'Un changement d’échelle est global (model: null)');
      if (entry.role !== null) fail('role', 'Un changement d’échelle ne vise pas un seul rôle');
      return;
    }
    if (entry.model === null) fail('model', 'Un mouvement hors échelle doit nommer un modèle');
    if (entry.type === 'score' && entry.role === null) fail('role', 'Une note modifiée doit indiquer son rôle');
    if (entry.type !== 'score' && entry.role !== null) fail('role', 'Seule une note modifiée porte un rôle');
    if (entry.type === 'new_model' && entry.before !== null) fail('before', 'Un nouveau modèle n’a pas de valeur avant');
    if (entry.type !== 'new_model' && (entry.before === null || entry.after === null)) {
      fail('before', 'Avant et après sont requis pour ce mouvement');
    }
  });
export type ChangelogEntry = z.infer<typeof ChangelogEntrySchema>;

export const ChangelogDataSchema = z.strictObject({
  updatedAt: IsoDateSchema,
  entries: z.array(ChangelogEntrySchema),
});
export type ChangelogData = z.infer<typeof ChangelogDataSchema>;

/** Résumé minimal embarqué au démarrage (page d'accueil et en-tête) sans charger tout l'historique. */
export const ChangelogLatestSchema = z.strictObject({
  updatedAt: IsoDateSchema,
  totalCount: z.number().int().nonnegative(),
  latest: ChangelogEntrySchema.nullable(),
});
export type ChangelogLatest = z.infer<typeof ChangelogLatestSchema>;
