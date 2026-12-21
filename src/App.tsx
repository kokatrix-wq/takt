import { useEffect, useState } from 'react';
import { ExternalLink, Github, Link2, X } from 'lucide-react';
import { ConfiguratorTab } from './components/ConfiguratorTab';
import { Header, type AppTab } from './components/Header';
import { KnowledgeBaseTab } from './components/KnowledgeBaseTab';
import { ModelsCatalogTab } from './components/ModelsCatalogTab';
import { MODELS, governanceData } from './data/ssot';
import { CONFIG_PRESETS, DEFAULT_CONFIG, type ConfigPreset } from './engine/presets';
import { decodeConfigFromHash } from './engine/urlState';
import type { GeneratorConfig, HarnessId } from './types/schema';

function readInitialHashState(): {
  config: GeneratorConfig;
  presetId: string | null;
  banner: { type: 'ok' | 'err'; text: string } | null;
} {
  if (typeof window === 'undefined') {
    return {
      config: DEFAULT_CONFIG,
      presetId: CONFIG_PRESETS[0]?.id ?? null,
      banner: null,
    };
  }
  const decoded = decodeConfigFromHash(window.location.hash);
  if (decoded.config) {
    return {
      config: decoded.config,
      presetId: null,
      banner: {
        type: 'ok',
        text: 'Configuration chargée depuis le lien partagé (100 % dans l’URL, aucune donnée enregistrée localement).',
      },
    };
  }
  if (decoded.error) {
    return {
      config: DEFAULT_CONFIG,
      presetId: CONFIG_PRESETS[0]?.id ?? null,
      banner: {
        type: 'err',
        text: `${decoded.error} Profil par défaut restauré.`,
      },
    };
  }
  return {
    config: DEFAULT_CONFIG,
    presetId: CONFIG_PRESETS[0]?.id ?? null,
    banner: null,
  };
}

export function App() {
  const [initial] = useState(() => readInitialHashState());
  const [activeTab, setActiveTab] = useState<AppTab>('configurator');
  const [config, setConfig] = useState<GeneratorConfig>(initial.config);
  const [activePresetId, setActivePresetId] = useState<string | null>(initial.presetId);
  const [urlBanner, setUrlBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    initial.banner,
  );

  // React cleanly when a user navigates to or pastes another `#config=...` link (stateless, no localStorage)
  useEffect(() => {
    const handleHashChange = () => {
      const decoded = decodeConfigFromHash(window.location.hash);
      if (decoded.config) {
        setConfig(decoded.config);
        setActivePresetId(null);
        setUrlBanner({
          type: 'ok',
          text: 'Configuration mise à jour depuis le lien partagé.',
        });
      } else if (decoded.error) {
        setUrlBanner({
          type: 'err',
          text: decoded.error,
        });
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const handleConfigChange = (next: GeneratorConfig, markCustom = true) => {
    setConfig(next);
    if (markCustom) {
      setActivePresetId(null);
    }
  };

  const handleApplyPreset = (preset: ConfigPreset) => {
    setConfig(structuredClone(preset.config));
    setActivePresetId(preset.id);
    setUrlBanner(null);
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
    <div className="flex min-h-screen flex-col bg-[#060807] text-[#f5f5f5]">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        activePresetId={activePresetId}
        onApplyPreset={handleApplyPreset}
      />

      {urlBanner && (
        <div
          className={`border-b px-4 py-2 text-xs ${
            urlBanner.type === 'ok'
              ? 'border-[#00c37b]/30 bg-[#0f301f]/75 text-[#a4f4cf]'
              : 'border-[#ff6568]/35 bg-[#ff6568]/15 text-[#ff8f91]'
          }`}
        >
          <div className="mx-auto flex max-w-[1520px] items-center justify-between gap-3 sm:px-2">
            <span className="inline-flex items-center gap-2">
              <Link2 className="h-3.5 w-3.5 shrink-0" />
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

      <main className="flex-1">
        {activeTab === 'configurator' && (
          <ConfiguratorTab config={config} onChange={handleConfigChange} />
        )}
        {activeTab === 'models' && (
          <ModelsCatalogTab
            enabledModelIds={config.enabledModelIds}
            onToggleModelInConfig={handleToggleModelFromCatalog}
          />
        )}
        {activeTab === 'knowledge' && <KnowledgeBaseTab />}
      </main>

      <footer className="mt-10 border-t border-white/[0.08] bg-[#0b0e0c] py-4">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-3 px-4 text-[11px] text-[#a0a7a2] sm:px-6">
          <span>
            <strong className="text-[#f5f5f5]">Takt</strong> — Choisissez vos agents IA et générez
            vos fichiers guides prêts à coller · 100 % navigateur, zéro compte, zéro stockage local.
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[#717873]">
              SSOT {governanceData.updatedAt} · 4 rapports · 8 orchestrateurs
            </span>
            <a
              href="https://github.com/kokatrix-wq/takt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#00c37b]/35 bg-[#0f301f]/60 px-2.5 py-1 font-mono text-[11px] font-medium text-[#5ee9b5] transition hover:border-[#00c37b] hover:bg-[#00c37b] hover:text-[#010f07]"
            >
              <Github className="h-3 w-3" />
              kokatrix-wq/takt
              <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
