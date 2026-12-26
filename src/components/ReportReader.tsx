import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ListTree, RotateCw, Search, X } from 'lucide-react';
import { extractTocHeadings, searchReportBlocks } from '../data/reportsLoader';
import { anchorHref, jumpToAnchor, parseAnchor, withAnchor } from '../hashLink';
import { useModalDialog } from './useModalDialog';
import { MarkdownView } from './MarkdownView';

export interface ReportReaderProps {
  /** Titre de secours pour les extraits de recherche avant le premier titre. */
  title: string;
  /** Libellé du champ de recherche (ex. « Recherche dans R1 » ou « Recherche dans GPT-6.2 Sol »). */
  searchLabel: string;
  /** Nom de l'archive source affichée dans l'en-tête du lecteur, si le document en a une. */
  sourceFile?: string;
  /** Libellé de la date dans l'en-tête (ex. « Mis à jour » ou « Recherche du »). */
  dateLabel?: string;
  /** Date affichée dans l'en-tête. */
  dateValue?: string;
  /** Informations complémentaires dans l'en-tête du lecteur (ex. date de sortie, lien fiche). */
  extraHeaderMeta?: ReactNode;
  /** Contenu Markdown du document, ou `null` pendant le chargement / en erreur. */
  markdown: string | null;
  /** Indique un chargement asynchrone en cours (dossiers modèles). */
  loading?: boolean;
  /** Message d'erreur en cas d'échec de chargement asynchrone. */
  error?: string | null;
  /** Action « Réessayer » en cas d'erreur de chargement. */
  onRetry?: () => void;
  /** Libellé du bouton de réinitialisation de la recherche. */
  resetSearchLabel?: string;
  /** Libellé du type de document dans le message de recherche vide (ex. « ce rapport »). */
  emptySearchSubject?: string;
  /** Attribut `aria-label` du sommaire. */
  tocAriaLabel?: string;
  /** La navigation restaure déjà la position de lecture lors d’un retour. */
  restoreScroll?: boolean;
  /** Identifiant DOM de la région du lecteur. */
  panelId: string;
  /** Identifiant DOM du libellé de ce lecteur. */
  labelledById: string;
}

