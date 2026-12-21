import { useState, useRef, useEffect } from 'react';
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  Cpu,
  Github,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { governanceData } from '../data/ssot';
import { CONFIG_PRESETS, type ConfigPreset } from '../engine/presets';

export type AppTab = 'configurator' | 'models' | 'knowledge';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
  activePresetId: string | null;
  onApplyPreset: (preset: ConfigPreset) => void;
}

export function Header({
  activeTab,
  onTabChange,
  activePresetId,
  onApplyPreset,
}: HeaderProps) {
  const [presetOpen, setPresetOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setPresetOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const currentPreset = CONFIG_PRESETS.find((p) => p.id === activePresetId);

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0F17]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-nowrap">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/30 bg-gradient-to-br from-amber-500/20 to-cyan-500/15 shadow-inner">
            <span className="font-mono text-sm font-bold tracking-tight text-amber-300">T</span>
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-cyan-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-white">Takt</h1>
              <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-400 2xl:inline-block">
                100% Statique · SSOT
              </span>
            </div>
            <p className="hidden text-[11px] text-slate-400 sm:block">
              Compilateur de guides multi-agents
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Navigation principale"
          className="flex shrink-0 flex-wrap items-center rounded-lg border border-white/[0.08] bg-[#111827] p-1"
        >
          <button
            type="button"
            onClick={() => onTabChange('configurator')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'configurator'
                ? 'bg-[#1e293b] text-white shadow-xs ring-1 ring-white/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
            <span>Configurateur .md</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('models')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'models'
                ? 'bg-[#1e293b] text-white shadow-xs ring-1 ring-white/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="h-3.5 w-3.5 text-emerald-400" />
            <span>Modèles &amp; Capacités</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('knowledge')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'knowledge'
                ? 'bg-[#1e293b] text-white shadow-xs ring-1 ring-white/10'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-cyan-400" />
            <span>Base de Connaissance</span>
          </button>
        </nav>

        {/* Right Controls: Preset, Freshness, GitHub */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Quick Preset Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setPresetOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/18"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              <span className="max-w-[130px] truncate">
                {currentPreset ? currentPreset.shortLabel : 'Presets rapides'}
              </span>
              <ChevronDown className="h-3.5 w-3.5 opacity-75" />
            </button>

            {presetOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-white/12 bg-[#111827] p-1.5 shadow-2xl">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Appliquer un profil préconfiguré
                </div>
                {CONFIG_PRESETS.map((preset) => {
                  const isActive = preset.id === activePresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        onApplyPreset(preset);
                        setPresetOpen(false);
                        onTabChange('configurator');
                      }}
                      className={`w-full rounded-lg px-2.5 py-2 text-left transition ${
                        isActive
                          ? 'bg-amber-500/15 ring-1 ring-amber-500/30'
                          : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{preset.name}</span>
                        {preset.id === 'traycer-reference' && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                            Réf.
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Data Freshness */}
          <div
            className="hidden items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 py-1.5 text-[11px] text-slate-300 xl:inline-flex"
            title="Date de fraîcheur des 4 rapports Deep Research et des JSON SSOT"
          >
            <CalendarClock className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono">{governanceData.updatedAt}</span>
          </div>

          {/* GitHub Link */}
          <a
            href="https://github.com/kokatrix-wq/takt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#111827] px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-white/20 hover:text-white"
            title="Dépôt GitHub public kokatrix-wq/takt"
          >
            <Github className="h-3.5 w-3.5" />
            <span className="hidden font-mono text-[11px] 2xl:inline">kokatrix-wq/takt</span>
          </a>
        </div>
      </div>
    </header>
  );
}
