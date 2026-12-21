import { useState } from 'react';
import { ConfiguratorTab } from './components/ConfiguratorTab';
import { Header, type AppTab } from './components/Header';
import { KnowledgeBaseTab } from './components/KnowledgeBaseTab';
import { ModelsCatalogTab } from './components/ModelsCatalogTab';
import { MODELS, governanceData } from './data/ssot';
import { CONFIG_PRESETS, DEFAULT_CONFIG, type ConfigPreset } from './engine/presets';
import type { GeneratorConfig, HarnessId } from './types/schema';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('configurator');
  const [config, setConfig] = useState<GeneratorConfig>(DEFAULT_CONFIG);
  const [activePresetId, setActivePresetId] = useState<string | null>(
    CONFIG_PRESETS[0]?.id ?? null,
  );

  const handleConfigChange = (next: GeneratorConfig, markCustom = true) => {
    setConfig(next);
    if (markCustom) {
      setActivePresetId(null);
    }
  };

  const handleApplyPreset = (preset: ConfigPreset) => {
    setConfig(structuredClone(preset.config));
    setActivePresetId(preset.id);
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
    <div className="flex min-h-screen flex-col bg-[#0B0F17] text-slate-100">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        activePresetId={activePresetId}
        onApplyPreset={handleApplyPreset}
      />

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

      <footer className="mt-10 border-t border-white/[0.06] bg-[#090d14] py-4">
        <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2 px-4 text-[11px] text-slate-500 sm:px-6">
          <span>
            <strong className="text-slate-300">Takt</strong> — Compilateur statique 100% client ·
            Zéro backend, zéro clé API, zéro télémétrie.
          </span>
          <span className="font-mono">
            SSOT {governanceData.updatedAt} · 4 rapports Deep Research · 8 orchestrateurs A2A
          </span>
        </div>
      </footer>
    </div>
  );
}

export default App;
