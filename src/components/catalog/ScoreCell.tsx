import { UNMEASURED_SHORT } from '../../engine/ranking';
import type { ScoreFlags } from '../../types/schema';

export const UNMEASURED_LABEL = 'Non mesuré';

export const borderlineLabel = (neighbours: readonly number[]) => `Limite avec ${neighbours.join(' et ')}`;

export function ScoreCell({
  value,
  flags,
  highlighted = false,
}: {
  value: number;
  flags?: ScoreFlags;
  highlighted?: boolean;
}) {
  const unmeasured = flags?.unmeasured === true;
  const note = unmeasured
    ? UNMEASURED_LABEL
    : flags?.borderlineWith
      ? borderlineLabel(flags.borderlineWith)
      : undefined;
  const cls = unmeasured
    ? 'border-dashed border-ink-muted text-xs text-ink-secondary'
    : value >= 5
      ? 'bg-score-5-bg text-score-5-text border-score-5-border text-sm font-semibold'
      : value === 4
        ? 'bg-score-4-bg text-score-4-text border-score-4-border text-sm'
        : value === 3
          ? 'bg-score-3-bg text-score-3-text border-score-3-border text-sm'
          : 'bg-score-low-bg text-score-low-text border-score-low-border text-sm';
  return (
    <span
      title={note}
      className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border tabular-nums transition ${cls} ${
        highlighted ? 'ring-2 ring-action/60 ring-offset-1 ring-offset-surface' : ''
      }`}
    >
      {unmeasured ? <span aria-hidden="true">{UNMEASURED_SHORT}</span> : value}
      {note && <span className="sr-only">{unmeasured ? note : `, ${note.toLowerCase()}`}</span>}
    </span>
  );
}

/** Note écrite en texte (« 4/5 » ou « n.m. »), avec le même signalement que la case. */
export function ScoreText({ value, flags }: { value: number; flags?: ScoreFlags }) {
  if (flags?.unmeasured) {
    return (
      <span title={UNMEASURED_LABEL} className="relative">
        <span aria-hidden="true">{UNMEASURED_SHORT}</span>
        <span className="sr-only">{UNMEASURED_LABEL}</span>
      </span>
    );
  }
  const note = flags?.borderlineWith ? borderlineLabel(flags.borderlineWith) : undefined;
  return (
    <span title={note} className="relative">
      {value}/5
      {note && <span className="sr-only">, {note.toLowerCase()}</span>}
    </span>
  );
}
