import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CARD_TABS, cardHref, parseCardTab, type CardTab } from '../../cardLink';
import { tabKeyDown } from '../tabKeyDown';

const labels: Record<CardTab, string> = {
  essentiel: 'Essentiel',
  notes: 'Notes',
  mesures: 'Mesures',
  couts: 'Coûts et limites',
  bugs: 'Bugs',
  sources: 'Sources',
  tout: 'Tout afficher',
};

export const cardTabId = (tab: CardTab) => `card-tab-${tab}`;
const panelId = (tab: CardTab) => `card-panel-${tab}`;
const readTab = () => parseCardTab(typeof window === 'undefined' ? '' : window.location.hash);

interface CardTabsProps {
  modelId: string;
  bugCount: number;
  children: (tab: CardTab) => ReactNode;
}

export function CardTabs({ modelId, bugCount, children }: CardTabsProps) {
  const [active, setActive] = useState(readTab);
  const start = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const sync = () => setActive(readTab());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  useLayoutEffect(() => {
    const list = bar.current!;
    const selected = document.getElementById(cardTabId(active))!;
    const reveal = () => {
      if (list.scrollWidth > list.clientWidth) {
        list.scrollLeft = selected.offsetLeft - (list.clientWidth - selected.offsetWidth) / 2;
      }
    };
    const fade = () => {
      const left = list.scrollLeft > 1 ? 'transparent, currentColor 3.5rem' : 'currentColor';
      const right =
        list.scrollLeft + list.clientWidth < list.scrollWidth - 1
          ? 'currentColor calc(100% - 3.5rem), transparent'
          : 'currentColor';
      list.style.maskImage = `linear-gradient(to right, ${left}, ${right})`;
    };
    const observer = new ResizeObserver(() => {
      reveal();
      fade();
    });
    observer.observe(list);
    observer.observe(selected);
    list.addEventListener('scroll', fade);
    return () => {
      list.removeEventListener('scroll', fade);
      observer.disconnect();
    };
  }, [active]);

  const select = (tab: CardTab) => {
    const list = bar.current!;
    const top =
      start.current!.getBoundingClientRect().top - parseFloat(getComputedStyle(list.parentElement!).top);
    if (top < 0) window.scrollBy({ top, behavior: 'instant' });
    window.history.replaceState(window.history.state, '', cardHref(modelId, tab));
    setActive(tab);
  };

  return (
    <div ref={start}>
      <div className="sticky top-[var(--takt-header-h)] z-10 border-b border-border bg-bar">
        <div
          ref={bar}
          role="tablist"
          aria-label="Rubriques de la fiche"
          onKeyDown={(event) => tabKeyDown(event, CARD_TABS, active, select, cardTabId)}
          className="relative flex overflow-x-auto [scrollbar-width:none]"
        >
          {CARD_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={cardTabId(tab)}
              aria-controls={panelId(tab)}
              aria-selected={tab === active}
              tabIndex={tab === active ? 0 : -1}
              onClick={() => select(tab)}
              className={`min-h-11 shrink-0 border-b-2 px-3 text-sm font-semibold focus-visible:-outline-offset-4 sm:px-4 ${
                tab === active
                  ? 'border-action bg-action-surface text-action-text-strong'
                  : 'border-transparent text-ink-muted hover:bg-surface hover:text-ink'
              }`}
            >
              {labels[tab]}
              {tab === 'bugs' && ` (${bugCount})`}
            </button>
          ))}
        </div>
      </div>
      {CARD_TABS.map((tab) => (
        <div
          key={tab}
          role="tabpanel"
          id={panelId(tab)}
          aria-labelledby={cardTabId(tab)}
          hidden={tab !== active}
          tabIndex={0}
          className="space-y-5 pt-4 [scroll-margin-top:calc(var(--takt-header-h)+3rem)] [&_:is(a,button)]:[scroll-margin-top:calc(var(--takt-header-h)+3rem)] max-sm:[&_a]:inline-flex max-sm:[&_a]:min-h-10 max-sm:[&_a]:max-w-full max-sm:[&_a]:items-center"
        >
          {tab === active && children(tab)}
        </div>
      ))}
    </div>
  );
}
