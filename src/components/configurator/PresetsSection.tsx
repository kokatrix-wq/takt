import {
  Check,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { CONFIG_PRESETS, type ConfigPreset } from '../../engine/presets';

/** Démarrage rapide : les presets en 1 clic. */
export function PresetsSection({
  titleId,
  activePresetId,
  onApplyPreset,
  onUndoPreset,
}: {
  titleId: string;
  activePresetId: string | null;
  onApplyPreset: (preset: ConfigPreset) => void;
  onUndoPreset: (() => void) | null;
}) {
  const activePreset = CONFIG_PRESETS.find((p) => p.id === activePresetId);
  return (
    <section
      aria-labelledby={titleId}
      className="mb-5 rounded-xl border border-border bg-surface/60 px-4 py-3"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2
          id={titleId}
          className="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-ink"
        >
          <Sparkles className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
          Démarrage rapide
        </h2>
        <span className="text-[13px] text-ink-muted">
          {activePreset ? (
            <>
              Profil actif : <strong className="text-ink">{activePreset.shortLabel}</strong>
            </>
          ) : (
            'Configuration personnalisée'
          )}{' '}
          · 1 clic pour partir d’un profil, tout reste modifiable ci-dessous.
        </span>
      </div>
      <div role="status">
        {onUndoPreset && activePreset && (
          <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border-strong bg-surface-active px-3 py-1.5 text-sm text-ink-strong">
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
              Profil « {activePreset.shortLabel} » appliqué. Vos réglages précédents ont été remplacés.
            </span>
            <button
              type="button"
              onClick={onUndoPreset}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-action/50 bg-action-surface px-3 py-1 font-semibold text-action-text-strong transition hover:border-action"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              Annuler
            </button>
          </div>
        )}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {CONFIG_PRESETS.map((preset) => {
          const isActive = preset.id === activePresetId;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => onApplyPreset(preset)}
              className={`flex flex-col justify-start rounded-lg border px-3 py-2 text-left transition ${
                isActive
                  ? 'border-action/60 bg-action-surface shadow-xs'
                  : 'border-border-subtle bg-bg hover:border-border-strong'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink">{preset.name}</span>
                <span className="flex shrink-0 items-center gap-1">
                  {preset.id === 'traycer-reference' && (
                    <span className="rounded bg-surface-active px-1.5 py-0.5 text-xs font-medium text-ink-secondary">
                      Réf.
                    </span>
                  )}
                  {isActive && <Check className="h-3.5 w-3.5 text-action" aria-hidden="true" />}
                </span>
              </div>
              <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">
                {preset.description}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
}
