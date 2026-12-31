import {
  Check,
  Crown,
  FileText,
  GitBranch,
  Undo2,
} from 'lucide-react';
import { MODELS, ORCHESTRATORS, STANDALONE_TARGETS } from '../../data/ssot';
import { toolTexts } from '../../engine/chantierGuide';
import { getEffectiveHarness } from '../../engine/ranking';
import type { GeneratorConfig, Orchestrator } from '../../types/schema';
import type { ToolFix } from '../configuratorHelpers';
import type { UpdateConfig } from './configuratorLogic';

interface ToolFixProps {
  toolFix: ToolFix | null;
  /** Correction appliquée pour un outil seul ; annulable tant que rien d'autre n'a changé. */
  toolFixUndo: { previous: GeneratorConfig; applied: GeneratorConfig } | null;
  onApplyToolFix: () => void;
  onUndoToolFix: (previous: GeneratorConfig) => void;
}

function ToolNotice({
  config,
  orchestrator,
  toolFix,
  toolFixUndo,
  onApplyToolFix,
  onUndoToolFix,
}: ToolFixProps & { config: GeneratorConfig; orchestrator: Orchestrator }) {
  /** `null` pour les orchestrateurs : seuls les outils utilisés seuls ont leurs propres textes. */
  const tool = toolTexts(orchestrator);
  const toolName = orchestrator.shortName;
  const unusableCheckedCount = tool
    ? MODELS.filter(
        (m) => config.enabledModelIds.includes(m.id) && getEffectiveHarness(m, orchestrator) === null,
      ).length
    : 0;
  const undo = toolFixUndo && toolFixUndo.applied === config ? toolFixUndo : null;
  const showWarning = tool !== null && (unusableCheckedCount > 0 || toolFix !== null);
  return (
    <div role="status">
      {showWarning && (
        <div className="mt-3 space-y-1.5 rounded-lg border border-warning/40 bg-warning/[0.07] px-3 py-2 text-[13px] text-warning-text">
          {unusableCheckedCount > 0 && (
            <p>
              {unusableCheckedCount > 1
                ? `${unusableCheckedCount} modèles cochés ne tournent pas dans ${toolName} : le guide les ignore.`
                : `1 modèle coché ne tourne pas dans ${toolName} : le guide l’ignore.`}{' '}
              Vos réglages sont conservés.
            </p>
          )}
          {toolFix && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span>
                {toolFix.leadChanged
                  ? `Le Lead ${config.leadModelId} ne tourne pas dans ${toolName}.`
                  : `Aucun modèle de ${toolName} n’est coché.`}
              </span>
              <button
                type="button"
                onClick={onApplyToolFix}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-action/50 bg-action-surface px-3 py-1 text-left font-semibold text-action-text-strong transition hover:border-action"
              >
                <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {toolFix.leadChanged ? `Prendre ${toolFix.lead.id} comme Lead` : 'Cocher ses modèles'}
                {toolFix.leadChanged && toolFix.addedModelIds.length > 0 ? ' et cocher ses modèles' : ''}
              </button>
            </div>
          )}
        </div>
      )}
      {undo && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border-strong bg-surface-active px-3 py-1.5 text-[13px] text-ink-strong">
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
            Lead : {undo.applied.leadModelId}, effort {undo.applied.leadEffort}.
          </span>
          <button
            type="button"
            onClick={() => onUndoToolFix(undo.previous)}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-action/50 bg-action-surface px-3 py-1 font-semibold text-action-text-strong transition hover:border-action"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            Annuler
          </button>
        </div>
      )}
    </div>
  );
}

/** Section 01 : orchestrateur ou outil seul. */
export function TargetSection({
  config,
  orchestrator,
  update,
  ...toolFixProps
}: ToolFixProps & {
  config: GeneratorConfig;
  orchestrator: Orchestrator;
  update: UpdateConfig;
}) {
  const tool = toolTexts(orchestrator);

  const renderTargetCard = (target: Orchestrator) => {
    const selected = target.id === orchestrator.id;
    return (
      <button
        key={target.id}
        type="button"
        aria-pressed={selected}
        onClick={() => update({ orchestratorId: target.id })}
        className={`flex h-full flex-col justify-start rounded-lg border px-3 py-2.5 text-left transition ${
          selected
            ? 'border-action/60 bg-action-surface text-ink shadow-xs'
            : 'border-border-subtle bg-bg text-ink-secondary hover:border-border-strong hover:text-ink'
        }`}
      >
        <div className="text-sm font-semibold">{target.shortName}</div>
        <div
          className={`mt-0.5 font-mono text-xs [overflow-wrap:anywhere] ${
            selected ? 'text-action-text' : 'text-ink-muted'
          }`}
        >
          {target.targetFile.fileName}
        </div>
      </button>
    );
  };

  return (
    <section className="rounded-xl border border-border bg-surface/60 p-5">
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
            01 · {tool ? 'Outil seul' : 'Outil d’orchestration'}
          </span>
          <h2 className="text-lg font-semibold text-ink">
            {tool ? 'Outil cible' : 'Orchestrateur cible'}
          </h2>
        </div>
        <span className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-[13px] text-ink-strong">
          {orchestrator.targetFile.fileName}
        </span>
      </div>

      <div className="grid grid-cols-2 auto-rows-fr gap-2 sm:grid-cols-4">
        {ORCHESTRATORS.map(renderTargetCard)}
      </div>
      <h3 className="mb-2 mt-3.5 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
        Sans orchestrateur
      </h3>
      <div className="grid grid-cols-2 auto-rows-fr gap-2 sm:grid-cols-4">
        {STANDALONE_TARGETS.map(renderTargetCard)}
      </div>
      <ToolNotice config={config} orchestrator={orchestrator} {...toolFixProps} />

      {/* Selected Orchestrator Technical Strip */}
      <div className="mt-3.5 rounded-lg border border-border-subtle bg-bg p-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
            <span className="font-mono text-ink">{orchestrator.targetFile.pathHint}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
            <span>
              {tool ? 'Relecture' : 'Revue'} :{' '}
              <code className="font-mono text-ink-strong">
                {tool && !orchestrator.nativeReview.supported
                  ? 'sous-agent neuf (aucune commande intégrée)'
                  : orchestrator.nativeReview.command}
              </code>
            </span>
          </span>
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">
          {orchestrator.targetFile.channelNote}
        </p>
      </div>
    </section>
  );
}