function MobileContents({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useModalDialog(onClose);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    desktop.addEventListener('change', onClose);
    return () => desktop.removeEventListener('change', onClose);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg/80" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Sommaire et recherche"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-xl border border-border bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-xl"
      >
        <div className="mb-2 flex items-center justify-between pl-2 font-semibold text-ink">
          Sommaire et recherche
          <button type="button" aria-label="Fermer le sommaire" onClick={onClose}
            className="grid size-10 place-items-center rounded-lg border border-border">
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Lecteur commun aux rapports sources et aux dossiers modèles :
 * recherche dans le document, sommaire H2/H3 suivi au défilement, notes en marge, tableaux et images.
 * Doit être monté avec `key={documentId}` pour réinitialiser recherche et sommaire au changement.
 */
export function ReportReader({
  title,
  searchLabel,
  sourceFile,
  dateLabel,
  dateValue,
  extraHeaderMeta,
  markdown,
  loading = false,
  error = null,
  onRetry,
  resetSearchLabel = 'Voir tout le rapport',
  emptySearchSubject = 'ce rapport',
  tocAriaLabel = 'Sommaire du rapport',
  restoreScroll = false,
  panelId,
  labelledById,
}: ReportReaderProps) {
  const uid = useId();
  const searchInputId = `${uid}-search`;

  const [searchQuery, setSearchQuery] = useState('');
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const articleRef = useRef<HTMLElement>(null);
  const tocNavRef = useRef<HTMLElement | null>(null);
  const tocLinkRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const clickLockRef = useRef<{ id: string; until: number } | null>(null);
  const pendingJumpRef = useRef<string | null>(null);
  const initialJump = useRef(true);

  // Fins de ligne normalisées : sur une copie de travail Windows (autocrlf), les `.md` importés en
  // `?raw` contiennent des CRLF, et `extractTocHeadings` (regex ligne à ligne) ne trouverait aucun
  // titre -> sommaire vide. Le sommaire est donc recalculé ici sur le texte normalisé.
  const normalizedMarkdown = useMemo(
    () => (markdown !== null ? markdown.replace(/\r\n?/g, '\n') : null),
    [markdown],
  );
  const toc = useMemo(
    () => (normalizedMarkdown !== null ? extractTocHeadings(normalizedMarkdown) : []),
    [normalizedMarkdown],
  );

  // Recherche sur le texte lu uniquement (ignore la syntaxe `(#source-N)`).
  const searchResults = useMemo(
    () =>
      normalizedMarkdown !== null
        ? searchReportBlocks(normalizedMarkdown, title, searchQuery)
        : null,
    [normalizedMarkdown, title, searchQuery],
  );

  const effectiveActiveHeadingId = useMemo(() => {
    if (activeHeadingId && toc.some((h) => h.id === activeHeadingId)) {
      return activeHeadingId;
    }
    return toc[0]?.id ?? null;
  }, [activeHeadingId, toc]);

  // Revenir au document complet sur `#source-N` depuis un appel de note dans les extraits de recherche.
  const handleJumpToSourceFromSearch = useCallback((sourceNum: number) => {
    pendingJumpRef.current = `source-${sourceNum}`;
    setSearchQuery('');
  }, []);

  // Attendre le texte complet et la restitution du focus à la fermeture du panneau.
  useEffect(() => {
    if (normalizedMarkdown === null || searchResults !== null || mobileOpen) return;
    if (!initialJump.current && !pendingJumpRef.current) return;
    // Chrome rétablit la barre verticale en deux temps après le déverrouillage du body.
    // Sur un long dossier, mesurer dès la première frame peut décaler la cible de plusieurs écrans.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(jump);
    });
    function jump() {
      const pending = pendingJumpRef.current;
      const id = pending ?? (initialJump.current ? parseAnchor(window.location.hash) : null);
      initialJump.current = false;
      pendingJumpRef.current = null;
      if (id) jumpToAnchor(id, !pending && restoreScroll);
    }
    return () => cancelAnimationFrame(frame);
  }, [normalizedMarkdown, searchResults, mobileOpen, restoreScroll]);

  // Suivi du chapitre actif au défilement (lecture seule dans rAF, sans re-rendre MarkdownView).
  useEffect(() => {
    if (normalizedMarkdown === null || searchResults !== null || toc.length === 0) return;

    const headings = toc.map(({ id }) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (!headings.length) return;

    let lastId: string | null = null;
    let rafId: number | null = null;
    const updateActiveHeading = () => {
      rafId = null;
      const lock = clickLockRef.current;
      if (lock && Date.now() < lock.until) {
        lastId = lock.id;
        return;
      }
      clickLockRef.current = null;

      const threshold = parseFloat(getComputedStyle(headings[0]!).scrollMarginTop) + 12;
      let low = 0;
      let high = headings.length;
      while (low + 1 < high) {
        const mid = Math.floor((low + high) / 2);
        if (headings[mid]!.getBoundingClientRect().top <= threshold) low = mid;
        else high = mid;
      }
      const currentId = headings[low]!.id;
      if (currentId !== lastId) {
        lastId = currentId;
        setActiveHeadingId(currentId);
      }
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(updateActiveHeading);
    };

    const releaseClickLock = () => {
      clickLockRef.current = null;
    };

    scheduleUpdate();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('wheel', releaseClickLock, { passive: true });
    window.addEventListener('touchstart', releaseClickLock, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('wheel', releaseClickLock);
      window.removeEventListener('touchstart', releaseClickLock);
    };
  }, [normalizedMarkdown, searchResults, toc]);

  // Garde le chapitre actif visible dans un sommaire long sans jamais faire défiler la page.
  useEffect(() => {
    if (!effectiveActiveHeadingId) return;
    const nav = tocNavRef.current;
    const link = tocLinkRefs.current.get(effectiveActiveHeadingId);
    if (!nav || !link || nav.scrollHeight <= nav.clientHeight) return;

    const navRect = nav.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    const pad = 12;
    if (linkRect.top < navRect.top + pad) {
      nav.scrollTop -= navRect.top + pad - linkRect.top;
    } else if (linkRect.bottom > navRect.bottom - pad) {
      nav.scrollTop += linkRect.bottom - (navRect.bottom - pad);
    }
  }, [effectiveActiveHeadingId, mobileOpen]);

  const handleTocClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, headingId: string) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      setActiveHeadingId(headingId);
      clickLockRef.current = { id: headingId, until: Date.now() + 1800 };

      if (searchQuery || mobileOpen) {
        pendingJumpRef.current = headingId;
        setSearchQuery('');
        closeMobile();
      } else {
        jumpToAnchor(headingId);
      }
    },
    [searchQuery, mobileOpen, closeMobile],
  );

  const hasHeader = Boolean(sourceFile || dateValue || extraHeaderMeta);
  const searchDisabled = normalizedMarkdown === null;

  const query = mobileOpen ? draft : searchQuery;
  const updateQuery = mobileOpen ? setDraft : setSearchQuery;
  const contents = (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto lg:gap-4 lg:overflow-visible">
      <form
        className="rounded-xl border border-border bg-surface/60 p-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!mobileOpen) return;
          setSearchQuery(draft);
          closeMobile();
          requestAnimationFrame(() => {
            articleRef.current?.scrollIntoView({ block: 'start' });
            articleRef.current?.focus({ preventScroll: true });
          });
        }}
      >
        <label
          htmlFor={searchInputId}
          className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
        >
          {searchLabel}
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id={searchInputId}
            type="text"
            disabled={searchDisabled}
            value={query}
            onChange={(e) => updateQuery(e.target.value)}
            placeholder="Mot-clé, issue, modèle..."
            className="min-h-10 w-full rounded-lg border border-border bg-bg py-2 pl-8 pr-10 text-base lg:pr-7 lg:min-h-0 lg:text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action/60 disabled:cursor-not-allowed disabled:opacity-55"
          />
          {query && (
            <button
              type="button"
              onClick={() => updateQuery('')}
              className="absolute right-0 top-0 grid size-10 place-items-center lg:right-2 lg:top-2 lg:size-4 text-ink-muted hover:text-ink"
              aria-label="Effacer la recherche"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {mobileOpen ? (
          <button type="submit" disabled={searchDisabled}
            className="mt-2 min-h-10 w-full rounded-lg bg-action text-sm font-medium text-action-ink">
            {draft.trim() ? 'Rechercher' : resetSearchLabel}
          </button>
        ) : searchResults && (
          <p role="status" className="mt-2 text-[13px] tabular-nums text-ink-secondary">
            {searchResults.count} bloc{searchResults.count > 1 ? 's' : ''} trouvé
            {searchResults.count > 1 ? 's' : ''} pour « {searchResults.query} »
          </p>
        )}
      </form>

      <div className="flex min-h-36 flex-col lg:min-h-0 rounded-xl border border-border bg-surface/60 p-3.5">
        <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
          <ListTree className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          Sommaire ({toc.length})
        </div>
        {loading ? (
          <p className="text-xs text-ink-muted">Chargement du sommaire…</p>
        ) : toc.length === 0 ? (
          <p className="text-xs text-ink-muted">Aucune section détectée.</p>
        ) : (
          <nav
            ref={tocNavRef}
            aria-label={tocAriaLabel}
            className="space-y-0.5 overflow-y-auto overscroll-contain pr-1 lg:max-h-[max(8rem,calc(100dvh-var(--takt-header-h)-13rem))]"
          >
            {toc.map((item) => {
              const isActive = searchResults === null && effectiveActiveHeadingId === item.id;
              return (
                <a
                  key={item.id}
                  ref={(el) => {
                    if (el) tocLinkRefs.current.set(item.id, el);
                    else tocLinkRefs.current.delete(item.id);
                  }}
                  href={anchorHref(item.id)}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={(e) => handleTocClick(e, item.id)}
                  className={`block min-h-10 border-l-2 py-2.5 lg:min-h-0 lg:py-1.5 pr-2 text-sm leading-snug transition ${
                    item.level === 2 ? 'pl-2.5' : 'pl-4 text-[13px]'
                  } ${
                    isActive
                      ? 'rounded-r-md border-action bg-action-surface/70 font-medium text-action-text-strong'
                      : item.level === 2
                        ? 'rounded-r-md border-transparent font-medium text-ink-secondary hover:bg-surface-active hover:text-ink'
                        : 'rounded-r-md border-transparent text-ink-muted hover:bg-surface-active hover:text-ink'
                  }`}
                >
                  {item.text}
                </a>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );

  return (
    <div
      role="region"
      id={panelId}
      aria-labelledby={labelledById}
      className="grid grid-cols-1 gap-6 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:grid-cols-[224px_minmax(0,1fr)] lg:items-start lg:pb-0 2xl:grid-cols-[240px_minmax(0,1fr)]"
    >
      {mobileOpen ? (
        <MobileContents onClose={closeMobile}>{contents}</MobileContents>
      ) : (
        <aside className="hidden min-w-0 lg:sticky lg:top-[calc(var(--takt-header-h)+12px)] lg:block">
          {contents}
        </aside>
      )}
      <div className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 flex gap-2 text-sm font-medium text-ink lg:hidden">
        <button type="button" aria-haspopup="dialog" aria-expanded={mobileOpen}
          className="min-h-11 rounded-xl border border-border-strong bg-surface px-4 shadow-lg"
          onClick={() => {
            setDraft(searchQuery);
            setMobileOpen(true);
          }}>
          Sommaire
        </button>
        <button type="button"
          className="min-h-11 rounded-xl border border-border-strong bg-surface px-4 shadow-lg"
          onClick={() => {
            clickLockRef.current = null;
            const hash = withAnchor(window.location.hash, '');
            window.history.replaceState(window.history.state, '', hash || window.location.pathname + window.location.search);
            document.querySelector('[data-reader-target]')?.removeAttribute('data-reader-target');
            window.scrollTo({ top: 0 });
          }}>
          ↑ Haut
        </button>
      </div>

      {/* Right Main Column: Markdown + Margin Notes + Full-Width Tables & Charts */}
      <article ref={articleRef} tabIndex={-1} className="min-w-0 scroll-mt-[calc(var(--takt-header-h)+1rem)] [overflow-wrap:anywhere] rounded-xl border border-border bg-surface/60 p-4 sm:p-6 xl:px-7 xl:py-7">
        {hasHeader && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3 text-[13px] text-ink-muted">
            {sourceFile && (
              <span className="min-w-0 break-words">
                Source archivée : <code className="font-mono text-ink">{sourceFile}</code>
              </span>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {extraHeaderMeta}
              {dateValue && (
                <span className="tabular-nums">
                  {dateLabel} : <strong className="text-ink">{dateValue}</strong>
                </span>
              )}
            </div>
          </div>
        )}

        {loading ? (
          <p role="status" className="flex items-center gap-2 py-10 text-sm text-ink-muted">
            <span
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-border-strong border-t-ink"
              aria-hidden="true"
            />
            Chargement du dossier…
          </p>
        ) : error ? (
          <div
            role="alert"
            className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-4 text-sm text-danger-text"
          >
            <p className="font-semibold">Impossible de charger ce dossier.</p>
            <p className="mt-1 text-[13px]">{error}</p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-danger/45 bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition hover:border-danger"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                Réessayer
              </button>
            )}
          </div>
        ) : normalizedMarkdown !== null ? (
          searchResults ? (
            searchResults.count > 0 ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-active px-3.5 py-2 text-sm text-ink">
                  <span>
                    Affichage filtré : <strong>{searchResults.count}</strong> bloc(s) contenant «{' '}
                    {searchResults.query} »
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-10 rounded border border-action/45 lg:min-h-0 bg-action-surface px-2.5 py-0.5 text-[13px] font-medium text-action-text-strong transition hover:border-action hover:bg-action hover:text-action-ink"
                  >
                    {resetSearchLabel}
                  </button>
                </div>
                <MarkdownView
                  markdown={searchResults.filteredMarkdown}
                  editorialSources="excerpt"
                  onSourceJump={handleJumpToSourceFromSearch}
                />
              </div>
            ) : (
              <div className="rounded-lg bg-bg p-8 text-center text-base text-ink-muted">
                Aucun passage ne correspond à « {searchResults.query} » dans {emptySearchSubject}.
              </div>
            )
          ) : (
            <MarkdownView markdown={normalizedMarkdown} editorialSources="full" />
          )
        ) : null}
      </article>
    </div>
  );
}
