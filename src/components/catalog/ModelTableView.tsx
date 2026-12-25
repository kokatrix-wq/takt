import { Fragment } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cardHref } from '../../cardLink';
import { getCardMeta } from '../../data/cards';
import type { RoleId } from '../../types/schema';
import { HARNESS_STYLES } from '../harnessStyles';
import type { SortDir, SortKey } from './filters';
import {
  CompareToggle,
  ConfigToggle,
  ContextSummary,
  OpenBugsBadge,
  StatusBadge,
  VerifiedBadge,
  cardTriggerId,
  modelName,
  type ModelGroup,
  type ModelListProps,
} from './ModelBadges';
import { HARNESS_META, ROLE_COLUMNS } from './roles';
import { RoleHeaderCell } from './RoleHeaderCell';
import { ScoreCell } from './ScoreCell';

interface ModelTableViewProps extends ModelListProps {
  groups: ModelGroup[];
  highlightedRole: RoleId | null;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
}

const COLUMN_COUNT = ROLE_COLUMNS.length + 4;
const TH = 'border-b border-border bg-bg px-3 py-3 text-left align-bottom font-semibold';

export function ModelTableView({
  groups,
  highlightedRole,
  sortKey,
  sortDir,
  onSort,
  enabledSet,
  onToggleModelInConfig,
  compareIds,
  onToggleCompare,
}: ModelTableViewProps) {
  const contextSorted = sortKey === 'reliableContext';
  const ContextSortIcon = !contextSorted ? ArrowUpDown : sortDir === 'desc' ? ArrowDown : ArrowUp;

  return (
    // Dès `xl` le tableau tient en largeur : la page est le seul défilement et l'en-tête colle sous le
    // bandeau. En dessous, défilement horizontal avec première colonne figée.
    <div className="overflow-x-auto xl:overflow-visible">
      <table
        aria-label="Catalogue des modèles : notes par rôle, contexte fiable, bugs et vérification"
        className="w-full min-w-[1080px] border-separate border-spacing-0 text-left text-sm xl:min-w-0"
      >
        <thead className="z-20 bg-bg xl:sticky xl:top-[var(--takt-header-h)]">
          <tr className="text-[13px] text-ink-secondary">
            <th scope="col" className={`sticky left-0 z-10 xl:static ${TH}`}>
              Modèle
            </th>
            {ROLE_COLUMNS.map((role) => (
              <RoleHeaderCell key={role.id} role={role} sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            ))}
            <th
              scope="col"
              aria-sort={contextSorted ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
              className={TH}
            >
              <button
                type="button"
                onClick={() => onSort('reliableContext')}
                className={`-ml-1.5 inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 py-1 transition ${
                  contextSorted ? 'bg-action-surface text-action-text' : 'text-ink-strong hover:bg-white/[0.06]'
                }`}
              >
                Contexte fiable
                <ContextSortIcon
                  className={`h-3 w-3 ${contextSorted ? '' : 'opacity-50'}`}
                  aria-hidden="true"
                />
              </button>
            </th>
            <th scope="col" className={TH}>
              Bugs et vérification
            </th>
            <th scope="col" className={TH}>
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group.id}>
              {group.notice && (
                <tr>
                  <td
                    colSpan={COLUMN_COUNT}
                    className="border-b border-border-subtle bg-surface-active px-4 py-3 text-sm text-ink-secondary"
                  >
                    <p className="sticky left-4 max-w-[min(110ch,78vw)] border-l-2 border-dashed border-warning/60 pl-3">
                      {group.notice}
                    </p>
                  </td>
                </tr>
              )}
              {group.models.map((m) => {
                const meta = getCardMeta(m.id);
                const compared = compareIds.includes(m.id);
                const cell = 'border-b border-border-subtle py-2.5 align-top';
                return (
                  <tr
                    key={m.id}
                    // Confort souris ; au clavier, l'accès passe par le lien du nom.
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('a, button')) return;
                      window.location.hash = cardHref(m.id);
                    }}
                    className={`cursor-pointer transition ${
                      compared ? 'bg-action-surface/35 hover:bg-action-surface/50' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    <th
                      scope="row"
                      className={`sticky left-0 z-10 max-w-[180px] px-3 text-left font-normal sm:max-w-none xl:static xl:bg-transparent ${cell} ${
                        compared ? 'bg-action-surface' : 'bg-surface'
                      }`}
                    >
                      <a
                        id={cardTriggerId(m.id)}
                        href={cardHref(m.id)}
                        className="rounded font-semibold text-ink underline-offset-4 hover:underline"
                      >
                        {modelName(m)}
                      </a>
                      <div className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${HARNESS_STYLES[m.harness].dot}`}
                            aria-hidden="true"
                          />
                          {HARNESS_META.get(m.harness)?.name ?? m.harness}
                        </span>
                        <span>{m.provider}</span>
                      </div>
                    </th>
                    {ROLE_COLUMNS.map((role) => (
                      <td key={role.id} className={`px-1 text-center ${cell}`}>
                        <ScoreCell
                          value={m.scores[role.id]}
                          highlighted={sortKey === role.id || highlightedRole === role.id}
                        />
                      </td>
                    ))}
                    <td className={`max-w-[230px] px-3 ${cell}`}>
                      <ContextSummary model={m} dense />
                    </td>
                    <td className={`px-3 ${cell}`}>
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={m.cardStatus} />
                        <OpenBugsBadge count={meta?.openBugs ?? 0} />
                        <VerifiedBadge date={meta?.lastVerifiedAt ?? null} />
                      </div>
                    </td>
                    <td className={`px-3 ${cell}`}>
                      <div className="flex flex-col items-stretch gap-1.5">
                        <ConfigToggle model={m} enabled={enabledSet.has(m.id)} onToggle={onToggleModelInConfig} />
                        <CompareToggle model={m} compareIds={compareIds} onToggleCompare={onToggleCompare} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
