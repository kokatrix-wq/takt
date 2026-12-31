import { useMemo, type RefObject } from 'react';
import { MODELS } from '../../data/ssot';
import { hasChantierLeads, toolTexts } from '../../engine/chantierGuide';
import { formatScore, getBlockedLeadHarnesses, getEffectiveHarness } from '../../engine/ranking';
import type { EffortLevel, GeneratorConfig, ModelSpec, Orchestrator } from '../../types/schema';
import type { UpdateConfig } from './configuratorLogic';

const ALL_EFFORTS: EffortLevel[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

/** Section 03 : Lead, effort et flux amont. */
export function LeadSection({
  ids,
  config,
  orchestrator,
  leadModel,
  isLarge,
  effortSelectRef,
  update,
}: {
  ids: { lead: string; effort: string };
  config: GeneratorConfig;
  orchestrator: Orchestrator;
  leadModel: ModelSpec | undefined;
  isLarge: boolean;
  effortSelectRef: RefObject<HTMLSelectElement | null>;
  update: UpdateConfig;
}) {
  const blockedLeadHarnesses = useMemo(() => getBlockedLeadHarnesses(orchestrator), [orchestrator]);
  const tool = toolTexts(orchestrator);

  return (
    <section className="rounded-xl border border-border bg-surface/60 p-5">
      <div className="mb-3.5">
        <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
          03 · Souveraineté Lead &amp; Amont
        </span>
        <h2 className="text-lg font-semibold text-ink">Lead &amp; Flux amont</h2>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor={ids.lead} className="mb-1 block text-[13px] font-medium text-ink-secondary">
            {tool ? 'Modèle Lead' : 'Modèle Lead / Orchestrateur'}
          </label>
          <select
            id={ids.lead}
            value={config.leadModelId}
            onChange={(e) => {
              const nextLead = MODELS.find((m) => m.id === e.target.value);
              const nextEffort =
                nextLead && !nextLead.supportedEfforts.includes(config.leadEffort)
                  ? nextLead.defaultEffort
                  : config.leadEffort;
              update({ leadModelId: e.target.value, leadEffort: nextEffort });
            }}
            className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-sm text-ink focus:border-action"
          >
            {MODELS.map((m) => {
              const isActive = config.enabledModelIds.includes(m.id);
              const effectiveHarness = getEffectiveHarness(m, orchestrator);
              const isForbidden =
                effectiveHarness !== null && blockedLeadHarnesses.has(effectiveHarness);
              return (
                <option key={m.id} value={m.id}>
                  {m.id} ({m.harness} · Lead {formatScore(m, 'lead')})
                  {!isActive ? ' [inactif]' : ''}
                  {isForbidden ? ` [bloqué ${orchestrator.shortName}]` : ''}
                  {tool && effectiveHarness === null ? ` [hors ${orchestrator.shortName}]` : ''}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label htmlFor={ids.effort} className="mb-1 block text-[13px] font-medium text-ink-secondary">
            Effort du Lead
          </label>
          <select
            ref={effortSelectRef}
            id={ids.effort}
            value={config.leadEffort}
            onChange={(e) => update({ leadEffort: e.target.value as EffortLevel })}
            className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-sm text-ink focus:border-action"
          >
            {ALL_EFFORTS.map((eff) => {
              const supported = leadModel ? leadModel.supportedEfforts.includes(eff) : true;
              const avoided = leadModel?.avoidEfforts.some((a) => a.effort === eff) ?? false;
              return (
                <option key={eff} value={eff}>
                  {eff}
                  {!supported ? ' (HTTP 400)' : avoided ? ' (déconseillé)' : ''}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          aria-pressed={config.singleLeadStrict}
          onClick={() => update({ singleLeadStrict: !config.singleLeadStrict })}
          className={`rounded-lg border p-3 text-left transition ${
            config.singleLeadStrict
              ? 'border-action/50 bg-action-surface/75'
              : 'border-border-subtle bg-bg hover:border-border-strong'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">
              {config.singleLeadStrict ? 'Lead unique (jamais délégué)' : 'Repli Lead autorisé'}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                config.singleLeadStrict
                  ? 'bg-action/20 text-action-text'
                  : 'bg-info/15 text-info-text'
              }`}
            >
              {config.singleLeadStrict ? 'STRICT' : 'FALLBACK'}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-ink-muted">
            {config.singleLeadStrict
              ? isLarge
                ? hasChantierLeads(orchestrator)
                  ? 'Un seul Lead global, un niveau de leads de chantier autorisé. Fige STATE.md et demande une bascule humaine si bloqué.'
                  : 'Un seul Lead, qui mène les chantiers l’un après l’autre. Fige STATE.md et demande une bascule humaine si bloqué.'
                : tool
                  ? 'Un seul Lead : fige un HANDOFF.md et demande une bascule humaine si bloqué.'
                  : '0 second orchestrateur A2A : fige un HANDOFF.md et demande bascule humaine si bloqué.'
              : isLarge
                ? hasChantierLeads(orchestrator)
                  ? 'Autorise la bascule vers un Lead global de repli actif après mise à jour de STATE.md (un niveau de leads de chantier autorisé).'
                  : 'Autorise la bascule vers un Lead de repli actif après mise à jour de STATE.md.'
                : 'Autorise la bascule propre vers un Lead de repli actif après écriture de HANDOFF.md.'}
          </p>
        </button>

        <button
          type="button"
          aria-pressed={config.includeUpstreamFlow}
          onClick={() => update({ includeUpstreamFlow: !config.includeUpstreamFlow })}
          className={`rounded-lg border p-3 text-left transition ${
            config.includeUpstreamFlow
              ? 'border-action/50 bg-action-surface/75'
              : 'border-border-subtle bg-bg hover:border-border-strong'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">Section Flux amont</span>
            <span
              className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                config.includeUpstreamFlow
                  ? 'bg-action/20 text-action-text'
                  : 'bg-surface-active text-ink-muted'
              }`}
            >
              {config.includeUpstreamFlow ? 'INCLUS' : 'OMIS'}
            </span>
          </div>
          <p className="mt-1 text-[13px] text-ink-muted">
            Brainstorming parallèle lecture seule, Prompt Building et découpage atomique avant écriture.
          </p>
        </button>
      </div>
    </section>
  );
}
