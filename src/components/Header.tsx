import {
  lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, ChevronDown, Sparkles, SlidersHorizontal } from 'lucide-react';
import { CATALOG_COUNTS, CATALOG_UPDATED_AT, getCardMeta } from '../data/cards';
import changelogLatest from '../data/changelog-latest.json';
import { DOSSIER_COUNT } from '../data/dossierCount';
import { ORCHESTRATORS, governanceData, orchestratorsData } from '../data/ssot';
import {
  CHANGELOG_PAGE, CONFIGURATOR, HOME, NOTATION_PAGE, ORCHESTRATORS_PAGE, PITFALLS_PAGE, parseView, type View,
} from '../navigation';
import { formatDate } from './catalog/format';
import { ChunkErrorBoundary } from './ChunkErrorBoundary';
import { FreshnessBadge } from './FreshnessBadge';
import { BackToTop } from './Logo';

const DocumentLinks = lazy(() => import('./DocumentLinks'));
const GiveToAiDialog = lazy(() => import('./GiveToAiDialog'));
const desktop = () => window.matchMedia('(min-width: 64rem)');
function subscribe(listener: () => void) {
  const media = desktop();
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

function subscribeScroll(listener: () => void) {
  window.addEventListener('scroll', listener, { passive: true });
  return () => window.removeEventListener('scroll', listener);
}

const sections: readonly { href: string; label: string; count?: number }[] = [
  { href: HOME, label: 'Modèles', count: CATALOG_COUNTS.cards + CATALOG_COUNTS.backlog },
  { href: ORCHESTRATORS_PAGE, label: 'Orchestrateurs', count: ORCHESTRATORS.length },
  { href: CHANGELOG_PAGE, label: 'Nouveautés' },
];
type Report = { id: string; updatedAt: string };
type Dossier = { id: string; researchedAt: string };
export function currentDocument(view: View, dossiers: readonly Dossier[], reports: readonly Report[]) {
  const { cardId, dossierId, reportId, href } = view;
  if (dossierId) {
    const dossier = dossiers.find((d) => d.id === dossierId);
    return { label: getCardMeta(dossierId)?.name ?? dossierId, date: dossier?.researchedAt };
  }
  if (reportId) {
    const source = governanceData.reportMeta.find((s) => s.id === reportId);
    return { label: source?.shortTitle ?? 'Rapport introuvable', date: reports.find((r) => r.id === reportId)?.updatedAt };
  }
  if (cardId) {
    const card = getCardMeta(cardId);
    return { label: card?.name ?? 'Modèles', date: card?.lastVerifiedAt };
  }
  if (href === PITFALLS_PAGE) return { label: 'Registre des pièges', date: governanceData.updatedAt };
  if (href === NOTATION_PAGE) return { label: 'Notation', date: null };
  if (href === CHANGELOG_PAGE) return { label: 'Nouveautés', date: changelogLatest.updatedAt };
  return view.initialSection === 'orchestrators'
    ? { label: 'Orchestrateurs', date: orchestratorsData.updatedAt }
    : { label: 'Modèles', date: CATALOG_UPDATED_AT };
}

const itemStyle = 'flex min-h-10 items-center gap-2 rounded-md px-2 py-1 text-sm text-ink-secondary hover:bg-surface-active hover:text-ink aria-[current=page]:bg-action-surface aria-[current=page]:text-action-text-strong';
const barStyle = 'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium hover:text-ink ';
const toggleStyle = 'inline-flex min-h-10 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-active';
const panelStyle = 'absolute top-full z-50 max-h-[calc(100dvh-var(--takt-header-h)-1rem)] overflow-y-auto overscroll-contain rounded-xl border border-border-strong bg-surface p-3 shadow-xl';

export const TABS = [
  { id: 'models', href: HOME, label: 'Répertoire', icon: BookOpen },
  { id: 'configurator', href: CONFIGURATOR, label: 'Configurateur .md', icon: SlidersHorizontal },
];

export function Header({ view = parseView(HOME)! }: { view?: View }) {
  const wide = useSyncExternalStore(subscribe, () => desktop().matches, () => true);
  const scrolled = useSyncExternalStore(subscribeScroll, () => window.scrollY > 8, () => false);
  const header = useRef<HTMLElement>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [open, setOpen] = useState<'directory' | 'main' | null>(null);
  const [dossiers, setDossiers] = useState<readonly Dossier[]>([]);
  const [reports, setReports] = useState<readonly Report[]>([]);
  const { initialTab, initialSection, href, dossierId, cardId } = view;
  const documents = initialSection === 'reports';
  const directoryOpen = open === 'directory';
  const mainOpen = open === 'main';
  const current = currentDocument(view, dossiers, reports);
  useEffect(() => {
    if (!view.reportId) return;
    import('../data/reports/manifest.json').then((m) => setReports(m.default.reports), () => setReports([]));
  }, [view.reportId]);
  useEffect(() => {
    if (!dossierId) return;
    import('../data/modelReportsLoader').then(
      (m) => setDossiers(m.MODEL_DOSSIERS),
      () => setDossiers([]),
    );
  }, [dossierId]);

  useLayoutEffect(() => {
    const node = header.current!;
    const measure = () => document.documentElement.style.setProperty('--takt-header-h', node.getBoundingClientRect().height + 'px');
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [wide, initialTab]);

  function dismiss() {
    setOpen(null);
    header.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!(e.target instanceof Element) || !e.target.closest(`[data-disclosure="${open}"]`)) setOpen(null);
    };
    const close = () => setOpen(null);
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('popstate', close);
    const media = desktop();
    media.addEventListener('change', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('popstate', close);
      media.removeEventListener('change', close);
    };
  }, [open]);

  const date = current.date && (
    <time dateTime={current.date} className="ml-auto shrink-0 text-[13px] text-ink-muted">
      Données du {formatDate(current.date)}
    </time>
  );
  const links = sections.map((s) => (
    <a key={s.href} href={s.href} aria-current={href === s.href ? 'page' : undefined}
      className={wide ? barStyle + (href === s.href || (cardId && s.href === HOME) ? 'border-action text-ink' : 'border-transparent text-ink-muted') : itemStyle}>
      {s.label}{s.count !== undefined ? ` (${s.count})` : ''}
    </a>
  ));
  const directory = (
    <nav aria-label="Sections du Répertoire" className="relative mx-auto flex min-w-0 max-w-[1520px] items-center lg:h-[46px] lg:gap-1 lg:px-6">
      {wide && links}
      <div data-disclosure="directory" className="min-w-0 lg:shrink-0">
        <button type="button" aria-expanded={directoryOpen} aria-controls="directory-links"
          className={wide ? barStyle + (documents ? 'border-action text-ink' : 'border-transparent text-ink-muted') : toggleStyle + ' max-w-full'}
          onClick={() => setOpen(directoryOpen ? null : 'directory')}>
          <span className="truncate">
            {wide ? `Dossiers de fond (${DOSSIER_COUNT})` : initialTab === 'configurator' ? 'Configurateur' :
              (documents ? 'Dossiers · ' : cardId ? 'Fiche · ' : '') + current.label.replace(/^Claude /, '')}
          </span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </button>
        <div id="directory-links" hidden={!directoryOpen}
          className={panelStyle + ' max-lg:fixed max-lg:inset-x-3 max-lg:top-[var(--takt-header-h)] lg:left-[min(19vw,300px)] lg:w-[min(78vw,850px)]'}>
          {directoryOpen && (
            <>
              {!wide && <div className="mb-4 items-center gap-2 border-b border-border pb-2 md:flex">{links}{initialTab === 'models' && date}</div>}
              <ChunkErrorBoundary title="Impossible de charger les dossiers." advice="Vérifiez votre connexion et rechargez la page.">
                <Suspense fallback={<p role="status">Chargement des dossiers…</p>}>
                  <DocumentLinks href={href} itemStyle={itemStyle} />
                </Suspense>
              </ChunkErrorBoundary>
            </>
          )}
        </div>
      </div>
      {wide && (documents || cardId) && <span className="truncate px-2 text-sm text-ink-secondary">{current.label}</span>}
      {wide && date}
    </nav>
  );

  return (
    <header ref={header} className="sticky top-0 z-40 border-b border-transparent"
      onClick={(event) => {
        if (open && (event.target as Element).closest('a')) dismiss();
      }}>
      {/* Transparent en haut de page ; au défilement, la teinte du pied de page rendue presque opaque. */}
      <div aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 -bottom-px -z-10 border-b border-border bg-bar/90 backdrop-blur-xl transition-opacity duration-300 motion-reduce:transition-none ${scrolled ? 'opacity-100' : 'opacity-0'}`} />
      <div className="mx-auto flex min-h-[55px] max-w-[1520px] items-center justify-between gap-2 px-4 sm:px-6 lg:py-2.5 xl:py-1">
        <div className="shrink-0">
          <div className="flex items-center gap-2">
            <h1 aria-label="Takt"><BackToTop compact /></h1>
            <span className="hidden rounded-full border border-border bg-surface px-2 py-0.5 text-xs uppercase tracking-wider text-ink-secondary 2xl:inline-block">
              Gratuit · Sans compte
            </span>
          </div>
          <p className="hidden text-[13px] leading-5 text-ink-muted xl:block">
            Répertoire détaillé, guides et réglages pour vos agents IA
          </p>
        </div>
        {!wide && directory}
        <div data-disclosure="main" className="shrink-0">
          {!wide && (
            <button type="button" aria-expanded={mainOpen} aria-controls="main-links"
              className={toggleStyle} onClick={() => setOpen(mainOpen ? null : 'main')}>Menu</button>
          )}
          <nav aria-label="Navigation principale" id="main-links" hidden={!wide && !mainOpen}
            className={wide ? 'flex items-stretch gap-3' : panelStyle + ' right-3 grid gap-3'}>
            <div className="grid gap-1 rounded-lg lg:flex lg:border lg:border-border lg:bg-surface lg:p-1">
              {TABS.map(({ id, label, href: target, icon: Icon }) => (
                <a key={id} id={`takt-tab-${id}`} aria-current={initialTab === id ? 'page' : undefined} href={target}
                  className={itemStyle + ' lg:min-h-8 lg:px-2.5 lg:font-medium lg:aria-[current=page]:ring-1 lg:aria-[current=page]:ring-action/45'}>
                  <Icon aria-hidden="true" className="size-3.5" />{label}
                </a>
              ))}
            </div>
            <button type="button" aria-haspopup="dialog" onClick={() => { dismiss(); setDialogOpen(true); }}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-action px-3 py-2 text-sm font-semibold text-action-ink transition hover:bg-action-hover">
              <Sparkles className="size-4" aria-hidden="true" />Donner à mon IA
            </button>
            {!wide && <FreshnessBadge />}
          </nav>
        </div>
        {wide && <FreshnessBadge />}
      </div>
      {wide && initialTab === 'models' && <div className={`border-t transition-colors duration-300 motion-reduce:transition-none ${scrolled ? 'border-border-subtle' : 'border-transparent'}`}>{directory}</div>}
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
