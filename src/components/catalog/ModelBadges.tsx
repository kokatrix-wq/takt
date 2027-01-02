import { AlertTriangle, Archive, BadgeCheck, CalendarCheck, CalendarX, Check, Eye, GitCompareArrows, Plus } from 'lucide-react';
import { getCardMeta, type CardMeta } from '../../data/cards';
import type { HarnessId, ModelSpec } from '../../types/schema';
import { HARNESS_STYLES } from '../harnessStyles';
import type { StatusFilter } from './filters';
import { formatDate, plural } from './format';
import { HARNESS_META, MAX_COMPARE } from './roles';

const BADGE = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium';

export const STATUS_LABELS: Record<StatusFilter, string> = {
  reviewed: 'Revue croisée',
  watch: 'En observation',
  legacy: 'Ancienne génération',
};

/** Lien d'ouverture de la fiche dans la liste : reçoit le focus à la fermeture. */
export const cardTriggerId = (modelId: string) => `card-trigger-${modelId}`;

export function modelName(model: ModelSpec): string {
  return getCardMeta(model.id)?.name ?? model.name ?? model.id;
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

export function VerifiedBadge({ date, compact = false }: { date: string | null; compact?: boolean }) {
  if (date) {
    const formatted = formatDate(date, 'short');
    return (
      <span
        title={compact ? `Fiche vérifiée le ${formatted}` : undefined}
        className={`${BADGE} border-border-strong bg-surface-active text-ink-strong`}
      >
        <CalendarCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
        {compact ? formatted : `Fiche vérifiée le ${formatted}`}
      </span>
    );
  }
  return (
    <span
      title={compact ? 'Vérification non documentée' : undefined}
      className={`${BADGE} border-dashed border-border-strong text-ink-muted`}
    >
      <CalendarX className="h-3 w-3 shrink-0" aria-hidden="true" />
      {compact ? 'Non vérifiée' : 'Vérification non documentée'}
    </span>
  );
}

/** État de la revue croisée des notes, puis « Ancienne génération » s'il y a lieu. */
export function StatusBadge({ meta }: { meta: CardMeta | undefined }) {
  if (!meta) return null;
  return (
    <>
      {meta.reviewedAt ? (
        <span
          title={`Notes revues à partir d’une recherche dédiée du ${formatDate(meta.reviewedAt, 'short')}`}
          className={`${BADGE} border-action/40 bg-action-surface text-action-text-strong`}
        >
          <BadgeCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
          {STATUS_LABELS.reviewed}
        </span>
      ) : (
        <span
          title={meta.observation ?? 'Notes provisoires : pas encore de recherche dédiée ni de revue croisée'}
          className={`${BADGE} border-info/35 bg-info/15 text-info-text`}
        >
          <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
          {STATUS_LABELS.watch}
        </span>
      )}
      {meta.status === 'legacy' && (
        <span className={`${BADGE} border-border-strong bg-surface-active text-ink-muted`}>
          <Archive className="h-3 w-3 shrink-0" aria-hidden="true" />
          {STATUS_LABELS.legacy}
        </span>
      )}
    </>
  );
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
  'group inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[13px] font-medium transition duration-150 ease-out';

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
      className={`${ACTION} cursor-pointer ${
        enabled
          ? 'border-action/55 bg-action-surface text-action-text-strong hover:-translate-y-px hover:border-action hover:bg-action/25 hover:text-ink hover:shadow-[0_4px_14px_-4px_rgba(0,195,123,0.4)] active:translate-y-0 active:scale-[0.98] active:bg-action/20 active:shadow-none'
          : 'border-border bg-surface text-ink-strong hover:-translate-y-px hover:border-action/70 hover:bg-action-surface/65 hover:text-action-text-strong hover:shadow-[0_4px_14px_-4px_rgba(0,195,123,0.32)] active:translate-y-0 active:scale-[0.98] active:bg-action-surface/85 active:shadow-none'
      } ${className}`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ease-out ${
          enabled
            ? 'text-action-text group-hover:scale-110 group-hover:text-action-text-strong'
            : 'text-ink-secondary group-hover:rotate-90 group-hover:scale-110 group-hover:text-action-text'
        }`}
        aria-hidden="true"
      />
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
          ? 'cursor-pointer border-action bg-action font-semibold text-action-ink hover:-translate-y-px hover:border-action-hover hover:bg-action-hover hover:shadow-[0_4px_16px_-4px_rgba(0,210,148,0.5)] active:translate-y-0 active:scale-[0.98] active:bg-action active:shadow-none'
          : full
            ? 'cursor-not-allowed border-border-subtle text-ink-muted opacity-55'
            : 'cursor-pointer border-border bg-surface/60 text-ink-secondary hover:-translate-y-px hover:border-border-strong hover:bg-surface-active hover:text-ink hover:shadow-[0_4px_14px_-4px_rgba(255,255,255,0.14)] active:translate-y-0 active:scale-[0.98] active:bg-surface active:shadow-none'
      }`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${
          full
            ? ''
            : selected
              ? 'transition-transform duration-150 ease-out group-hover:scale-110'
              : 'transition-transform duration-150 ease-out group-hover:scale-110 group-hover:text-action-text'
        }`}
        aria-hidden="true"
      />
      {selected ? 'Sélectionné' : 'Comparer'}
    </button>
  );
}

export interface ModelListProps extends CompareControls {
  enabledSet: ReadonlySet<string>;
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
}
