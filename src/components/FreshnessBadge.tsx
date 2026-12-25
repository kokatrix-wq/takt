import catalogMeta from '../data/catalog-meta.json';

export interface FreshnessMeta {
  /** `null` tant que le radar n'a jamais tourné. */
  lastRadarAt: string | null;
  counts: { verified: number; issuesTracked: number };
}

/** Fraîcheur du catalogue : dernier radar, fiches vérifiées, issues suivies. */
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
      <span>Radar : {meta.lastRadarAt ?? 'jamais lancé'}</span>
      <span>
        {verified} {verified > 1 ? 'fiches vérifiées' : 'fiche vérifiée'} · {issuesTracked}{' '}
        {issuesTracked > 1 ? 'issues suivies' : 'issue suivie'}
      </span>
    </div>
  );
}
