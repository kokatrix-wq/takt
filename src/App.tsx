import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink, Github, Link2, X } from 'lucide-react';
import { CONFIGURATOR, HOME, currentAddress, parseView, useNavigation, type View } from './navigation';
import { viewTitle } from './pageTitle';
import { ConfiguratorTab } from './components/ConfiguratorTab';
import { EncyclopediaTab } from './components/EncyclopediaTab';
import { Header } from './components/Header';
import { BackToTop } from './components/Logo';
import { MODELS } from './data/ssot';
import { DEFAULT_PROJECT_CONTEXT, type ProjectContextInput } from './engine/companion';
import { CONFIG_PRESETS, DEFAULT_CONFIG, type ConfigPreset } from './engine/presets';
import { decodeConfigFromHash } from './engine/urlState';
import type { GeneratorConfig, HarnessId } from './types/schema';

type UrlBanner = { type: 'ok' | 'err'; text: string };

interface LoadedConfigParts {
  config: GeneratorConfig;
  projectContext: ProjectContextInput | null;
}

/** Sépare le contexte projet (état propre à App) du reste de la configuration. */
function splitLoadedConfig(loaded: GeneratorConfig): LoadedConfigParts {
  const { projectContext, ...rest } = loaded;
  return {
    config: { ...rest, version: '1.0' },
    projectContext: projectContext ? { ...projectContext } : null,
  };
}

function clearObsoleteConfigHash() {
  if (new URLSearchParams(location.hash.slice(1)).has('config')) {
    history.replaceState(history.state, '', CONFIGURATOR);
  }
}

export interface InitialState extends View {
  config: GeneratorConfig;
  projectContext: ProjectContextInput;
  presetId: string | null;
  banner: UrlBanner | null;
  warnings: string[];
}

