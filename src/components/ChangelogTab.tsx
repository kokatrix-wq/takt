import { useMemo, useState } from 'react';
import { cardHref } from '../cardLink';
import { getCardMeta } from '../data/cards';
import changelogRaw from '../data/changelog.json';
import { NOTATION_PAGE } from '../navigation';
import type { ChangelogEntry, ChangelogType } from '../types/changelog.schema';
import { formatDate, plural } from './catalog/format';

type TypeFilter = 'all' | ChangelogType;

const TYPE_META: Readonly<Record<ChangelogType, { label: string; filterLabel: string; badge: string }>> = {
  new_model: {
    label: 'Nouveau modèle',
    filterLabel: 'Nouveaux modèles',
    badge: 'border-action/45 bg-action-surface text-action-text-strong',
  },
  score: {
    label: 'Note',
    filterLabel: 'Notes',
    badge: 'border-border bg-surface-active text-ink-secondary',
  },
  bug_fixed: {
    label: 'Bug corrigé',
    filterLabel: 'Bugs corrigés',
    badge: 'border-action/40 bg-action-surface/70 text-action-text',
  },
  status: {
    label: 'Statut',
    filterLabel: 'Statuts',
    badge: 'border-info/35 bg-info/15 text-info-text',
  },
  scale: {
    label: 'Échelle',
    filterLabel: 'Échelle',
    badge: 'border-warning/40 bg-warning/15 text-warning-text',
  },
};

const FILTER_ORDER: readonly ChangelogType[] = ['new_model', 'score', 'bug_fixed', 'status', 'scale'];
const DEFAULT_ENTRIES = changelogRaw.entries as readonly ChangelogEntry[];

export function ChangelogTab({ entries = DEFAULT_ENTRIES }: { entries?: readonly ChangelogEntry[] }) {
  const [filter, setFilter] = useState<TypeFilter>('all');

  const counts = useMemo(() => {
    const map: Record<ChangelogType, number> = { new_model: 0, score: 0, bug_fixed: 0, status: 0, scale: 0 };
    for (const entry of entries) map[entry.type] += 1;
    return map;
  }, [entries]);

  const latestScaleDate = useMemo(() => {
    let latest: string | null = null;
    for (const entry of entries) {
      if (entry.type === 'scale' && (latest === null || entry.date > latest)) latest = entry.date;
    }
    return latest;
  }, [entries]);

  const groups = useMemo(() => {
    const visible = filter === 'all' ? entries : entries.filter((e) => e.type === filter);
    const byDate = new Map<string, ChangelogEntry[]>();
    for (const entry of visible) {
      const list = byDate.get(entry.date);
      if (list) list.push(entry);
      else byDate.set(entry.date, [entry]);
    }
    return [...byDate.entries()];
  }, [entries, filter]);

  const visibleCount = groups.reduce((sum, [, items]) => sum + items.length, 0);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-ink">Nouveautés du catalogue</h1>
          <span role="status" className="text-[13px] tabular-nums text-ink-muted">
            {plural(visibleCount, 'mouvement')}
          </span>
        </div>
        <p className="text-sm text-ink-secondary">
          Nouveaux modèles, notes modifiées, bugs corrigés et changements de statut. Les modèles pas encore documentés n’y figurent que pour leur ajout.
        </p>

        <div role="group" aria-label="Filtrer par type de mouvement" className="flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`min-h-8 rounded-full border px-3 py-1 text-[13px] font-medium transition ${
              filter === 'all'
                ? 'border-action bg-action-surface text-action-text-strong'
                : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
            }`}
          >
            Tous ({entries.length})
          </button>
          {FILTER_ORDER.map((type) => (
            <button
              key={type}
              type="button"
              aria-pressed={filter === type}
              onClick={() => setFilter(type)}
              className={`min-h-8 rounded-full border px-3 py-1 text-[13px] font-medium transition ${
                filter === type
                  ? 'border-action bg-action-surface text-action-text-strong'
                  : 'border-border bg-surface text-ink-secondary hover:border-border-strong hover:text-ink'
              }`}
            >
              {TYPE_META[type].filterLabel} ({counts[type]})
            </button>
          ))}
        </div>
      </header>

      {groups.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface px-5 py-8 text-center text-sm text-ink-muted">
          Aucun mouvement pour ce filtre.
        </p>
      ) : (
        <div className="space-y-4">
          {groups.map(([date, items]) => (
            <section
              key={date}
              aria-labelledby={`changelog-day-${date}`}
              className="rounded-xl border border-border bg-surface"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border-subtle bg-surface-active px-4 py-2.5 rounded-t-xl">
                <h2 id={`changelog-day-${date}`} className="text-sm font-semibold text-ink">
                  <time dateTime={date}>{formatDate(date)}</time>
                </h2>
                <span className="text-xs tabular-nums text-ink-muted">{plural(items.length, 'mouvement')}</span>
              </div>
              <ul className="divide-y divide-border-subtle">
                {items.map((entry, idx) => {
                  const meta = TYPE_META[entry.type];
                  const hasCard = entry.model !== null && getCardMeta(entry.model) !== undefined;
                  const oldScale =
                    entry.type === 'score' && latestScaleDate !== null && entry.date < latestScaleDate;
                  return (
                    <li
                      key={`${entry.date}-${entry.type}-${entry.model ?? 'all'}-${entry.role ?? idx}-${idx}`}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5 text-sm"
                    >
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium ${meta.badge}`}
                      >
                        {meta.label}
                      </span>
                      <span className="min-w-0 flex-1 text-ink-strong [overflow-wrap:anywhere]">
                        {entry.summary}
                        {oldScale && (
                          <span className="ml-2 text-xs text-ink-muted">· ancienne échelle</span>
                        )}
                      </span>
                      {hasCard && entry.model && (
                        <a
                          href={cardHref(entry.model)}
                          className="shrink-0 text-[13px] font-medium text-action-text underline-offset-2 hover:text-action-text-strong hover:underline"
                        >
                          Fiche →
                        </a>
                      )}
                      {entry.type === 'scale' && (
                        <a
                          href={NOTATION_PAGE}
                          className="shrink-0 text-[13px] font-medium text-action-text underline-offset-2 hover:text-action-text-strong hover:underline"
                        >
                          Méthode →
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
