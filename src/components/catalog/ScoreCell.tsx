export function ScoreCell({ value, highlighted = false }: { value: number; highlighted?: boolean }) {
  const cls =
    value >= 5
      ? 'bg-score-5-bg text-score-5-text border-score-5-border font-semibold'
      : value === 4
        ? 'bg-score-4-bg text-score-4-text border-score-4-border'
        : value === 3
          ? 'bg-score-3-bg text-score-3-text border-score-3-border'
          : 'bg-score-low-bg text-score-low-text border-score-low-border';
  return (
    <span
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-sm tabular-nums transition ${cls} ${
        highlighted ? 'ring-2 ring-action/60 ring-offset-1 ring-offset-surface' : ''
      }`}
    >
      {value}
    </span>
  );
}
