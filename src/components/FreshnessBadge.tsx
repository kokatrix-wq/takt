import catalogMeta from '../data/catalog-meta.json';
import { formatDate } from './catalog/format';

export interface FreshnessMeta {
  /** `null` tant que le radar n'a jamais tourné. */
  lastRadarAt: string | null;
  counts: { verified: number; issuesTracked: number };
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
      className={`flex flex-col rounded-lg border border-border bg-surface px-2 py-0.5 text-xs leading-4 tabular-nums text-ink-secondary ${className}`}
      title="Fraîcheur du catalogue : dernier radar de veille, fiches modèles enquêtées, issues GitHub suivies"
    >
      <span>Radar : {meta.lastRadarAt ? formatDate(meta.lastRadarAt, 'short') : 'jamais lancé'}</span>
      <span>
        {verified} <span className="max-md:hidden">{verified > 1 ? 'fiches ' : 'fiche '}</span>
        {verified > 1 ? 'vérifiées' : 'vérifiée'} · {issuesTracked} {issuesTracked > 1 ? 'issues' : 'issue'}
        <span className="max-md:hidden">{issuesTracked > 1 ? ' suivies' : ' suivie'}</span>
      </span>
    </div>
  );
}
