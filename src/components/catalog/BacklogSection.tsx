import { BACKLOG_MODELS } from '../../data/cards';
import { HARNESS_STYLES } from '../harnessStyles';
import { CompareToggle, ConfigToggle, ContextSummary, HarnessTag, modelName, type ModelListProps } from './ModelBadges';
import { ROLE_COLUMNS } from './roles';
import { ScoreCell } from './ScoreCell';

export const backlogEntryId = (modelId: string) => `backlog-${modelId}`;

/** Modèles pas encore documentés : utilisables dans le Configurateur, sans fiche détaillée. */
export function BacklogSection({ enabledSet, onToggleModelInConfig, compareIds, onToggleCompare }: ModelListProps) {
  return (
    <section
      aria-labelledby="backlog-title"
      className="mt-8 rounded-xl border border-dashed border-border-strong p-4"
    >
      <h3 id="backlog-title" className="text-base font-semibold text-ink">
        Pas encore documentés ({BACKLOG_MODELS.length})
      </h3>
      <p className="mt-1 text-sm text-ink-muted">
        Notes provisoires, sans fiche détaillée : ces modèles rejoindront la liste principale après leur étude. Les filtres ci-dessus ne s’y appliquent pas.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {BACKLOG_MODELS.map((m) => {
          const compared = compareIds.includes(m.id);
          return (
            <article
              key={m.id}
              id={backlogEntryId(m.id)}
              tabIndex={-1}
              className={`min-w-0 space-y-3 rounded-lg border p-4 transition-colors duration-150 ${
                compared
                  ? 'border-action/65 bg-action-surface/45 ring-1 ring-action/30'
                  : `bg-surface/80 ${HARNESS_STYLES[m.harness].catalogCard}`
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">{modelName(m)}</h4>
                <span className="text-[13px] text-ink-muted [overflow-wrap:anywhere]">
                  {m.provider} · <span className="font-mono">{m.id}</span>
                </span>
                <HarnessTag harness={m.harness} />
              </div>
              <dl className="grid grid-cols-4 gap-x-1 gap-y-2 sm:grid-cols-7">
                {ROLE_COLUMNS.map((role) => (
                  <div key={role.id} className="flex min-w-0 flex-col-reverse items-center gap-1 text-center">
                    <dt className="text-xs leading-tight text-ink-muted" title={role.fullLabel}>
                      {role.tinyHeader}
                    </dt>
                    <dd>
                      <ScoreCell value={m.scores[role.id]} flags={m.scoreFlags?.[role.id]} />
                    </dd>
                  </div>
                ))}
              </dl>
              <div>
                <h5 className="mb-0.5 text-xs font-semibold text-ink-muted">Contexte fiable</h5>
                <ContextSummary model={m} />
              </div>
              <p className="text-[13px] leading-relaxed text-ink-secondary">{m.rationale}</p>
              <ul className="space-y-1.5 text-[13px] text-ink-secondary">
                {m.pitfalls.map((p) => (
                  <li key={p.id} className="border-l-2 border-warning/50 pl-2.5">
                    <strong className="text-ink">{p.summary}.</strong> {p.rule}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <ConfigToggle model={m} enabled={enabledSet.has(m.id)} onToggle={onToggleModelInConfig} />
                <CompareToggle model={m} compareIds={compareIds} onToggleCompare={onToggleCompare} />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
