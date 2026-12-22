import { useId } from 'react';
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
        <table className="w-full border-separate border-spacing-0 text-left text-sm">
          <caption className="sr-only">
            Partition des affectations sur {orchestrator.shortName} : modèle principal par harnais
            exécutable et par famille de tâches.
          </caption>

          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 w-[120px] min-w-[120px] border-b border-r border-border bg-surface-active px-2.5 py-2 align-bottom text-xs font-semibold uppercase tracking-wider text-ink-muted sm:w-[164px] sm:min-w-[164px] sm:px-3"
              >
                Harnais
              </th>
              {routing.map((row, colIdx) => {
                const isLastCol = colIdx === routing.length - 1;
                return (
                  <th
                    key={row.familyId}
                    scope="col"
                    className={`min-w-[152px] border-b border-b-border bg-surface-active px-2.5 py-2 align-bottom text-xs font-semibold text-ink-strong sm:px-3 ${
                      isLastCol ? '' : 'border-r border-r-border-subtle'
                    }`}
                  >
                    <span className="block leading-snug">{row.familyLabel}</span>
                    {!row.primary && (
                      <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-warning-text">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
                  className="sticky left-0 z-10 w-[120px] min-w-[120px] border-r border-r-border bg-surface px-2.5 py-3 text-left align-middle text-xs font-medium text-ink-muted sm:w-[164px] sm:min-w-[164px] sm:px-3"
                >
                  Aucun harnais exécutable
                </th>
                {routing.map((row, colIdx) => {
                  const isLastCol = colIdx === routing.length - 1;
                  return (
                    <td
                      key={row.familyId}
                      className={`px-2.5 py-3 align-middle text-xs text-ink-muted sm:px-3 ${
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
                      className={`sticky left-0 z-10 w-[120px] min-w-[120px] border-r border-r-border bg-surface px-2.5 py-2.5 text-left align-middle sm:w-[164px] sm:min-w-[164px] sm:px-3 ${
                        isLastRow ? '' : 'border-b border-b-border-subtle'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 text-xs font-medium leading-snug text-ink-strong sm:text-[13px]">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${HARNESS_STYLES[harnessId].dot}`}
                          aria-hidden="true"
                        />
                        <span>{harnessName}</span>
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

                      if (!assignedHere || !row.primary) {
                        return (
                          <td
                            key={row.familyId}
                            className={`px-2.5 py-2.5 align-middle sm:px-3 ${borderClasses}`}
                          >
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
                        <td
                          key={row.familyId}
                          className={`px-2.5 py-2 align-middle sm:px-3 ${borderClasses}`}
                        >
                          <div
                            className={`inline-flex flex-col rounded-md border bg-surface-active px-2.5 py-1.5 ${
                              row.degraded ? 'border-warning/50' : 'border-border'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs font-semibold text-ink">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${HARNESS_STYLES[model.harness].dot}`}
                                aria-hidden="true"
                              />
                              <span>{model.id}</span>
                            </span>
                            {redirected && (
                              <span className="mt-0.5 whitespace-nowrap text-xs text-ink-muted">
                                Natif : {nativeHarnessName}
                              </span>
                            )}
                            {row.degraded && (
                              <span
                                className="mt-0.5 inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-warning-text"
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
