import { Fragment, useId } from 'react';
import { AlertTriangle } from 'lucide-react';
import { governanceData } from '../data/ssot';
import type { CompiledGuideResult } from '../engine/compiler';
import { getEffectiveHarness } from '../engine/ranking';
import type { HarnessId } from '../types/schema';
import { HARNESS_STYLES } from './harnessStyles';

interface RoutingScoreProps {
  compiled: CompiledGuideResult;
}

const HARNESS_META_BY_ID = new Map(governanceData.harnesses.map((h) => [h.id, h]));
const HARNESS_ORDER: readonly HarnessId[] = governanceData.harnesses.map((h) => h.id);

/**
 * Insère un point de césure (<wbr />) après chaque tiret pour autoriser le retour à la ligne
 * sans modifier le texte copié ni tronquer l'identifiant.
 */
function renderHyphenWrapped(text: string) {
  const parts = text.split('-');
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx < parts.length - 1 ? (
      <Fragment key={idx}>
        {part}-<wbr />
      </Fragment>
    ) : (
      <Fragment key={idx}>{part}</Fragment>
    ),
  );
}

/**
 * Partition des affectations : une ligne par harnais actif et exécutable,
 * une colonne par famille de tâches, un bloc par modèle principal.
 */
export function RoutingScore({ compiled }: RoutingScoreProps) {
  const headingId = useId();
  const { orchestrator, routableModels, routing } = compiled;

  const effectiveHarnessSet = new Set<HarnessId>();
  for (const model of routableModels) {
    const effective = getEffectiveHarness(model, orchestrator);
    if (effective) effectiveHarnessSet.add(effective);
  }

  const activeHarnesses = Array.from(effectiveHarnessSet).sort(
    (a, b) => HARNESS_ORDER.indexOf(a) - HARNESS_ORDER.indexOf(b),
  );

  const massiveHarnessOf = (row: (typeof routing)[number]) =>
    row.massiveContext ? getEffectiveHarness(row.massiveContext.model, orchestrator) : null;

  const primaryHarnessByFamily = new Map<string, HarnessId | null>(
    routing.map((row) => [
      row.familyId,
      row.primary ? getEffectiveHarness(row.primary, orchestrator) : null,
    ]),
  );

  return (
    <section className="min-w-0">
      <h3 id={headingId} className="text-base font-semibold text-ink">
        Partition par harnais
      </h3>

      <div
        role="region"
        aria-labelledby={headingId}
        tabIndex={0}
        className="relative mt-2 w-full max-w-full overflow-x-auto rounded-lg border border-border bg-surface"
      >
        <table className="w-full min-w-[540px] table-fixed border-separate border-spacing-0 text-left text-xs">
          <caption className="sr-only">
            Partition des affectations sur {orchestrator.shortName} : modèle principal par harnais
            exécutable et par famille de tâches.
          </caption>

          <colgroup>
            <col className="w-[108px]" />
            {routing.map((row) => (
              <col key={row.familyId} />
            ))}
          </colgroup>

          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 border-b border-r border-border bg-surface-active px-2 py-2 align-bottom text-xs font-semibold uppercase tracking-wider text-ink-muted"
              >
                Harnais
              </th>
              {routing.map((row, colIdx) => {
                const isLastCol = colIdx === routing.length - 1;
                return (
                  <th
                    key={row.familyId}
                    scope="col"
                    className={`border-b border-b-border bg-surface-active px-1.5 py-2 align-bottom text-xs font-semibold text-ink-strong break-words ${
                      isLastCol ? '' : 'border-r border-r-border-subtle'
                    }`}
                  >
                    <span className="block leading-snug">{row.familyLabel}</span>
                    {!row.primary && (
                      <span className="mt-1 flex items-start gap-1 text-xs font-medium leading-tight text-warning-text">
                        <AlertTriangle
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Aucun modèle</span>
                      </span>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {activeHarnesses.length === 0 ? (
              <tr>
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-r border-r-border bg-surface px-2 py-2.5 text-left align-middle text-xs font-medium leading-snug text-ink-muted break-words"
                >
                  Aucun harnais exécutable
                </th>
                {routing.map((row, colIdx) => {
                  const isLastCol = colIdx === routing.length - 1;
                  return (
                    <td
                      key={row.familyId}
                      className={`px-1.5 py-2.5 align-middle text-xs leading-snug text-ink-muted break-words ${
                        isLastCol ? '' : 'border-r border-r-border-subtle'
                      }`}
                    >
                      {row.degradationNote ?? 'Aucun modèle actif'}
                    </td>
                  );
                })}
              </tr>
            ) : (
              activeHarnesses.map((harnessId, rowIdx) => {
                const isLastRow = rowIdx === activeHarnesses.length - 1;
                const harnessName = HARNESS_META_BY_ID.get(harnessId)?.name ?? harnessId;
                return (
                  <tr key={harnessId}>
                    <th
                      scope="row"
                      className={`sticky left-0 z-10 border-r border-r-border bg-surface px-2 py-2 text-left align-middle ${
                        isLastRow ? '' : 'border-b border-b-border-subtle'
                      }`}
                    >
                      <span className="flex items-start gap-1.5 text-xs font-medium leading-snug text-ink-strong break-words">
                        <span
                          className={`mt-1 h-2 w-2 shrink-0 rounded-full ${HARNESS_STYLES[harnessId].dot}`}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">{harnessName}</span>
                      </span>
                    </th>

                    {routing.map((row, colIdx) => {
                      const isLastCol = colIdx === routing.length - 1;
                      const assignedHere =
                        row.primary !== null &&
                        primaryHarnessByFamily.get(row.familyId) === harnessId;
                      const borderClasses = [
                        isLastRow ? '' : 'border-b border-b-border-subtle',
                        isLastCol ? '' : 'border-r border-r-border-subtle',
                      ]
                        .filter(Boolean)
                        .join(' ');

                      const massiveModel =
                        massiveHarnessOf(row) === harnessId ? row.massiveContext!.model : null;
                      const massiveBlock = massiveModel && (
                        <div className="flex w-full min-w-0 flex-col gap-0.5 rounded-md border border-border bg-surface-active px-1 py-1.5">
                          <span className="block min-w-0 font-mono text-xs font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                            <span
                              className={`mr-1 inline-block h-2 w-2 align-middle rounded-full ${HARNESS_STYLES[massiveModel.harness].dot}`}
                              aria-hidden="true"
                            />
                            <wbr />
                            {renderHyphenWrapped(massiveModel.id)}
                          </span>
                          <span className="block text-xs leading-snug text-ink-muted">&gt;250K</span>
                        </div>
                      );

                      if (massiveBlock && !assignedHere) {
                        return (
                          <td key={row.familyId} className={`p-1 align-middle ${borderClasses}`}>
                            {massiveBlock}
                          </td>
                        );
                      }

                      if (!assignedHere || !row.primary) {
                        return (
                          <td key={row.familyId} className={`p-1 align-middle ${borderClasses}`}>
                            <span className="sr-only">
                              {row.primary ? 'Non affecté' : `Aucun modèle pour ${row.familyLabel}`}
                            </span>
                          </td>
                        );
                      }

                      const model = row.primary;
                      const redirected = model.harness !== harnessId;
                      const nativeHarnessName =
                        HARNESS_META_BY_ID.get(model.harness)?.name ?? model.harness;

                      return (
                        <td key={row.familyId} className={`p-1 align-middle ${borderClasses}`}>
                          <div
                            className={`flex w-full min-w-0 flex-col gap-0.5 rounded-md border bg-surface-active px-1 py-1.5 ${
                              row.degraded ? 'border-warning/50' : 'border-border'
                            }`}
                          >
                            <span className="block min-w-0 font-mono text-xs font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
                              <span
                                className={`mr-1 inline-block h-2 w-2 align-middle rounded-full ${HARNESS_STYLES[model.harness].dot}`}
                                aria-hidden="true"
                              />
                              <wbr />
                              {renderHyphenWrapped(model.id)}
                            </span>
                            {redirected && (
                              <span className="block min-w-0 break-words text-xs leading-snug text-ink-muted">
                                Natif : {renderHyphenWrapped(nativeHarnessName)}
                              </span>
                            )}
                            {row.degraded && (
                              <span
                                className="inline-flex min-w-0 items-center gap-1 text-xs font-medium leading-snug text-warning-text"
                                title={row.degradationNote}
                              >
                                <AlertTriangle
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span>Dégradé</span>
                              </span>
                            )}
                          </div>
                          {massiveBlock && <div className="mt-1">{massiveBlock}</div>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
