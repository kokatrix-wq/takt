import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { parseCardHash } from './cardLink';
import { parseDossierHash } from './dossierLink';

export const HOME = '#section=modeles';
export const CONFIGURATOR = '#section=configurateur';

export interface View {
  initialTab: 'models' | 'configurator';
  initialSection: 'models' | 'orchestrators' | 'reports';
  cardId: string | null;
  dossierId: string | null;
  reportId: string | null;
  href: string;
}

export function parseView(hash: string): View | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const base: View = {
    initialTab: 'models',
    initialSection: 'models',
    cardId: null,
    dossierId: null,
    reportId: null,
    href: HOME,
  };
  if (!hash) return base;
  if (params.has('config')) return { ...base, initialTab: 'configurator', href: CONFIGURATOR };
  const cardId = parseCardHash(hash);
  if (cardId) return { ...base, cardId, href: '#fiche=' + encodeURIComponent(cardId) };
  const dossierId = parseDossierHash(hash);
  const reportId = dossierId ? null : params.get('rapport');
  if (dossierId || reportId) {
    return {
      ...base, initialSection: 'reports', dossierId, reportId,
      href: dossierId ? '#dossier=' + encodeURIComponent(dossierId) : '#rapport=' + encodeURIComponent(reportId!),
    };
  }
  switch (params.get('section')) {
    case 'configurateur': return { ...base, initialTab: 'configurator', href: CONFIGURATOR };
    case 'modeles': return base;
    case 'orchestrateurs': return { ...base, initialSection: 'orchestrators', href: '#section=orchestrateurs' };
    case 'pieges': return { ...base, initialSection: 'reports', href: '#section=pieges' };
    case 'notation': return { ...base, initialSection: 'reports', href: '#section=notation' };
    default: return null; // Une ancre seule ne change pas la vue.
  }
}

let sequence = 0;
function nextKey() {
  return `${performance.timeOrigin}-${++sequence}`;
}

interface Entry {
  view: View;
  y: number;
  catalogDistance: number;
}

// « Modèles » saute les fiches intermédiaires, tandis que Retour les parcourt une à une.
function distanceToCatalog(previous: Entry) {
  if (previous.view.href === HOME) return 1;
  return previous.view.cardId && previous.catalogDistance ? previous.catalogDistance + 1 : 0;
}

// Le lecteur et son Markdown peuvent arriver en deux temps, après le changement d'URL.
function restorePosition(y: number) {
  window.scrollTo({ top: y, behavior: 'instant' });
  if (window.scrollY >= y) return;
  const observer = new ResizeObserver(() => {
    window.scrollTo({ top: y, behavior: 'instant' });
    if (window.scrollY >= y) stop();
  });
  const timer = window.setTimeout(stop, 5000);
  function stop() {
    observer.disconnect();
    clearTimeout(timer);
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('keydown', stop);
  }
  window.addEventListener('wheel', stop);
  window.addEventListener('touchstart', stop);
  window.addEventListener('keydown', stop);
  observer.observe(document.body);
  return stop;
}

export function useNavigation(initial: View, loadConfig: (hash: string) => void) {
  const [page, setPage] = useState<{ view: View; y?: number; restore: boolean }>({
    view: initial, restore: false,
  });
  const [entries] = useState(() => new Map<string, Entry>());
  const current = useRef<Entry>({ view: initial, y: 0, catalogDistance: 0 });

  useLayoutEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const key = nextKey();
    history.replaceState({ ...history.state, taktKey: key }, '');
    entries.set(key, current.current);
    const remember = () => { current.current.y = window.scrollY; };
    // Les liens collés et location.hash créent une entrée sans état. Un Retour, en revanche,
    // retrouve sa clé et ne doit surtout pas réimporter une ancienne configuration.
    const follow = () => {
      const known = entries.get(history.state?.taktKey);
      if (known === current.current) return;
      if (known) {
        current.current = known;
        setPage({ view: known.view, y: known.y, restore: true });
        return;
      }
      const view = parseView(location.hash);
      const entry = { view: view ?? current.current.view, y: view ? 0 : window.scrollY, catalogDistance: distanceToCatalog(current.current) };
      const key = nextKey();
      history.replaceState({ ...history.state, taktKey: key }, '');
      entries.set(key, entry);
      current.current = entry;
      if (!view) return;
      if (view.href === CONFIGURATOR) loadConfig(location.hash);
      setPage({ view, y: 0, restore: false });
    };
    window.addEventListener('scroll', remember);
    window.addEventListener('popstate', follow);
    window.addEventListener('hashchange', follow);
    return () => {
      window.removeEventListener('scroll', remember);
      window.removeEventListener('popstate', follow);
      window.removeEventListener('hashchange', follow);
      history.scrollRestoration = previous;
    };
  }, [entries, loadConfig]);

  useLayoutEffect(() => {
    if (page.y !== undefined) return restorePosition(page.y);
  }, [page]);

  function navigate(hash: string, replace = false) {
    const view = parseView(hash);
    if (!view) return;
    if (!replace && view.href === current.current.view.href) return;
    current.current.y = window.scrollY;
    const key = replace ? history.state.taktKey : nextKey();
    const entry = { view, y: 0, catalogDistance: replace ? 0 : distanceToCatalog(current.current) };
    entries.set(key, entry);
    current.current = entry;
    if (replace) history.replaceState({ ...history.state, taktKey: key }, '', hash);
    else history.pushState({ taktKey: key }, '', hash);
    setPage({ view, y: 0, restore: false });
  }

  function followLink(event: MouseEvent) {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest('a');
    const href = link?.getAttribute('href');
    if (!href?.startsWith('#') || link?.target || link?.hasAttribute('download')) return;
    const params = new URLSearchParams(href.slice(1));
    if (params.has('ancre') || params.has('config') || !parseView(href)) return;
    event.preventDefault();
    navigate(href);
  }

  function closeCard() {
    if (current.current.catalogDistance) history.go(-current.current.catalogDistance);
    else navigate(HOME, true);
  }

  return { view: page.view, restoreScroll: page.restore, followLink, closeCard, navigate };
}
