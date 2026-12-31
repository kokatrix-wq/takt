import {
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { MODELS, governanceData } from '../../data/ssot';
import { toolTexts } from '../../engine/chantierGuide';
import type { GeneratorConfig, HarnessId, ModelSpec, Orchestrator } from '../../types/schema';
import { HARNESS_STYLES } from '../harnessStyles';
import type { UpdateConfig } from './configuratorLogic';

/** Section 02 : harnais et modèles cochés. */
export function ModelsSection({
  harnessListId,
  config,
  orchestrator,
  activeModels,
  showSecondaryHarnesses,
  onToggleSecondaryHarnesses,
  update,
}: {
  harnessListId: string;
  config: GeneratorConfig;
  orchestrator: Orchestrator;
  activeModels: readonly ModelSpec[];
  showSecondaryHarnesses: boolean;
  onToggleSecondaryHarnesses: () => void;
  update: UpdateConfig;
}) {
  const tool = toolTexts(orchestrator);
  const toolName = orchestrator.shortName;
  const primaryHarnesses = governanceData.harnesses.filter((h) => h.tier === 'primary');
  const secondaryHarnesses = governanceData.harnesses.filter((h) => h.tier === 'secondary');
  const visibleHarnesses = showSecondaryHarnesses
    ? governanceData.harnesses
    : [
        ...primaryHarnesses,
        ...secondaryHarnesses.filter((h) => config.enabledHarnesses.includes(h.id)),
      ];

  const toggleHarness = (harnessId: HarnessId) => {
    const isCurrentlyEnabled = config.enabledHarnesses.includes(harnessId);
    const harnessModels = MODELS.filter((m) => m.harness === harnessId);

    if (isCurrentlyEnabled) {
      const nextHarnesses = config.enabledHarnesses.filter((h) => h !== harnessId);
      const harnessModelIds = new Set(harnessModels.map((m) => m.id));
      const nextModels = config.enabledModelIds.filter((id) => !harnessModelIds.has(id));
      update({
        enabledHarnesses: nextHarnesses,
        enabledModelIds: nextModels,
      });
    } else {
      const nextHarnesses = [...config.enabledHarnesses, harnessId];
      const preferred = harnessModels.filter((m) => m.inReferencePreset || m.status === 'recommended');
      const toAdd = (preferred.length > 0 ? preferred : harnessModels).map((m) => m.id);
      const nextModels = Array.from(new Set([...config.enabledModelIds, ...toAdd]));
      update({
        enabledHarnesses: nextHarnesses,
        enabledModelIds: nextModels,
      });
    }
  };

  const toggleModel = (modelId: string, modelHarness: HarnessId) => {
    const exists = config.enabledModelIds.includes(modelId);
    if (exists) {
      const nextModels = config.enabledModelIds.filter((id) => id !== modelId);
      const remainingOnHarness = MODELS.some(
        (m) => m.harness === modelHarness && nextModels.includes(m.id),
      );
      const nextHarnesses = remainingOnHarness
        ? config.enabledHarnesses
        : config.enabledHarnesses.filter((h) => h !== modelHarness);
      update({ enabledModelIds: nextModels, enabledHarnesses: nextHarnesses });
    } else {
      const nextModels = [...config.enabledModelIds, modelId];
      const nextHarnesses = config.enabledHarnesses.includes(modelHarness)
        ? config.enabledHarnesses
        : [...config.enabledHarnesses, modelHarness];
      update({ enabledModelIds: nextModels, enabledHarnesses: nextHarnesses });
    }
  };

  return (
    <section className="rounded-xl border border-border bg-surface/60 p-5">
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
            02 · Abonnements &amp; Pile Active
          </span>
          <h2 className="text-lg font-semibold text-ink">
            Harnais &amp; Modèles actifs ({activeModels.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={onToggleSecondaryHarnesses}
          aria-expanded={showSecondaryHarnesses}
          aria-controls={harnessListId}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-active px-2.5 py-1 text-[13px] text-ink-secondary transition hover:border-border-strong hover:text-ink"
        >
          <span>
            {showSecondaryHarnesses
              ? 'Masquer'
              : `+${secondaryHarnesses.length} harnais secondaire${secondaryHarnesses.length > 1 ? 's' : ''}`}
          </span>
          {showSecondaryHarnesses ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      <div id={harnessListId}>
        {/* Harness Toggle Chips */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {visibleHarnesses.map((harness) => {
            const enabled = config.enabledHarnesses.includes(harness.id);
            const style = HARNESS_STYLES[harness.id];
            const harnessModelCount = activeModels.filter((m) => m.harness === harness.id).length;
            const totalForHarness = MODELS.filter((m) => m.harness === harness.id).length;

            return (
              <button
                key={harness.id}
                type="button"
                aria-pressed={enabled}
                onClick={() => toggleHarness(harness.id)}
                className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left transition ${
                  enabled
                    ? style.activeCard
                    : 'border-border-subtle bg-bg opacity-70 hover:opacity-100'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
                    <span className="text-sm font-semibold text-ink">
                      {harness.name}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted">
                    {harness.subscriptionLabel}
                  </div>
                  {tool && enabled && !orchestrator.supportedHarnesses.includes(harness.id) && (
                    <div className="mt-0.5 text-xs text-warning-text">Hors {toolName}</div>
                  )}
                </div>
                <span className="shrink-0 rounded bg-black/40 px-1.5 py-0.5 text-xs tabular-nums text-ink-secondary">
                  {totalForHarness > 0 ? `${harnessModelCount}/${totalForHarness}` : 'multi-modèles'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Individual Model Checkboxes grouped by visible harnesses */}
        <div className="mt-4 divide-y divide-border-subtle">
          {visibleHarnesses.map((harness) => {
            const modelsForHarness = MODELS.filter((m) => m.harness === harness.id);
            if (modelsForHarness.length === 0) return null;
            const style = HARNESS_STYLES[harness.id];
            const outsideTool = tool !== null && !orchestrator.supportedHarnesses.includes(harness.id);

            return (
              <fieldset
                key={harness.id}
                className="py-3 first:pt-0 last:pb-0"
              >
                <legend className="sr-only">Modèles du harnais {harness.name}</legend>
                <div className="mb-2 flex items-center justify-between">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-xs font-medium ${style.pill}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                    {harness.id}
                  </span>
                  {outsideTool ? (
                    <span className="text-xs text-warning-text">Ne tourne pas dans {toolName}</span>
                  ) : (
                    <span className="text-xs text-ink-muted">{harness.provider}</span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {modelsForHarness.map((model) => {
                    const checked = config.enabledModelIds.includes(model.id);
                    return (
                      <label
                        key={model.id}
                        className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-2.5 py-2 transition ${
                          checked
                            ? outsideTool
                              ? 'border-warning/40 bg-warning/[0.07] text-ink-secondary'
                              : 'border-action/45 bg-action-surface/65 text-ink'
                            : 'border-border-subtle bg-bg text-ink-muted hover:border-border hover:text-ink-secondary'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleModel(model.id, model.harness)}
                          className="mt-0.5 h-3.5 w-3.5 rounded border-border-strong bg-bg accent-action"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate font-mono text-[13px] font-medium">
                              {model.id}
                            </span>
                            {model.pricingCliffK && (
                              <span
                                className="shrink-0 rounded bg-danger/15 px-1 py-0.5 text-xs tabular-nums text-danger-text"
                                title={`Falaise tarifaire au-delà de ${model.pricingCliffK}K tokens`}
                              >
                                &lt;{model.pricingCliffK}K
                              </span>
                            )}
                          </div>
                          {checked && outsideTool ? (
                            <div className="mt-0.5 text-xs text-warning-text">
                              Inutilisable dans {toolName}
                            </div>
                          ) : (
                            <div className="mt-0.5 truncate text-xs tabular-nums text-ink-muted">
                              Fiable : {model.reliableContextK ? `${model.reliableContextK}K` : 'N/D'} ·{' '}
                              {model.status === 'recommended'
                                ? 'Recommandé'
                                : model.status === 'specialized'
                                  ? 'Spécialisé'
                                  : 'Preview'}
                            </div>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>
      </div>
    </section>
  );
}
