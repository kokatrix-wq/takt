import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { cardHref, parseCardHash } from './cardLink';
import { dossierHref, parseDossierHash, reportHref } from './dossierLink';
import { jumpToAnchor, parseAnchor } from './hashLink';

export const HOME = '/';
export const CONFIGURATOR = '/configurateur';
export const ORCHESTRATORS_PAGE = '/orchestrateurs';
export const PITFALLS_PAGE = '/pieges';
export const NOTATION_PAGE = '/notation';
export const CHANGELOG_PAGE = '/nouveautes';

export interface View {
  initialTab: 'models' | 'configurator';
  initialSection: 'models' | 'orchestrators' | 'changelog' | 'reports';
  cardId: string | null;
  dossierId: string | null;
  reportId: string | null;
  /** Adresse de la page, sans fragment. */
  href: string;
}

const BASE: View = {
  initialTab: 'models',
  initialSection: 'models',
  cardId: null,
  dossierId: null,
  reportId: null,
  href: HOME,
};

const PAGES = new Map<string, View>([
  [HOME, BASE],
  [CONFIGURATOR, { ...BASE, initialTab: 'configurator', href: CONFIGURATOR }],
  [ORCHESTRATORS_PAGE, { ...BASE, initialSection: 'orchestrators', href: ORCHESTRATORS_PAGE }],
  [PITFALLS_PAGE, { ...BASE, initialSection: 'reports', href: PITFALLS_PAGE }],
  [NOTATION_PAGE, { ...BASE, initialSection: 'reports', href: NOTATION_PAGE }],
  [CHANGELOG_PAGE, { ...BASE, initialSection: 'changelog', href: CHANGELOG_PAGE }],
]);

const cardView = (cardId: string): View => ({ ...BASE, cardId, href: cardHref(cardId) });
const dossierView = (dossierId: string): View => ({
  ...BASE, initialSection: 'reports', dossierId, href: dossierHref(dossierId),
});
const reportView = (reportId: string): View => ({
  ...BASE, initialSection: 'reports', reportId, href: reportHref(reportId),
});
const FOLDERS = { modeles: cardView, dossiers: dossierView, rapports: reportView };

/** Vue portée par le fragment : lien de configuration, ou ancien lien (`#fiche=`, `#dossier=`, `#rapport=`, `#section=`). */
function parseHashView(hash: string): View | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.has('config')) return PAGES.get(CONFIGURATOR)!;
  const cardId = parseCardHash(hash);
  if (cardId) return cardView(cardId);
  const dossierId = parseDossierHash(hash);
  if (dossierId) return dossierView(dossierId);
  const reportId = params.get('rapport');
  if (reportId) return reportView(reportId);
  const section = params.get('section');
  return (section === 'modeles' ? BASE : PAGES.get(`/${section}`)) ?? null;
}

function parsePath(pathname: string): View | null {
  const path = pathname.replace(/(?:\/index\.html|\/)$/, '') || HOME;
  const page = PAGES.get(path);
  if (page) return page;
  const [, folder, id] = /^\/(modeles|dossiers|rapports)\/([^/]+)$/.exec(path) ?? [];
  // `/modeles/<id>.md` est un fichier, pas une page de l'application.
  if (!folder || !id || id.endsWith('.md')) return null;
  try {
    return FOLDERS[folder as keyof typeof FOLDERS](decodeURIComponent(id));
  } catch {
    return null;
  }
}

function splitAddress(address: string): [path: string, hash: string] {
  const at = address.indexOf('#');
  return at < 0 ? [address, ''] : [address.slice(0, at), address.slice(at)];
}

/** Vue d'une adresse du site (`/modeles/x#onglet=notes`), ou `null`. L'existence de l'id n'est pas vérifiée. */
export function parseView(address: string): View | null {
  const [path, hash] = splitAddress(address);
  return parseHashView(hash) ?? parsePath(path.split('?')[0]!);
}

/**
 * Nouvelle adresse d'un ancien lien, onglet et ancre conservés ; `null` si l'adresse est déjà la bonne.
 * Une configuration reste dans le fragment : seul le chemin change.
 */
export function modernAddress(address: string): string | null {
  const [, hash] = splitAddress(address);
  const view = parseHashView(hash);
  if (!view) return null;
  const kept = hash.slice(1).split('&').filter((part) => /^(config|onglet|ancre)=/.test(part));
  const next = view.href + (kept.length ? `#${kept.join('&')}` : '');
  return next === address ? null : next;
}

export const currentAddress = () => window.location.pathname + window.location.hash;

/** À appeler avant le premier rendu : les composants lisent ensuite une adresse à jour. */
export function replaceLegacyAddress(): void {
  const next = modernAddress(currentAddress());
  if (next) history.replaceState(history.state, '', next);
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
      const replaced = modernAddress(currentAddress());
      const address = replaced ?? currentAddress();
      const parsed = parseView(address);
      const isConfig = /[#&]config=/.test(address);
      // Une ancre ou un onglet seul ne change pas la vue.
      const view = parsed?.href === current.current.view.href && !isConfig ? null : parsed;
      const entry = { view: view ?? current.current.view, y: view ? 0 : window.scrollY, catalogDistance: distanceToCatalog(current.current) };
      const key = nextKey();
      history.replaceState({ ...history.state, taktKey: key }, '', replaced ?? undefined);
      entries.set(key, entry);
      current.current = entry;
      if (!view) {
        const anchor = parseAnchor(location.hash);
        if (anchor) jumpToAnchor(anchor);
        return;
      }
      if (isConfig) loadConfig(location.hash);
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

  function navigate(address: string, replace = false) {
    const view = parseView(address);
    if (!view) return;
    if (!replace && view.href === current.current.view.href) return;
    current.current.y = window.scrollY;
    const key = replace ? history.state.taktKey : nextKey();
    const entry = { view, y: 0, catalogDistance: replace ? 0 : distanceToCatalog(current.current) };
    entries.set(key, entry);
    current.current = entry;
    if (replace) history.replaceState({ ...history.state, taktKey: key }, '', address);
    else history.pushState({ taktKey: key }, '', address);
    setPage({ view, y: 0, restore: false });
  }

  function followLink(event: MouseEvent) {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element).closest('a');
    const href = link?.getAttribute('href');
    if (!href?.startsWith('/') || link?.target || link?.hasAttribute('download')) return;
    const view = parseView(href);
    // Fragment de la page courante ou configuration : le navigateur suit le lien, `follow` prend le relais.
    if (!view || /#.*config=/.test(href) || (href.includes('#') && view.href === current.current.view.href)) return;
    event.preventDefault();
    navigate(href);
  }

  function closeCard() {
    if (current.current.catalogDistance) history.go(-current.current.catalogDistance);
    else navigate(HOME, true);
  }

  return { view: page.view, restoreScroll: page.restore, followLink, closeCard, navigate };
}
