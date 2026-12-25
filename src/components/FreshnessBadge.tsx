import { useId } from 'react';
import catalogMeta from '../data/catalog-meta.json';
import { formatDate } from './catalog/format';

export interface FreshnessMeta {
  /** `null` tant que le radar n'a jamais tourné. */
  lastRadarAt: string | null;
  counts: { verified: number; issuesTracked: number };
}

/** Icône radar décorative animée en CSS pur (cercles, balayage tournant, deux échos). */
function RadarIcon() {
  const gradId = useId();
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 28 28"
      width={28}
      height={28}
      aria-hidden="true"
      focusable="false"
      className="h-7 w-7 shrink-0"
    >
      <defs>
        <linearGradient id={gradId} x1="0.1" y1="0.6" x2="0.95" y2="0.1">
          <stop offset="0%" stopColor="var(--takt-action)" stopOpacity="0" />
          <stop offset="100%" stopColor="var(--takt-action)" stopOpacity="0.38" />
        </linearGradient>
      </defs>
      {/* Fond et cercles concentriques */}
      <circle cx="14" cy="14" r="12" fill="var(--takt-action-surface)" fillOpacity="0.55" />
      <circle
        cx="14"
        cy="14"
        r="11.5"
        fill="none"
        stroke="var(--takt-action)"
        strokeOpacity="0.42"
        strokeWidth="1"
      />
      <circle
        cx="14"
        cy="14"
        r="7.5"
        fill="none"
        stroke="var(--takt-action)"
        strokeOpacity="0.24"
        strokeWidth="0.9"
      />
      <circle
        cx="14"
        cy="14"
        r="3.5"
        fill="none"
        stroke="var(--takt-action)"
        strokeOpacity="0.2"
        strokeWidth="0.8"
      />
      {/* Réticule discret */}
      <line x1="14" y1="2.5" x2="14" y2="25.5" stroke="var(--takt-action)" strokeOpacity="0.14" strokeWidth="0.75" />
      <line x1="2.5" y1="14" x2="25.5" y2="14" stroke="var(--takt-action)" strokeOpacity="0.14" strokeWidth="0.75" />
      {/* Balayage tournant */}
      <g className="takt-radar-sweep">
        <path d="M14 14 L2.89 11.02 A11.5 11.5 0 0 1 14 2.5 Z" fill={`url(#${gradId})`} />
        <line
          x1="14"
          y1="14"
          x2="14"
          y2="2.5"
          stroke="var(--takt-action-text)"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </g>
      {/* Échos synchronisés avec le passage du faisceau */}
      <circle cx="19.2" cy="8.8" r="1.4" fill="var(--takt-action-text-strong)" className="takt-radar-blip takt-radar-blip-1" />
      <circle cx="9.2" cy="18.8" r="1.15" fill="var(--takt-action-text)" className="takt-radar-blip takt-radar-blip-2" />
      <circle cx="14" cy="14" r="1.4" fill="var(--takt-action-text)" />
    </svg>
  );
}

/** Fraîcheur du catalogue : dernier radar, fiches vérifiées, issues suivies. Libellés abrégés sous `md`. */
export function FreshnessBadge({
  meta = catalogMeta,
  className = '',
}: {
  meta?: FreshnessMeta;
  className?: string;
}) {
  const { verified, issuesTracked } = meta.counts;
  return (
    <div
      className={`flex items-center gap-2.5 rounded-lg border border-border bg-surface/90 px-2.5 py-1 tabular-nums shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] ${className}`}
      title="Fraîcheur du catalogue : dernier radar de veille, fiches modèles enquêtées, issues GitHub suivies"
    >
      <RadarIcon />
      <div className="flex min-w-0 flex-col leading-tight">
        <span className="whitespace-nowrap text-xs leading-4 text-ink-muted">
          Radar :{' '}
          <span className="font-semibold text-ink">
            {meta.lastRadarAt ? formatDate(meta.lastRadarAt, 'short') : 'jamais lancé'}
          </span>
        </span>
        <span className="whitespace-nowrap text-xs leading-4 text-ink-muted">
          <span className="font-medium text-ink-secondary">{verified}</span>{' '}
          <span className="max-md:hidden">{verified > 1 ? 'fiches ' : 'fiche '}</span>
          {verified > 1 ? 'vérifiées' : 'vérifiée'}
          <span className="text-ink-muted/70" aria-hidden="true"> · </span>
          <span className="font-medium text-ink-secondary">{issuesTracked}</span>{' '}
          {issuesTracked > 1 ? 'issues' : 'issue'}
          <span className="max-md:hidden">{issuesTracked > 1 ? ' suivies' : ' suivie'}</span>
        </span>
      </div>
    </div>
  );
}
