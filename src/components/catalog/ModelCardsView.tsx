import { ArrowRight } from 'lucide-react';
import { cardHref } from '../../cardLink';
import { getCardMeta } from '../../data/cards';
import type { ModelSpec, RoleId } from '../../types/schema';
import {
  CompareToggle,
  ConfigToggle,
  ContextSummary,
  HarnessTag,
  OpenBugsBadge,
  StatusBadge,
  VerifiedBadge,
  cardTriggerId,
  modelName,
  type ModelGroup,
  type ModelListProps,
} from './ModelBadges';
import { ROLE_COLUMNS } from './roles';
import { ScoreCell } from './ScoreCell';

function ModelCardTile({
  model: m,
  highlightedRole,
  enabledSet,
  onToggleModelInConfig,
  compareIds,
  onToggleCompare,
}: ModelListProps & { model: ModelSpec; highlightedRole: RoleId | null }) {
  const meta = getCardMeta(m.id);
  return (
    <article
      className={`flex min-w-0 flex-col gap-3 rounded-xl border p-4 ${
        compareIds.includes(m.id) ? 'border-action/55 bg-action-surface/35' : 'border-border bg-bg'
      }`}
    >
      <div className="min-w-0">
        <h4 className="text-base font-semibold text-ink">
          <a
            id={cardTriggerId(m.id)}
            href={cardHref(m.id)}
            className="rounded underline-offset-4 [overflow-wrap:anywhere] hover:underline"
          >
            {modelName(m)}
          </a>
        </h4>
        <p className="font-mono text-xs text-ink-muted [overflow-wrap:anywhere]">
          {m.id} · {m.provider}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <HarnessTag harness={m.harness} />
        <StatusBadge status={m.cardStatus} />
        <OpenBugsBadge count={meta?.openBugs ?? 0} />
        <VerifiedBadge date={meta?.lastVerifiedAt ?? null} />
      </div>
      <dl className="grid grid-cols-4 gap-x-1 gap-y-2 sm:grid-cols-7">
        {ROLE_COLUMNS.map((role) => (
          <div key={role.id} className="flex min-w-0 flex-col-reverse items-center gap-1 text-center">
            <dt className="text-xs leading-tight text-ink-muted" title={role.fullLabel}>
              {role.tinyHeader}
            </dt>
            <dd>
              <ScoreCell value={m.scores[role.id]} highlighted={highlightedRole === role.id} />
            </dd>
          </div>
        ))}
      </dl>
      <div>
        <h5 className="mb-0.5 text-xs font-semibold text-ink-muted">Contexte fiable</h5>
        <ContextSummary model={m} />
      </div>
      <p className="line-clamp-4 text-[13px] leading-relaxed text-ink-secondary">{m.rationale}</p>
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <a
          href={cardHref(m.id)}
          aria-label={`Ouvrir la fiche ${modelName(m)}`}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border-strong bg-surface-active px-2.5 py-1.5 text-[13px] font-semibold text-ink transition hover:border-ink-muted"
        >
          Fiche
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
        <ConfigToggle model={m} enabled={enabledSet.has(m.id)} onToggle={onToggleModelInConfig} />
        <CompareToggle model={m} compareIds={compareIds} onToggleCompare={onToggleCompare} />
      </div>
    </article>
  );
}

export function ModelCardsView({
  groups,
  highlightedRole,
  ...list
}: ModelListProps & { groups: ModelGroup[]; highlightedRole: RoleId | null }) {
  return (
    <div className="space-y-5 p-3 sm:p-4">
      {groups.map((group) => (
        <div key={group.id}>
          {group.notice && (
            <p className="mb-3 border-l-2 border-dashed border-warning/60 pl-3 text-sm text-ink-secondary">
              {group.notice}
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {group.models.map((m) => (
              <ModelCardTile key={m.id} model={m} highlightedRole={highlightedRole} {...list} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
