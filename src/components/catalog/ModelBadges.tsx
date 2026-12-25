import { AlertTriangle, Archive, CalendarCheck, CalendarX, Check, Eye, GitCompareArrows, Plus } from 'lucide-react';
import { getCardMeta } from '../../data/cards';
import type { HarnessId, ModelSpec } from '../../types/schema';
import { HARNESS_STYLES } from '../harnessStyles';
import type { CardStatus } from './filters';
import { formatDate, plural } from './format';
import { HARNESS_META, MAX_COMPARE } from './roles';

const BADGE = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium';

export const STATUS_LABELS: Record<CardStatus, string> = {
  active: 'Actif',
  watch_j7: 'En observation (J+7)',
  legacy: 'Ancienne génération',
};

/** Lien d'ouverture de la fiche dans la liste : reçoit le focus à la fermeture. */
export const cardTriggerId = (modelId: string) => `card-trigger-${modelId}`;

export function modelName(model: ModelSpec): string {
  return getCardMeta(model.id)?.name ?? model.id;
}

export function HarnessTag({ harness, label }: { harness: HarnessId; label?: string }) {
  const style = HARNESS_STYLES[harness];
  return (
    <span className={`${BADGE} ${style.pill}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
      {label ?? HARNESS_META.get(harness)?.name ?? harness}
    </span>
  );
}

export function VerifiedBadge({ date }: { date: string | null }) {
  return date ? (
    <span className={`${BADGE} border-border-strong bg-surface-active text-ink-strong`}>
      <CalendarCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
      Vérifié le {formatDate(date, 'short')}
    </span>
  ) : (
    <span className={`${BADGE} border-dashed border-border-strong text-ink-muted`}>
      <CalendarX className="h-3 w-3 shrink-0" aria-hidden="true" />
      Vérification non documentée
    </span>
  );
}

/** Rien pour `active`, le cas courant. */
export function StatusBadge({ status }: { status: CardStatus | undefined }) {
  if (status === 'watch_j7') {
    return (
      <span className={`${BADGE} border-info/35 bg-info/15 text-info-text`}>
        <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
        {STATUS_LABELS.watch_j7}
      </span>
    );
  }
  if (status === 'legacy') {
    return (
      <span className={`${BADGE} border-border-strong bg-surface-active text-ink-muted`}>
        <Archive className="h-3 w-3 shrink-0" aria-hidden="true" />
        {STATUS_LABELS.legacy}
      </span>
    );
  }
  return null;
}

export function OpenBugsBadge({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className={`${BADGE} border-danger/35 bg-danger/15 text-danger-text`}>
      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
      {plural(count, 'bug ouvert', 'bugs ouverts')}
    </span>
  );
}

/**
 * Contexte fiable, annoncé et falaise. Un seuil `null` est signalé, jamais ramené à 0.
 * `dense` coupe les libellés longs (texte entier au survol et dans la fiche).
 */
export function ContextSummary({ model, dense = false }: { model: ModelSpec; dense?: boolean }) {
  return (
    <div className="text-[13px] tabular-nums">
      <div
        title={dense ? model.reliableContextLabel : undefined}
        className={`${dense ? 'line-clamp-2' : ''} ${
          model.reliableContextK === null
            ? 'border-l-2 border-dashed border-border-strong pl-2 text-ink-secondary'
            : 'text-ink'
        }`}
      >
        {model.reliableContextLabel}
      </div>
      <div
        title={dense ? model.announcedContextLabel : undefined}
        className={`mt-0.5 text-ink-muted ${dense ? 'line-clamp-1' : ''}`}
      >
        Annoncé : {model.announcedContextLabel}
      </div>
      {model.pricingCliffK !== null && (
        <div className="mt-0.5 text-danger-text">Falaise tarifaire &gt;{model.pricingCliffK}K</div>
      )}
    </div>
  );
}

const ACTION =
  'inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[13px] font-medium transition';

interface ConfigToggleProps {
  model: ModelSpec;
  enabled: boolean;
  onToggle: (modelId: string, harness: HarnessId) => void;
  className?: string;
}

export function ConfigToggle({ model, enabled, onToggle, className = '' }: ConfigToggleProps) {
  const Icon = enabled ? Check : Plus;
  return (
    <button
      type="button"
      onClick={() => onToggle(model.id, model.harness)}
      aria-pressed={enabled}
      aria-label={`${modelName(model)} dans ma pile`}
      title={enabled ? 'Retirer du Configurateur .md' : 'Ajouter au Configurateur .md'}
      className={`${ACTION} ${
        enabled
          ? 'border-action/50 bg-action-surface text-action-text-strong hover:border-action'
          : 'border-border bg-surface text-ink-strong hover:border-action/60'
      } ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {enabled ? 'Dans ma pile' : 'Ma pile'}
    </button>
  );
}

export interface CompareControls {
  compareIds: readonly string[];
  onToggleCompare: (modelId: string) => void;
}

export function CompareToggle({ model, compareIds, onToggleCompare }: CompareControls & { model: ModelSpec }) {
  const selected = compareIds.includes(model.id);
  const full = !selected && compareIds.length >= MAX_COMPARE;
  const Icon = selected ? Check : GitCompareArrows;
  return (
    <button
      type="button"
      disabled={full}
      onClick={() => onToggleCompare(model.id)}
      aria-pressed={selected}
      aria-label={`Comparer ${modelName(model)}`}
      title={full ? `Maximum ${MAX_COMPARE} modèles en comparaison simultanée` : undefined}
      className={`${ACTION} ${
        selected
          ? 'border-action bg-action text-action-ink'
          : full
            ? 'cursor-not-allowed border-border-subtle text-ink-muted opacity-55'
            : 'border-border text-ink-secondary hover:border-border-strong hover:text-ink'
      }`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {selected ? 'Sélectionné' : 'Comparer'}
    </button>
  );
}

export interface ModelListProps extends CompareControls {
  enabledSet: ReadonlySet<string>;
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
}

/** Lot de modèles affichés ensemble ; `notice` explique pourquoi le lot est à part. */
export interface ModelGroup {
  id: string;
  notice: string | null;
  models: ModelSpec[];
}
