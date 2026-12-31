import type React from 'react';
import type { ProjectContextInput } from '../../engine/companion';
import {
  getDiscouragedLeadHarnesses,
  getEffectiveHarness,
  rankLeadCandidates,
} from '../../engine/ranking';
import type { EffortLevel, GeneratorConfig, ModelSpec, Orchestrator } from '../../types/schema';

/** Taille maximale acceptée pour un fichier de configuration importé. */
export const MAX_IMPORT_BYTES = 1_000_000;

// ---------------------------------------------------------------------------
// Choix du meilleur Lead actif (M-07)
// ---------------------------------------------------------------------------
const EFFORT_PREFIX_RE = /^(none|minimal|low|medium|high|xhigh|max)\b/;

/** Phrase du moteur (Markdown, minuscule initiale) affichée en texte d'interface. */
export function asUiText(text: string): string {
  const plain = text.replace(/`/g, '');
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/** Effort Lead supporté (et non déconseillé si possible) : recommandé Lead, sinon défaut du modèle. */
export function pickLeadEffort(model: ModelSpec): EffortLevel {
  const avoided = new Set(model.avoidEfforts.map((a) => a.effort));
  const usable = (e: EffortLevel) => model.supportedEfforts.includes(e) && !avoided.has(e);
  const recommended = model.recommendedEfforts.lead?.trim().match(EFFORT_PREFIX_RE)?.[1] as
    | EffortLevel
    | undefined;
  if (recommended && usable(recommended)) return recommended;
  if (usable(model.defaultEffort)) return model.defaultEffort;
  return (
    model.supportedEfforts.find(usable) ??
    (model.supportedEfforts.includes(model.defaultEffort)
      ? model.defaultEffort
      : (model.supportedEfforts[0] ?? model.defaultEffort))
  );
}

export type LeadSuggestion =
  | {
      kind: 'ok';
      model: ModelSpec;
      effort: EffortLevel;
      /** Le modèle retenu est sur un harnais effectif déconseillé en Lead. */
      onDiscouragedHarness: boolean;
      /** Premier candidat sur un harnais autorisé, s'il diffère du modèle retenu (forcément sous-dimensionné). */
      firstAllowed: ModelSpec | null;
    }
  | { kind: 'none'; reason: string };

/**
 * Meilleur Lead parmi les modèles cochés : premier de `rankLeadCandidates` (moteur, seule source du
 * classement : harnais bloqués exclus, Leads faibles et harnais déconseillés rétrogradés).
 */
export function suggestBestActiveLead(
  routableModels: readonly ModelSpec[],
  orchestrator: Orchestrator,
): LeadSuggestion {
  const ranked = rankLeadCandidates(routableModels, orchestrator);
  const best = ranked[0];
  if (!best) {
    return {
      kind: 'none',
      reason: `Aucun modèle coché n’est utilisable en Lead sur ${orchestrator.shortName} (exécutable et hors harnais bloqué) : cochez-en un dans la section 02.`,
    };
  }
  const discouraged = getDiscouragedLeadHarnesses(orchestrator);
  const isDiscouraged = (m: ModelSpec) => {
    const h = getEffectiveHarness(m, orchestrator);
    return h !== null && discouraged.has(h);
  };
  const onDiscouragedHarness = isDiscouraged(best);
  return {
    kind: 'ok',
    model: best,
    effort: pickLeadEffort(best),
    onDiscouragedHarness,
    firstAllowed: onDiscouragedHarness ? (ranked.find((m) => !isDiscouraged(m)) ?? null) : null,
  };
}

// ---------------------------------------------------------------------------
// Messages d'erreur lisibles (pas de dump Zod)
// ---------------------------------------------------------------------------

function isSchemaError(err: unknown): err is { issues: { path: PropertyKey[]; message: string }[] } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'issues' in err &&
    Array.isArray((err as { issues: unknown }).issues)
  );
}

export function describeConfigError(err: unknown): string {
  if (err instanceof SyntaxError) {
    return 'le fichier n’est pas un JSON valide (vérifiez virgules, guillemets et accolades).';
  }
  if (isSchemaError(err)) {
    const path = (err.issues[0]?.path ?? []).map(String).join('.').slice(0, 60);
    return path
      ? `ce n’est pas une configuration Takt valide (champ « ${path} » absent ou incorrect).`
      : 'ce n’est pas une configuration Takt valide.';
  }
  return 'format de configuration non reconnu.';
}

export function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export interface PendingConfirm {
  actionLabel: string;
  confirmLabel: string;
  run: () => void;
  returnFocus: HTMLElement | null;
}

/**
 * `origin: 'zip'` : notice du pack ZIP, affichée près du bouton cliqué (en haut de page sous `lg`,
 * dans le studio à partir de `lg`). L'autre emplacement est en `display:none` : hors de l'arbre
 * d'accessibilité, la notice n'est donc annoncée qu'une fois.
 */
export type Notice = { type: 'ok' | 'err'; text: string; origin?: 'zip' };

/** Demande de confirmation avant une action si une alerte critique est active. */
export type GuardedAction = (
  event: React.MouseEvent<HTMLElement>,
  actionLabel: string,
  confirmLabel: string,
  run: () => void,
) => void;

/** Lien affiché pour copie manuelle, avec l'état pour lequel il a été généré. */
export interface ShareFallback {
  url: string;
  config: GeneratorConfig;
  projectContext: ProjectContextInput;
  includeContext: boolean;
}

export type UpdateConfig = (patch: Partial<GeneratorConfig>) => void;

/** Copie et téléchargement, avec la clé du dernier élément copié ou téléchargé. */
export interface FileActions {
  copiedKey: string | null;
  downloadedKey: string | null;
  guarded: GuardedAction;
  copyText: (text: string, key: string, what: string) => Promise<boolean>;
  downloadText: (content: string, fileName: string, mime: string, key: string) => boolean;
}
