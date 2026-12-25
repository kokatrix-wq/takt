import { isStandalone } from '../engine/chantierGuide';
import type { CompiledGuideResult } from '../engine/compiler';
import type { EffortLevel, ModelSpec } from '../types/schema';
import { HARNESS_STYLES } from './harnessStyles';
import { RoutingScore } from './RoutingScore';

interface RoutingSummaryProps {
  compiled: CompiledGuideResult;
  leadEffort: EffortLevel;
  includeCrossReview: boolean;
}

function ModelName({ model }: { model: ModelSpec }) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-sm font-semibold text-ink">
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${HARNESS_STYLES[model.harness].dot}`}
        aria-hidden="true"
      />
      {model.id}
    </span>
  );
}

/** Onglet « Résumé » du studio : qui fait quoi, avant de lire le fichier généré. */
export function RoutingSummary({ compiled, leadEffort, includeCrossReview }: RoutingSummaryProps) {
  const { routing, leadModel, crossReview } = compiled;
  const standalone = isStandalone(compiled.orchestrator);
  const reviewer = crossReview.sameToolReviewer;
  return (
    <div className="min-h-[360px] space-y-5 overflow-y-auto bg-bg p-4 lg:min-h-0 lg:flex-1">
      <section>
        <h3 className="text-base font-semibold text-ink">Qui coordonne</h3>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {leadModel ? (
            <>
              <ModelName model={leadModel} />
              <span className="text-sm text-ink-secondary">effort {leadEffort}</span>
              {standalone && !compiled.orchestrator.supportedHarnesses.includes(leadModel.harness) && (
                <span className="text-sm text-warning-text">
                  ne tourne pas dans {compiled.orchestrator.shortName}
                </span>
              )}
            </>
          ) : (
            <span className="text-sm text-danger-text">Aucun Lead valide</span>
          )}
        </div>
      </section>

      <section>
        <h3 className="text-base font-semibold text-ink">Quelle tâche va à quel modèle</h3>
        <ul className="mt-1 divide-y divide-border-subtle">
          {routing.map((row) => (
            <li
              key={row.familyId}
              className="grid grid-cols-1 gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink">{row.familyLabel}</div>
                <p className="text-[13px] leading-snug text-ink-muted">{row.tasksText}</p>
              </div>
              <div className="min-w-0 space-y-0.5">
                {row.primary ? (
                  <>
                    <ModelName model={row.primary} />
                    <p className="text-[13px] text-ink-secondary">Effort : {row.primaryEffort}</p>
                  </>
                ) : (
                  <p className="text-sm font-semibold text-danger-text">Aucun modèle</p>
                )}
                {row.fallbacks.length > 0 && (
                  <p className="text-[13px] text-ink-muted">
                    Repli : {row.fallbacks.map((m) => m.id).join(', ')}
                  </p>
                )}
                {row.massiveContext && (
                  <div className="pt-1">
                    <p className="text-[13px] text-ink-secondary">Au-delà de 250K de contexte :</p>
                    <ModelName model={row.massiveContext.model} />
                    <p className="text-[13px] text-ink-secondary">Effort : {row.massiveContext.effort}</p>
                  </div>
                )}
                {row.degraded && row.degradationNote && (
                  <p className="text-[13px] text-warning-text">{row.degradationNote}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-base font-semibold text-ink">Qui relit</h3>
        {!includeCrossReview ? (
          <p className="mt-1 text-sm text-ink-muted">
            {standalone ? 'Relecture' : 'Revue croisée'} désactivée dans les options avancées.
          </p>
        ) : standalone ? (
          <div className="mt-1.5 space-y-1">
            {reviewer ? (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-sm text-ink-secondary">Session neuve, sur votre accord</span>
                <ModelName model={reviewer.model} />
                <span className="text-sm text-ink-secondary">effort {reviewer.effort}</span>
              </div>
            ) : (
              <p className="text-sm text-warning-text">
                Aucun modèle coché assez fort pour relire : relecture humaine.
              </p>
            )}
            <p className="text-[13px] leading-snug text-ink-muted">{crossReview.degradationReason}</p>
          </div>
        ) : (
          <ul className="mt-1 divide-y divide-border-subtle">
            {crossReview.pairs.map((pair) => (
              <li
                key={pair.producerHarness}
                className="grid grid-cols-1 gap-x-4 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
              >
                <span className="text-sm text-ink-secondary">Code écrit par {pair.producerLabel}</span>
                <span>
                  <ModelName model={pair.auditor} />
                  <span className="block text-[13px] text-ink-secondary">Effort : {pair.auditorEffort}</span>
                </span>
              </li>
            ))}
            {crossReview.humanReviewProducers.map((producer) => (
              <li key={producer.producerHarness} className="py-2.5 text-sm text-warning-text">
                Code écrit par {producer.producerHarness} : revue humaine, aucun auditeur IA éligible.
              </li>
            ))}
            {crossReview.pairs.length === 0 && crossReview.humanReviewProducers.length === 0 && (
              <li className="py-2.5 text-sm text-warning-text">
                {crossReview.degradationReason ?? 'Aucune revue croisée possible avec cette sélection.'}
              </li>
            )}
          </ul>
        )}
      </section>

      <RoutingScore compiled={compiled} />
    </div>
  );
}
