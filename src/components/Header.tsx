import { useRef, type KeyboardEvent } from 'react';
import {
  BookOpen,
  CalendarClock,
  ExternalLink,
  Github,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import { governanceData } from '../data/ssot';
import { FreshnessBadge } from './FreshnessBadge';
import { Logo } from './Logo';

/** `models` désigne l'Encyclopédie (id conservé). */
export type AppTab = 'models' | 'configurator';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
}

export const TABS: readonly { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'models', label: 'Encyclopédie', icon: BookOpen },
  { id: 'configurator', label: 'Configurateur .md', icon: SlidersHorizontal },
];

export function Header({ activeTab, onTabChange }: HeaderProps) {
  const tabRefs = useRef<Partial<Record<AppTab, HTMLButtonElement | null>>>({});
  const reportCount = governanceData.reportMeta.length;

  // Navigation clavier des onglets (motif ARIA « tabs », activation automatique).
  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.findIndex((t) => t.id === activeTab);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = TABS[nextIndex]!.id;
    onTabChange(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/70 lg:bg-bg/55 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-nowrap">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2.5">
          <Logo size={32} className="h-8 w-8 shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <h1 aria-label="Takt" className="text-base font-semibold tracking-tight text-ink">
                <span aria-hidden="true">
                  <span className="text-brand-1">T</span><span className="text-brand-2">a</span><span className="text-brand-3">k</span><span className="text-brand-4">t</span>
                </span>
              </h1>
              <span className="hidden rounded-full border border-border bg-surface px-2 py-0.5 text-xs uppercase tracking-wider text-ink-secondary 2xl:inline-block">
                100% Local · Sans compte
              </span>
            </div>
            <p className="hidden text-[13px] leading-5 text-ink-muted sm:block">
              Guides &amp; réglages pour vos agents IA
            </p>
          </div>
        </div>

        {/* Navigation Tabs : sous `md`, seconde ligne pleine largeur */}
        <nav
          aria-label="Navigation principale"
          className="min-w-0 max-w-full max-md:order-last max-md:w-full lg:shrink-0"
        >
          <div
            role="tablist"
            aria-label="Sections de Takt"
            onKeyDown={handleTabKeyDown}
            className="flex flex-wrap items-center rounded-lg border border-border bg-surface p-1"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`takt-tab-${tab.id}`}
                  aria-selected={selected}
                  aria-controls={selected ? `takt-panel-${tab.id}` : undefined}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition max-md:flex-1 max-md:justify-center ${
                    selected
                      ? 'bg-action-surface text-ink shadow-xs ring-1 ring-action/45'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${selected ? 'text-action-text' : 'text-ink-muted'}`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Right Controls: Freshness, Prominent GitHub */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Data Freshness */}
          {/* Masqué de md à xl : la ligne n'a pas la place (date des rapports : à partir de 2xl). */}
          <FreshnessBadge className="md:hidden xl:flex" />
          <div
            className="hidden items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[13px] text-ink-secondary 2xl:inline-flex"
            title={`Date des ${reportCount} rapports Deep Research et des JSON SSOT, distincte de la fraîcheur du catalogue`}
          >
            <CalendarClock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span className="whitespace-nowrap tabular-nums">Rapports : {governanceData.updatedAt}</span>
          </div>

          {/* Prominent GitHub Link */}
          <a
            href="https://github.com/kokatrix-wq/takt"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-action/45 bg-action-surface/80 px-3 py-1.5 text-sm font-semibold text-action-text-strong transition hover:border-action-hover hover:bg-action hover:text-action-ink"
            title="Voir le code source et contribuer sur GitHub (kokatrix-wq/takt)"
            aria-label="Code source sur GitHub (kokatrix-wq/takt, nouvel onglet)"
          >
            <Github className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline 2xl:hidden">GitHub</span>
            <span className="hidden font-mono text-[13px] 2xl:inline">kokatrix-wq/takt</span>
            <ExternalLink className="h-3 w-3 shrink-0 opacity-75 max-sm:hidden" aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
