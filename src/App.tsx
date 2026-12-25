import { useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink, Github, Link2, X } from 'lucide-react';
import { parseCardHash } from './cardLink';
import { parseDossierHash } from './dossierLink';
import { ConfiguratorTab } from './components/ConfiguratorTab';
import {
  ENCYCLOPEDIA_SECTIONS,
  EncyclopediaTab,
  type EncyclopediaSection,
} from './components/EncyclopediaTab';
import { Header, TABS, type AppTab } from './components/Header';
import { Logo, Wordmark } from './components/Logo';
import { MODELS, ORCHESTRATORS, governanceData } from './data/ssot';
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

const HASH_CONFIG_PREFIX = 'config=';

/** URL courante sans les paramètres de fragment rejetés par `keep`. */
function urlKeeping(keep: (param: string) => boolean): string {
  const { hash, pathname, search } = window.location;
  const rest = hash
    .replace(/^#/, '')
    .split('&')
    .filter((p) => p !== '' && keep(p));
  return `${pathname}${search}${rest.length > 0 ? `#${rest.join('&')}` : ''}`;
}

/**
 * Retire le paramètre `config=` devenu obsolète du fragment d'URL, sans rechargement ni nouvelle
 * entrée d'historique (`replaceState` ne déclenche pas `hashchange`). Les autres ancres sont conservées.
 */
function clearObsoleteConfigHash() {
  if (typeof window === 'undefined') return;
  const isConfig = (p: string) => p.startsWith(HASH_CONFIG_PREFIX);
  if (!window.location.hash.replace(/^#/, '').split('&').some(isConfig)) return;
  window.history.replaceState(window.history.state, '', urlKeeping((p) => !isConfig(p)));
}

interface AppView {
  tab: AppTab;
  section: EncyclopediaSection;
}

/** Vue notée dans l'entrée d'historique courante, pour que « Précédent » depuis une fiche y ramène. */
function readHistoryView(): AppView | null {
  const view = (window.history.state as { taktView?: Partial<AppView> } | null)?.taktView;
  const tab = TABS.find((t) => t.id === view?.tab)?.id;
  const section = ENCYCLOPEDIA_SECTIONS.find((s) => s === view?.section);
  return tab && section ? { tab, section } : null;
}

export interface InitialState {
  initialTab: AppTab;
  initialSection: EncyclopediaSection;
  /** Fiche demandée par `#fiche=<id>` (existence non vérifiée). */
  cardId: string | null;
  /** Dossier modèle demandé par `#dossier=<id>` (existence non vérifiée). */
  dossierId: string | null;
  config: GeneratorConfig;
  projectContext: ProjectContextInput;
  presetId: string | null;
  banner: UrlBanner | null;
  warnings: string[];
}

export function readInitialHashState(hash?: string): InitialState {
  const fallback: InitialState = {
    initialTab: 'models',
    initialSection: 'models',
    cardId: null,
    dossierId: null,
    config: DEFAULT_CONFIG,
    projectContext: DEFAULT_PROJECT_CONTEXT,
    presetId: CONFIG_PRESETS[0]?.id ?? null,
    banner: null,
    warnings: [],
  };
  const effectiveHash = hash ?? (typeof window !== 'undefined' ? window.location.hash : '');
  if (!effectiveHash) return fallback;

  const decoded = decodeConfigFromHash(effectiveHash);
  if (decoded.config) {
    const parts = splitLoadedConfig(decoded.config);
    return {
      initialTab: 'configurator',
      initialSection: 'models',
      cardId: null,
      dossierId: null,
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
  const cardId = parseCardHash(effectiveHash);
  if (cardId !== null) {
    return { ...fallback, cardId };
  }
  const dossierId = parseDossierHash(effectiveHash);
  if (dossierId !== null) {
    return { ...fallback, initialSection: 'reports', dossierId };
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
  const [activeTab, setActiveTab] = useState<AppTab>(initial.initialTab);
  const [section, setSection] = useState<EncyclopediaSection>(initial.initialSection);
  const [cardId, setCardId] = useState<string | null>(initial.cardId);
  const [dossierId, setDossierId] = useState<string | null>(initial.dossierId);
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

  // Réagit à un autre lien `#config=...`, `#fiche=...` ou `#dossier=...` collé, suivi, ou retrouvé
  // par Précédent/Suivant (sans stockage local). Les autres ancres (`#source-N`, titres) ne changent pas d'onglet.
  useEffect(() => {
    const handleHashChange = () => {
      const outcome = parseHashChange(window.location.hash);
      if (outcome.kind === 'ok') {
        const { parts, warnings } = outcome;
        setConfig(parts.config);
        // Lien sans contexte projet : le contexte courant est conservé.
        if (parts.projectContext) setProjectContext(parts.projectContext);
        setActivePresetId(null);
        setPresetUndo(null);
        setActiveTab(outcome.nextTab);
        setUrlBanner({
          type: 'ok',
          text: parts.projectContext
            ? 'Configuration et contexte projet mis à jour depuis le lien partagé.'
            : 'Configuration mise à jour depuis le lien partagé (contexte projet courant conservé).',
        });
        setUrlWarnings(warnings);
        setCardId(null);
        setDossierId(null);
        return;
      } else if (outcome.kind === 'err') {
        setActiveTab(outcome.nextTab);
        setUrlBanner({ type: 'err', text: `${outcome.error} Configuration courante conservée.` });
        setUrlWarnings([]);
        setCardId(null);
        setDossierId(null);
        return;
      }

      const nextCardId = parseCardHash(window.location.hash);
      const nextDossierId = nextCardId === null ? parseDossierHash(window.location.hash) : null;
      setCardId(nextCardId);
      if (nextCardId !== null) {
        setDossierId(null);
        setActiveTab('models');
        setSection('models');
      } else if (nextDossierId !== null) {
        setDossierId(nextDossierId);
        setActiveTab('models');
        setSection('reports');
      } else if (cardId !== null) {
        const view = readHistoryView();
        if (view) {
          setActiveTab(view.tab);
          setSection(view.section);
        }
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [cardId]);

  useEffect(() => {
    const taktView: AppView = { tab: activeTab, section };
    window.history.replaceState({ ...window.history.state, taktView }, '');
  }, [activeTab, section, cardId, dossierId]);

  /** Nouvelle entrée d'historique : « Précédent » rouvre la fiche. */
  const handleCloseCard = () => {
    window.history.pushState(null, '', urlKeeping((p) => parseCardHash(p) === null));
    setCardId(null);
  };

  /** Retire `#dossier=...` de l'URL sans créer une nouvelle entrée d'historique. */
  const handleClearDossierHash = () => {
    if (typeof window !== 'undefined' && parseDossierHash(window.location.hash) !== null) {
      window.history.replaceState(
        window.history.state,
        '',
        urlKeeping((p) => parseDossierHash(p) === null),
      );
    }
    setDossierId(null);
  };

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

  const reportCount = governanceData.reportMeta.length;
  const orchestratorCount = ORCHESTRATORS.length;

  return (
    <div className="relative isolate flex min-h-screen flex-col text-ink">
      <div className="takt-bg-halos" aria-hidden="true">
        <div className="takt-bg-halo takt-bg-halo-violet" />
        <div className="takt-bg-halo takt-bg-halo-cyan" />
        <div className="takt-bg-halo takt-bg-halo-emerald" />
      </div>

      <Header activeTab={activeTab} onTabChange={setActiveTab} />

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

      <main
        className="flex-1"
        role="tabpanel"
        id={`takt-panel-${activeTab}`}
        aria-labelledby={`takt-tab-${activeTab}`}
      >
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
            onSectionChange={setSection}
            cardId={cardId}
            onCloseCard={handleCloseCard}
            dossierId={dossierId}
            onClearDossierHash={handleClearDossierHash}
            enabledModelIds={config.enabledModelIds}
            onToggleModelInConfig={handleToggleModelFromCatalog}
          />
        )}
      </main>

      <footer className="mt-10 border-t border-border-subtle bg-surface/60 py-4">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 text-[13px] text-ink-muted sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 max-sm:items-start">
            <Logo size={32} className="h-8 w-8 shrink-0" />
            <p className="min-w-0">
              <strong className="text-base font-semibold tracking-tight">
                <Wordmark />
                <span className="sr-only select-none">Takt</span>
              </strong>{' '}
              — Choisissez vos agents IA et générez vos fichiers guides prêts à coller · 100 % navigateur,
              zéro compte, zéro stockage local.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="tabular-nums text-ink-muted">
              SSOT {governanceData.updatedAt} · {pluralize(reportCount, 'rapport', 'rapports')} ·{' '}
              {pluralize(orchestratorCount, 'orchestrateur', 'orchestrateurs')}
            </span>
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
