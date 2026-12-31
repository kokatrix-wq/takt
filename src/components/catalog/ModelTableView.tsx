import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cardHref } from '../../cardLink';
import { getCardMeta } from '../../data/cards';
import type { ModelSpec, RoleId } from '../../types/schema';
import { HARNESS_STYLES } from '../harnessStyles';
import type { SortDir, SortKey } from './filters';
import { formatApiPrice, formatSpeed } from './format';
import {
  CompareToggle,
  ConfigToggle,
  ContextSummary,
  OpenBugsBadge,
  StatusBadge,
  VerifiedBadge,
  cardTriggerId,
  modelName,
  type ModelListProps,
} from './ModelBadges';
import { HARNESS_META, ROLE_COLUMNS } from './roles';
import { RoleHeaderCell } from './RoleHeaderCell';
import { ScoreCell } from './ScoreCell';

interface ModelTableViewProps extends ModelListProps {
  models: readonly ModelSpec[];
  highlightedRole: RoleId | null;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
}

const TH = 'border-b border-border bg-bg px-1.5 py-2.5 text-left align-bottom font-semibold';

function SortButton({
  label,
  title,
  columnKey,
  sortKey,
  sortDir,
  onSort,
  compact = false,
}: {
  label: string;
  title?: string;
  columnKey: SortKey;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
  compact?: boolean;
}) {
  const active = sortKey === columnKey;
  const Icon = !active ? ArrowUpDown : sortDir === 'desc' ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      onClick={() => onSort(columnKey)}
      title={title}
      className={`-ml-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 transition ${
        compact ? 'min-h-7 py-0.5 text-xs' : 'min-h-8 py-1'
      } ${active ? 'bg-action-surface text-action-text' : 'text-ink-strong hover:bg-white/[0.06]'}`}
    >
      {label}
      <Icon className={`h-3 w-3 shrink-0 ${active ? '' : 'opacity-50'}`} aria-hidden="true" />
    </button>
  );
}

export function ModelTableView({
  models,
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
  const metricsSorted = sortKey === 'apiInput' || sortKey === 'speed';

  return (
    // Dès `xl` le tableau tient en largeur : la page est le seul défilement et l'en-tête colle sous le
    // bandeau. En dessous, défilement horizontal avec première colonne figée.
    <div className="overflow-x-auto xl:overflow-visible">
      <table
        aria-label="Catalogue des modèles : notes par rôle, contexte fiable, prix API, vitesse, bugs et vérification"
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
              <SortButton
                label="Contexte fiable"
                columnKey="reliableContext"
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={onSort}
              />
            </th>
            <th
              scope="col"
              aria-sort={metricsSorted ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
              className={TH}
            >
              <div className="flex flex-col items-start gap-0.5">
                <SortButton
                  label="Prix API"
                  title="Trier par prix API d’entrée (USD par million de tokens)"
                  columnKey="apiInput"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  compact
                />
                <SortButton
                  label="Vitesse"
                  title="Trier par vitesse de sortie (tokens/s)"
                  columnKey="speed"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                  compact
                />
              </div>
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
          {models.map((m) => {
            const meta = getCardMeta(m.id);
            const compared = compareIds.includes(m.id);
            const cell = 'border-b border-border-subtle py-2.5 align-top';
            return (
              <tr
                key={m.id}
                // Confort souris ; au clavier, l'accès passe par le lien du nom.
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('a, button')) return;
                  e.currentTarget.querySelector<HTMLElement>('th a')?.click();
                }}
                className={`cursor-pointer transition ${
                  compared ? 'bg-action-surface/35 hover:bg-action-surface/50' : 'hover:bg-white/[0.025]'
                }`}
              >
                <th
                  scope="row"
                  className={`sticky left-0 z-10 max-w-[170px] px-2 text-left font-normal sm:max-w-[185px] xl:static xl:bg-transparent ${cell} ${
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
                      flags={m.scoreFlags?.[role.id]}
                      highlighted={sortKey === role.id || highlightedRole === role.id}
                    />
                  </td>
                ))}
                <td className={`max-w-[155px] px-1.5 ${cell}`}>
                  <ContextSummary model={m} dense />
                </td>
                <td className={`whitespace-nowrap px-1.5 text-[13px] tabular-nums ${cell}`}>
                  <div
                    title="Prix API standard entrée / sortie par million de tokens"
                    className={
                      meta?.apiInputPerM == null && meta?.apiOutputPerM == null
                        ? 'text-ink-muted'
                        : 'text-ink'
                    }
                  >
                    {formatApiPrice(meta?.apiInputPerM ?? null, meta?.apiOutputPerM ?? null, true)}
                  </div>
                  <div className={`mt-0.5 text-xs ${meta?.speedTokPerSec == null ? 'text-ink-muted' : 'text-ink-secondary'}`}>
                    {formatSpeed(meta?.speedTokPerSec ?? null, true)}
                  </div>
                </td>
                <td className={`px-1.5 ${cell}`}>
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge meta={meta} />
                    <OpenBugsBadge count={meta?.openBugs ?? 0} />
                    <VerifiedBadge date={meta?.lastVerifiedAt ?? null} compact />
                  </div>
                </td>
                <td className={`px-1.5 ${cell}`}>
                  <div className="flex flex-col items-stretch gap-1.5">
                    <ConfigToggle model={m} enabled={enabledSet.has(m.id)} onToggle={onToggleModelInConfig} />
                    <CompareToggle model={m} compareIds={compareIds} onToggleCompare={onToggleCompare} />
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
