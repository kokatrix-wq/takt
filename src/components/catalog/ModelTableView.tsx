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

const TH = 'border-b border-border bg-bg px-2.5 py-3 text-left align-bottom font-semibold';

function SortHeaderCell({
  label,
  title,
  columnKey,
  sortKey,
  sortDir,
  onSort,
}: {
  label: string;
  title?: string;
  columnKey: SortKey;
  sortKey: SortKey;
  sortDir: SortDir;
  onSort: (key: SortKey) => void;
}) {
  const active = sortKey === columnKey;
  const Icon = !active ? ArrowUpDown : sortDir === 'desc' ? ArrowDown : ArrowUp;
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDir === 'desc' ? 'descending' : 'ascending') : undefined}
      className={TH}
    >
      <button
        type="button"
        onClick={() => onSort(columnKey)}
        title={title}
        className={`-ml-1.5 inline-flex min-h-8 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1 transition ${
          active ? 'bg-action-surface text-action-text' : 'text-ink-strong hover:bg-white/[0.06]'
        }`}
      >
        {label}
        <Icon className={`h-3 w-3 shrink-0 ${active ? '' : 'opacity-50'}`} aria-hidden="true" />
      </button>
    </th>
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
  return (
    // Dès `2xl` le tableau tient en largeur : la page est le seul défilement et l'en-tête colle sous le
    // bandeau. En dessous, défilement horizontal avec première colonne figée.
    <div className="overflow-x-auto 2xl:overflow-visible">
      <table
        aria-label="Catalogue des modèles : notes par rôle, contexte fiable, prix API, vitesse, bugs et vérification"
        className="w-full min-w-[1200px] border-separate border-spacing-0 text-left text-sm 2xl:min-w-0"
      >
        <thead className="z-20 bg-bg 2xl:sticky 2xl:top-[var(--takt-header-h)]">
          <tr className="text-[13px] text-ink-secondary">
            <th scope="col" className={`sticky left-0 z-10 2xl:static ${TH}`}>
              Modèle
            </th>
            {ROLE_COLUMNS.map((role) => (
              <RoleHeaderCell key={role.id} role={role} sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            ))}
            <SortHeaderCell
              label="Contexte fiable"
              columnKey="reliableContext"
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={onSort}
            />
            <SortHeaderCell
              label="Prix API"
              title="Prix API standard entrée / sortie par million de tokens (tri par prix d’entrée)"
              columnKey="apiInput"
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={onSort}
            />
            <SortHeaderCell
              label="Vitesse"
              title="Vitesse de sortie en tokens/s"
              columnKey="speed"
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={onSort}
            />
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
                  window.location.hash = cardHref(m.id);
                }}
                className={`cursor-pointer transition ${
                  compared ? 'bg-action-surface/35 hover:bg-action-surface/50' : 'hover:bg-white/[0.025]'
                }`}
              >
                <th
                  scope="row"
                  className={`sticky left-0 z-10 max-w-[180px] px-3 text-left font-normal sm:max-w-none 2xl:static 2xl:bg-transparent ${cell} ${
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
                <td className={`max-w-[200px] px-2.5 ${cell}`}>
                  <ContextSummary model={m} dense />
                </td>
                <td className={`whitespace-nowrap px-2.5 text-[13px] tabular-nums ${cell}`}>
                  <span
                    title="Prix API standard entrée / sortie par million de tokens"
                    className={
                      meta?.apiInputPerM === null && meta?.apiOutputPerM === null
                        ? 'text-ink-muted'
                        : 'text-ink'
                    }
                  >
                    {formatApiPrice(meta?.apiInputPerM ?? null, meta?.apiOutputPerM ?? null)}
                  </span>
                </td>
                <td className={`whitespace-nowrap px-2.5 text-[13px] tabular-nums ${cell}`}>
                  <span className={meta?.speedTokPerSec === null ? 'text-ink-muted' : 'text-ink'}>
                    {formatSpeed(meta?.speedTokPerSec ?? null)}
                  </span>
                </td>
                <td className={`px-2.5 ${cell}`}>
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge meta={meta} />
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
        </tbody>
      </table>
    </div>
  );
}