/** État de départ d'une adresse du site (`/modeles/x`, `/#config=…`) ; par défaut, celle de la page. */
export function readInitialHashState(address?: string): InitialState {
  const effectiveAddress = address ?? (typeof window !== 'undefined' ? currentAddress() : HOME);
  const fallback: InitialState = {
    ...(parseView(effectiveAddress) ?? parseView(HOME)!),
    config: DEFAULT_CONFIG,
    projectContext: DEFAULT_PROJECT_CONTEXT,
    presetId: CONFIG_PRESETS[0]?.id ?? null,
    banner: null,
    warnings: [],
  };
  const decoded = decodeConfigFromHash(effectiveAddress.replace(/^[^#]*/, ''));
  if (decoded.config) {
    const parts = splitLoadedConfig(decoded.config);
    return {
      ...fallback,
      config: parts.config,
      projectContext: parts.projectContext ?? DEFAULT_PROJECT_CONTEXT,
      presetId: null,
      banner: {
        type: 'ok',
        text: parts.projectContext
          ? 'Configuration et contexte projet chargés depuis le lien partagé (100 % dans l’URL, aucune donnée enregistrée localement).'
          : 'Configuration chargée depuis le lien partagé (100 % dans l’URL, aucune donnée enregistrée localement).',
      },
      warnings: decoded.warnings ?? [],
    };
  }
  if (decoded.error) {
    return {
      ...fallback,
      initialTab: 'configurator',
      banner: { type: 'err', text: `${decoded.error} Profil par défaut restauré.` },
    };
  }
  return fallback;
}

export type HashChangeOutcome =
  | { kind: 'ok'; nextTab: 'configurator'; parts: LoadedConfigParts; warnings: string[] }
  | { kind: 'err'; nextTab: 'configurator'; error: string }
  | { kind: 'ignore' };

export function parseHashChange(hash: string): HashChangeOutcome {
  const decoded = decodeConfigFromHash(hash);
  if (decoded.config) {
    return {
      kind: 'ok',
      nextTab: 'configurator',
      parts: splitLoadedConfig(decoded.config),
      warnings: decoded.warnings ?? [],
    };
  }
  if (decoded.error) {
    return {
      kind: 'err',
      nextTab: 'configurator',
      error: decoded.error,
    };
  }
  return { kind: 'ignore' };
}

function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count > 1 ? plural : singular}`;
}

export function App() {
  const [initial] = useState(() => readInitialHashState());
  const [config, setConfig] = useState<GeneratorConfig>(initial.config);
  const [projectContext, setProjectContext] = useState<ProjectContextInput>(initial.projectContext);
  const [activePresetId, setActivePresetId] = useState<string | null>(initial.presetId);
  // Configuration d'avant l'application d'un profil, pour « Annuler ». Vidée à la modification suivante.
  const [presetUndo, setPresetUndo] = useState<{
    config: GeneratorConfig;
    presetId: string | null;
  } | null>(null);
  const [urlBanner, setUrlBanner] = useState<UrlBanner | null>(initial.banner);
  const [urlWarnings, setUrlWarnings] = useState<string[]>(initial.warnings);

  const loadConfig = useCallback((hash: string) => {
    const outcome = parseHashChange(hash);
    if (outcome.kind === 'ok') {
      const { parts, warnings } = outcome;
      setConfig(parts.config);
      // Lien sans contexte projet : le contexte courant est conservé.
      if (parts.projectContext) setProjectContext(parts.projectContext);
      setActivePresetId(null);
      setPresetUndo(null);
      setUrlBanner({
        type: 'ok',
        text: parts.projectContext
          ? 'Configuration et contexte projet mis à jour depuis le lien partagé.'
          : 'Configuration mise à jour depuis le lien partagé (contexte projet courant conservé).',
      });
      setUrlWarnings(warnings);
    } else if (outcome.kind === 'err') {
      setUrlBanner({ type: 'err', text: `${outcome.error} Configuration courante conservée.` });
      setUrlWarnings([]);
    }
  }, []);
  const { view, restoreScroll, followLink, closeCard, navigate } = useNavigation(initial, loadConfig);
  const { initialTab: activeTab, initialSection: section, cardId, dossierId, reportId, href } = view;

  // Titre et adresse canonique suivent la vue : le menu « Partager » des mobiles lit la seconde.
  useEffect(() => {
    document.title = viewTitle(view);
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.href = new URL(view.href, canonical.href).href;
  }, [view]);

  const handleConfigChange = (next: GeneratorConfig, markCustom = true) => {
    setConfig(next);
    setPresetUndo(null);
    if (markCustom) {
      setActivePresetId(null);
    }
    clearObsoleteConfigHash();
  };

  const handleProjectContextChange = (next: ProjectContextInput) => {
    setProjectContext(next);
    clearObsoleteConfigHash();
  };

  const handleApplyPreset = (preset: ConfigPreset) => {
    if (preset.id === activePresetId) return;
    // Plusieurs profils essayés de suite : l'annulation revient à la configuration de départ.
    setPresetUndo((prev) => prev ?? { config, presetId: activePresetId });
    setConfig(structuredClone(preset.config));
    setActivePresetId(preset.id);
    setUrlBanner(null);
    setUrlWarnings([]);
    clearObsoleteConfigHash();
  };

  const handleUndoPreset = () => {
    if (!presetUndo) return;
    setConfig(presetUndo.config);
    setActivePresetId(presetUndo.presetId);
    setPresetUndo(null);
    clearObsoleteConfigHash();
  };

  /** Import JSON : contexte projet restauré s'il est présent, sinon conservé tel quel. */
  const handleImportConfig = (imported: GeneratorConfig) => {
    const parts = splitLoadedConfig(imported);
    handleConfigChange(parts.config, true);
    if (parts.projectContext) handleProjectContextChange(parts.projectContext);
    return parts.projectContext !== null;
  };

  const handleToggleModelFromCatalog = (modelId: string, modelHarness: HarnessId) => {
    const exists = config.enabledModelIds.includes(modelId);
    if (exists) {
      const nextModels = config.enabledModelIds.filter((id) => id !== modelId);
      const remainingOnHarness = MODELS.some(
        (m) => m.harness === modelHarness && nextModels.includes(m.id),
      );
      const nextHarnesses = remainingOnHarness
        ? config.enabledHarnesses
        : config.enabledHarnesses.filter((h) => h !== modelHarness);
      handleConfigChange(
        { ...config, enabledModelIds: nextModels, enabledHarnesses: nextHarnesses },
        true,
      );
    } else {
      const nextModels = [...config.enabledModelIds, modelId];
      const nextHarnesses = config.enabledHarnesses.includes(modelHarness)
        ? config.enabledHarnesses
        : [...config.enabledHarnesses, modelHarness];
      handleConfigChange(
        { ...config, enabledModelIds: nextModels, enabledHarnesses: nextHarnesses },
        true,
      );
    }
  };

  return (
    <div onClick={followLink} className="relative isolate flex min-h-screen flex-col text-ink">
      <div className="takt-bg-halos" aria-hidden="true">
        <div className="takt-bg-halo takt-bg-halo-violet" />
        <div className="takt-bg-halo takt-bg-halo-cyan" />
        <div className="takt-bg-halo takt-bg-halo-emerald" />
      </div>

      <Header view={view} />

      {urlBanner && (
        <div
          role={urlBanner.type === 'err' ? 'alert' : 'status'}
          className={`border-b px-4 py-2 text-sm ${
            urlBanner.type === 'ok'
              ? 'border-border-strong bg-surface-active text-ink'
              : 'border-danger/35 bg-danger/15 text-danger-text'
          }`}
        >
          <div className="mx-auto flex max-w-[1520px] items-center justify-between gap-3 sm:px-2">
            <span className="inline-flex items-center gap-2">
              <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {urlBanner.text}
            </span>
            <button
              type="button"
              onClick={() => setUrlBanner(null)}
              className="rounded p-0.5 opacity-75 hover:bg-white/10 hover:opacity-100"
              aria-label="Fermer la notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {urlWarnings.length > 0 && (
        <div
          role="status"
          className="border-b border-warning/35 bg-warning/10 px-4 py-2 text-sm text-warning-text"
        >
          <div className="mx-auto flex max-w-[1520px] items-start justify-between gap-3 sm:px-2">
            <div className="flex min-w-0 items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold">
                  Lien partagé corrigé à l’ouverture ({pluralize(urlWarnings.length, 'avertissement', 'avertissements')}) :
                </p>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-4 text-[13px] text-warning-text/90">
                  {urlWarnings.map((w, i) => (
                    <li key={`${i}-${w}`} className="break-words">
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setUrlWarnings([])}
              className="rounded p-0.5 opacity-75 hover:bg-white/10 hover:opacity-100"
              aria-label="Fermer les avertissements du lien partagé"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1" id={`takt-panel-${activeTab}`}>
        {activeTab === 'configurator' && (
          <ConfiguratorTab
            config={config}
            onChange={handleConfigChange}
            projectContext={projectContext}
            onProjectContextChange={handleProjectContextChange}
            activePresetId={activePresetId}
            onApplyPreset={handleApplyPreset}
            onUndoPreset={presetUndo ? handleUndoPreset : null}
            onImportConfig={handleImportConfig}
          />
        )}
        {activeTab === 'models' && (
          <EncyclopediaTab
            section={section}
            href={href}
            reportId={reportId}
            restoreScroll={restoreScroll}
            cardId={cardId}
            onCloseCard={closeCard}
            dossierId={dossierId}
            onClearDossierHash={() => navigate(HOME, true)}
            enabledModelIds={config.enabledModelIds}
            activePresetLabel={CONFIG_PRESETS.find((p) => p.id === activePresetId)?.shortLabel ?? null}
            onToggleModelInConfig={handleToggleModelFromCatalog}
          />
        )}
      </main>

      <footer className="mt-10 border-t border-border-subtle bg-surface/60 py-4">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 text-[13px] text-ink-muted sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 max-sm:items-start">
            <BackToTop />
            <p className="min-w-0">
              — Répertoire détaillé, guides et réglages pour vos agents IA · Gratuit, sans compte, rien n’est
              enregistré dans votre navigateur.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://github.com/kokatrix-wq/takt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-action/35 bg-action-surface/60 px-2.5 py-1 font-mono text-[13px] font-medium text-action-text transition hover:border-action hover:bg-action hover:text-action-ink"
            >
              <Github className="h-3 w-3" aria-hidden="true" />
              kokatrix-wq/takt
              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
