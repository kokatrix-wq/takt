import { useRef, type KeyboardEvent } from 'react';
import {
  BookOpen,
  CalendarClock,
  Cpu,
  ExternalLink,
  Github,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import { governanceData } from '../data/ssot';

export type AppTab = 'configurator' | 'models' | 'knowledge';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
}

const TABS: readonly { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'configurator', label: 'Configurateur .md', icon: SlidersHorizontal },
  { id: 'models', label: 'Modèles & Capacités', icon: Cpu },
  { id: 'knowledge', label: 'Base de Connaissance', icon: BookOpen },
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
    <header className="sticky top-0 z-40 border-b border-border bg-bg/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1520px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-nowrap">
        {/* Brand */}
        <div className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border-strong bg-surface-active shadow-inner">
            <span className="font-mono text-base font-bold tracking-tight text-ink">T</span>
            <span className="mt-2 h-1.5 w-1.5 rounded-full bg-ink-muted" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-ink">Takt</h1>
              <span className="hidden rounded-full border border-border bg-surface px-2 py-0.5 text-xs uppercase tracking-wider text-ink-secondary 2xl:inline-block">
                100% Local · Sans compte
              </span>
            </div>
            <p className="hidden text-[13px] leading-5 text-ink-muted sm:block">
              Guides &amp; réglages pour vos agents IA
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav aria-label="Navigation principale" className="min-w-0 max-w-full lg:shrink-0">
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
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium whitespace-nowrap transition ${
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
          <div
            className="hidden items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[13px] text-ink-secondary xl:inline-flex"
            title={`Date de fraîcheur des ${reportCount} rapports Deep Research et des JSON SSOT`}
          >
            <CalendarClock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            <span className="tabular-nums">{governanceData.updatedAt}</span>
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
            <ExternalLink className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
