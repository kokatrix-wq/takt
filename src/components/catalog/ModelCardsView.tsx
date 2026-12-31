import { ArrowRight } from 'lucide-react';
import { cardHref } from '../../cardLink';
import { getCardMeta } from '../../data/cards';
import type { ModelSpec, RoleId } from '../../types/schema';
import { HARNESS_STYLES } from '../harnessStyles';
import { formatApiPrice, formatSpeed } from './format';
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
  const compared = compareIds.includes(m.id);
  return (
    <article
      className={`flex min-w-0 flex-col gap-3 rounded-xl border p-4 transition-colors duration-150 ${
        compared
          ? 'border-action/65 bg-action-surface/45 ring-1 ring-action/30'
          : `bg-bg ${HARNESS_STYLES[m.harness].catalogCard}`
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
        <StatusBadge meta={meta} />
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
              <ScoreCell
                value={m.scores[role.id]}
                flags={m.scoreFlags?.[role.id]}
                highlighted={highlightedRole === role.id}
              />
            </dd>
          </div>
        ))}
      </dl>
      <div>
        <h5 className="mb-0.5 text-xs font-semibold text-ink-muted">Contexte fiable</h5>
        <ContextSummary model={m} />
      </div>
      <dl className="grid grid-cols-2 gap-x-3 border-t border-border-subtle/70 pt-2 text-[13px] tabular-nums">
        <div className="min-w-0">
          <dt className="text-xs font-semibold text-ink-muted">Prix API (E / S)</dt>
          <dd
            title="Prix API standard entrée / sortie par million de tokens"
            className={
              meta?.apiInputPerM === null && meta?.apiOutputPerM === null ? 'text-ink-muted' : 'text-ink'
            }
          >
            {formatApiPrice(meta?.apiInputPerM ?? null, meta?.apiOutputPerM ?? null)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-semibold text-ink-muted">Vitesse</dt>
          <dd className={meta?.speedTokPerSec === null ? 'text-ink-muted' : 'text-ink'}>
            {formatSpeed(meta?.speedTokPerSec ?? null)}
          </dd>
        </div>
      </dl>
      <p className="line-clamp-4 text-[13px] leading-relaxed text-ink-secondary">{m.rationale}</p>
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <a
          href={cardHref(m.id)}
          aria-label={`Ouvrir la fiche ${modelName(m)}`}
          className="group inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border-strong bg-surface-active px-2.5 py-1.5 text-[13px] font-semibold text-ink transition duration-150 ease-out hover:-translate-y-px hover:border-ink-muted hover:bg-white/[0.11] hover:text-white hover:shadow-[0_4px_14px_-4px_rgba(255,255,255,0.18)] active:translate-y-0 active:scale-[0.98] active:bg-white/[0.07] active:shadow-none"
        >
          Fiche
          <ArrowRight
            className="h-3.5 w-3.5 shrink-0 text-ink-secondary transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-ink"
            aria-hidden="true"
          />
        </a>
        <ConfigToggle model={m} enabled={enabledSet.has(m.id)} onToggle={onToggleModelInConfig} />
        <CompareToggle model={m} compareIds={compareIds} onToggleCompare={onToggleCompare} />
      </div>
    </article>
  );
}

export function ModelCardsView({
  models,
  highlightedRole,
  ...list
}: ModelListProps & { models: readonly ModelSpec[]; highlightedRole: RoleId | null }) {
  return (
    <div className="p-3 sm:p-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {models.map((m) => (
          <ModelCardTile key={m.id} model={m} highlightedRole={highlightedRole} {...list} />
        ))}
      </div>
    </div>
  );
}
