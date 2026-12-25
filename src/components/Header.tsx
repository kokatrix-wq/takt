import { lazy, Suspense, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Sparkles, SlidersHorizontal, type LucideIcon } from 'lucide-react';
import { ChunkErrorBoundary } from './ChunkErrorBoundary';
import { FreshnessBadge } from './FreshnessBadge';
import { Logo, Wordmark } from './Logo';

const GiveToAiDialog = lazy(() => import('./GiveToAiDialog'));

/** `models` désigne le Répertoire (id conservé). */
export type AppTab = 'models' | 'configurator';

interface HeaderProps {
  activeTab: AppTab;
  onTabChange: (tab: AppTab) => void;
}

export const TABS: readonly { id: AppTab; label: string; icon: LucideIcon }[] = [
  { id: 'models', label: 'Répertoire', icon: BookOpen },
  { id: 'configurator', label: 'Configurateur .md', icon: SlidersHorizontal },
];

export function Header({ activeTab, onTabChange }: HeaderProps) {
  const tabRefs = useRef<Partial<Record<AppTab, HTMLButtonElement | null>>>({});
  const [dialogOpen, setDialogOpen] = useState(false);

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
                <Wordmark />
              </h1>
              <span className="hidden rounded-full border border-border bg-surface px-2 py-0.5 text-xs uppercase tracking-wider text-ink-secondary 2xl:inline-block">
                100% Local · Sans compte
              </span>
            </div>
            <p className="hidden text-[13px] leading-5 text-ink-muted xl:block">
              Guides &amp; réglages pour vos agents IA
            </p>
          </div>
        </div>

        {/* Navigation Tabs : sous `md`, seconde ligne pleine largeur */}
        <nav
          aria-label="Navigation principale"
          className="flex min-w-0 max-w-full items-stretch gap-1.5 max-md:order-last max-md:w-full lg:gap-3"
        >
          <div
            role="tablist"
            aria-label="Sections de Takt"
            onKeyDown={handleTabKeyDown}
            className="flex min-w-0 items-stretch rounded-lg max-md:grow border border-border bg-surface p-1"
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
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-1.5 py-1.5 text-[13px] font-medium transition max-md:grow lg:px-2.5 lg:text-sm ${
                    selected
                      ? 'bg-action-surface text-ink shadow-xs ring-1 ring-action/45'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon
                    className={`hidden h-3.5 w-3.5 lg:block ${selected ? 'text-action-text' : 'text-ink-muted'}`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setDialogOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-action px-2 py-2 text-[13px] font-semibold text-action-ink transition hover:bg-action-hover lg:px-3 lg:text-sm"
          >
            <Sparkles className="hidden h-4 w-4 lg:block" aria-hidden="true" />
            Donner à mon IA
          </button>
        </nav>

        <FreshnessBadge />
      </div>
      {dialogOpen && (
        <ChunkErrorBoundary
          title="Impossible d’ouvrir « Donner à mon IA »."
          advice="Vérifiez votre connexion et rechargez la page."
        >
          <Suspense fallback={<p role="status" className="text-center text-sm">Ouverture…</p>}>
            {createPortal(<GiveToAiDialog onClose={() => setDialogOpen(false)} />, document.body)}
          </Suspense>
        </ChunkErrorBoundary>
      )}
    </header>
  );
}
