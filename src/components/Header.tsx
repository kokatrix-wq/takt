import { useState, useRef, useEffect } from 'react';
import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  Cpu,
  ExternalLink,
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
    <header className="sticky top-0 z-40 border-b border-white/[0.1] bg-[#060807]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-nowrap">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#00c37b]/40 bg-[#0f301f] shadow-inner">
            <span className="font-mono text-sm font-bold tracking-tight text-[#5ee9b5]">T</span>
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#00c37b]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-[#f5f5f5]">Takt</h1>
              <span className="hidden rounded-full border border-[#00c37b]/25 bg-[#0f301f]/70 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#5ee9b5] 2xl:inline-block">
                100% Local · Sans compte
              </span>
            </div>
            <p className="hidden text-[11px] text-[#a0a7a2] sm:block">
              Guides &amp; réglages pour vos agents IA
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Navigation principale"
          className="flex shrink-0 flex-wrap items-center rounded-lg border border-white/[0.1] bg-[#121513] p-1"
        >
          <button
            type="button"
            onClick={() => onTabChange('configurator')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'configurator'
                ? 'bg-[#0f301f] text-[#f5f5f5] shadow-xs ring-1 ring-[#00c37b]/40'
                : 'text-[#a0a7a2] hover:text-[#f5f5f5]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#00c37b]" />
            <span>Configurateur .md</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('models')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'models'
                ? 'bg-[#0f301f] text-[#f5f5f5] shadow-xs ring-1 ring-[#00c37b]/40'
                : 'text-[#a0a7a2] hover:text-[#f5f5f5]'
            }`}
          >
            <Cpu className="h-3.5 w-3.5 text-[#5ee9b5]" />
            <span>Modèles &amp; Capacités</span>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('knowledge')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition ${
              activeTab === 'knowledge'
                ? 'bg-[#0f301f] text-[#f5f5f5] shadow-xs ring-1 ring-[#00c37b]/40'
                : 'text-[#a0a7a2] hover:text-[#f5f5f5]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-[#00bcfe]" />
            <span>Base de Connaissance</span>
          </button>
        </nav>

        {/* Right Controls: Preset, Freshness, Prominent GitHub */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Quick Preset Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setPresetOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#121513] px-2.5 py-1.5 text-xs font-medium text-[#f5f5f5] transition hover:border-[#00c37b]/50 hover:bg-[#1d201e]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#00c37b]" />
              <span className="max-w-[130px] truncate">
                {currentPreset ? currentPreset.shortLabel : 'Presets rapides'}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#a0a7a2]" />
            </button>

            {presetOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-white/[0.14] bg-[#121513] p-1.5 shadow-2xl shadow-black/75">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#a0a7a2]">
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
                          ? 'bg-[#0f301f] ring-1 ring-[#00c37b]/45'
                          : 'hover:bg-[#1d201e]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#f5f5f5]">{preset.name}</span>
                        {preset.id === 'traycer-reference' && (
                          <span className="rounded bg-[#00c37b]/20 px-1.5 py-0.5 font-mono text-[10px] text-[#5ee9b5]">
                            Réf.
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#a0a7a2]">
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
            className="hidden items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#121513] px-2.5 py-1.5 text-[11px] text-[#d6dbd7] xl:inline-flex"
            title="Date de fraîcheur des 4 rapports Deep Research et des JSON SSOT"
          >
            <CalendarClock className="h-3.5 w-3.5 text-[#00c37b]" />
            <span className="font-mono">{governanceData.updatedAt}</span>
          </div>

          {/* Prominent GitHub Link */}
          <a
            href="https://github.com/kokatrix-wq/takt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#00c37b]/45 bg-[#0f301f]/80 px-3 py-1.5 text-xs font-semibold text-[#a4f4cf] transition hover:border-[#00d294] hover:bg-[#00c37b] hover:text-[#010f07]"
            title="Voir le code source et contribuer sur GitHub (kokatrix-wq/takt)"
          >
            <Github className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline 2xl:hidden">GitHub</span>
            <span className="hidden font-mono text-[11px] 2xl:inline">kokatrix-wq/takt</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
          </a>
        </div>
      </div>
    </header>
  );
}
