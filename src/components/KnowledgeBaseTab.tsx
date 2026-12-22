import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import {
  AlertOctagon,
  BookMarked,
  CalendarClock,
  FileText,
  Filter,
  Image as ImageIcon,
  Layers,
  ListTree,
  Search,
  Table2,
  X,
} from 'lucide-react';
import {
  LOADED_REPORTS,
  REPORTS_GENERATED_AT,
  extractTocHeadings,
  searchReportBlocks,
} from '../data/reportsLoader';
import { ORCHESTRATORS, governanceData } from '../data/ssot';
import type { HarnessId, Severity } from '../types/schema';
import { HARNESS_STYLES, SEVERITY_LABELS, SEVERITY_STYLES } from './harnessStyles';
import { IssueRefLinks } from './IssueRefLinks';
import { MarkdownView } from './MarkdownView';

type KnowledgeSubView = 'matrices' | 'reports';
type MatrixTab = 'orchestrators' | 'pitfalls';

const SUB_VIEWS: readonly KnowledgeSubView[] = ['matrices', 'reports'];
const REPORT_IDS: readonly string[] = LOADED_REPORTS.map((r) => r.id);
const MATRIX_TABS: readonly MatrixTab[] = ['orchestrators', 'pitfalls'];

/**
 * Motif ARIA « onglets » : flèches gauche/droite (avec bouclage), Début et Fin déplacent la
 * sélection ET le focus ; seul l'onglet actif est dans l'ordre de tabulation (tabindex itinérant).
 */
function tabKeyDown<T extends string>(
  event: KeyboardEvent<HTMLElement>,
  ids: readonly T[],
  current: T,
  select: (id: T) => void,
  domId: (id: T) => string,
) {
  const index = ids.indexOf(current);
  let nextIndex: number;
  switch (event.key) {
    case 'ArrowRight':
      nextIndex = (index + 1) % ids.length;
      break;
    case 'ArrowLeft':
      nextIndex = (index - 1 + ids.length) % ids.length;
      break;
    case 'Home':
      nextIndex = 0;
      break;
    case 'End':
      nextIndex = ids.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  const next = ids[nextIndex];
  if (next === undefined) return;
  select(next);
  document.getElementById(domId(next))?.focus();
}

/** Étiquette du support `.worktreeinclude` d'un orchestrateur (valeurs : `literal-only`, `script-required`). */
export function worktreeIncludeLabel(wt: {
  worktreeInclude: 'literal-only' | 'script-required';
  setupFile: { path: string } | null;
}): string {
  if (wt.worktreeInclude === 'literal-only') return '.worktreeinclude (chemins littéraux)';
  return wt.setupFile?.path ?? 'script requis';
}

export function KnowledgeBaseTab() {
  const uid = useId();
  const subTabId = (id: KnowledgeSubView) => `${uid}-sub-${id}`;
  const subPanelId = (id: KnowledgeSubView) => `${uid}-subpanel-${id}`;
  const matrixTabId = (id: MatrixTab) => `${uid}-matrix-${id}`;
  const matrixPanelId = (id: MatrixTab) => `${uid}-matrixpanel-${id}`;
  const reportTabId = (id: string) => `${uid}-report-${id}`;
  const reportPanelId = `${uid}-reportpanel`;
  const reportSearchId = `${uid}-report-search`;
  const [subView, setSubView] = useState<KnowledgeSubView>('matrices');
  const [matrixTab, setMatrixTab] = useState<MatrixTab>('orchestrators');

  // Orchestrator filters
  const [orchSearch, setOrchSearch] = useState('');
  const [orchInlineOnly, setOrchInlineOnly] = useState(false);

  // Pitfalls filters
  const [pitfallSearch, setPitfallSearch] = useState('');
  const [pitfallSeverity, setPitfallSeverity] = useState<Severity | 'all'>('all');
  const [pitfallHarness, setPitfallHarness] = useState<HarnessId | 'all' | 'transverse'>('all');

  // Report reader state
  const [selectedReportId, setSelectedReportId] = useState<string>(
    LOADED_REPORTS[0]?.id ?? '01-orchestrateurs-a2a',
  );
  const [reportSearch, setReportSearch] = useState('');
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);

  const tocNavRef = useRef<HTMLElement | null>(null);
  const tocLinkRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const clickLockRef = useRef<{ id: string; until: number } | null>(null);
  const pendingJumpRef = useRef<{ id: string; focus: boolean } | null>(null);

  const filteredOrchestrators = useMemo(() => {
    const q = orchSearch.trim().toLowerCase();
    return ORCHESTRATORS.filter((o) => {
      if (orchInlineOnly && !o.nativeReview.inlineDiffComments) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.type.toLowerCase().includes(q) ||
        o.webLoginHarnessesSummary.toLowerCase().includes(q) ||
        o.targetFile.fileName.toLowerCase().includes(q) ||
        o.nativeReview.command.toLowerCase().includes(q)
      );
    });
  }, [orchSearch, orchInlineOnly]);

  const filteredPitfalls = useMemo(() => {
    const q = pitfallSearch.trim().toLowerCase();
    return governanceData.pitfallsRegistry.filter((p) => {
      if (pitfallSeverity !== 'all' && p.severity !== pitfallSeverity) return false;
      if (pitfallHarness === 'transverse' && p.harness !== null) return false;
      if (pitfallHarness !== 'all' && pitfallHarness !== 'transverse' && p.harness !== pitfallHarness) {
        return false;
      }
      if (!q) return true;
      return (
        p.target.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.trigger.toLowerCase().includes(q) ||
        p.workaround.toLowerCase().includes(q) ||
        (p.issueRef?.toLowerCase().includes(q) ?? false) ||
        p.modelIds.some((id) => id.toLowerCase().includes(q))
      );
    });
  }, [pitfallSearch, pitfallSeverity, pitfallHarness]);

  const activeReport = useMemo(
    () => LOADED_REPORTS.find((r) => r.id === selectedReportId) ?? LOADED_REPORTS[0]!,
    [selectedReportId],
  );

  // Fins de ligne normalisées : sur une copie de travail Windows (autocrlf), les `.md` importés en
  // `?raw` contiennent des CRLF, et `extractTocHeadings` (regex ligne à ligne) ne trouverait aucun
  // titre -> sommaire vide. Le sommaire est donc recalculé ici sur le texte normalisé.
  const reportMarkdown = useMemo(() => activeReport.markdown.replace(/\r\n?/g, '\n'), [activeReport]);
  const reportToc = useMemo(() => extractTocHeadings(reportMarkdown), [reportMarkdown]);

  // Recherche sur le texte lu uniquement (ignore la syntaxe `(#source-N)`).
  const reportSearchResults = useMemo(
    () => searchReportBlocks(reportMarkdown, activeReport.title, reportSearch),
    [activeReport.title, reportMarkdown, reportSearch],
  );

  const effectiveActiveHeadingId = useMemo(() => {
    if (activeHeadingId && reportToc.some((h) => h.id === activeHeadingId)) {
      return activeHeadingId;
    }
    return reportToc[0]?.id ?? null;
  }, [activeHeadingId, reportToc]);

  const selectReport = useCallback((id: string) => {
    setSelectedReportId(id);
    setReportSearch('');
    setActiveHeadingId(null);
    clickLockRef.current = null;
    pendingJumpRef.current = null;
    if (tocNavRef.current) tocNavRef.current.scrollTop = 0;
  }, []);

  // Revenir au rapport complet sur `#source-N` depuis un appel de note dans les extraits de recherche.
  const handleJumpToSourceFromSearch = useCallback((sourceNum: number) => {
    pendingJumpRef.current = { id: `source-${sourceNum}`, focus: true };
    setReportSearch('');
  }, []);

  // Exécute un saut différé (ex. clic sur un appel de note ou un chapitre du sommaire pendant une recherche).
  useEffect(() => {
    if (subView !== 'reports' || reportSearchResults !== null) return;
    const pending = pendingJumpRef.current;
    if (!pending) return;
    pendingJumpRef.current = null;

    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(pending.id);
      if (!target) return;
      window.history.replaceState(window.history.state, '', `#${pending.id}`);
      target.scrollIntoView({ block: 'start' });
      if (pending.focus) {
        target.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [subView, selectedReportId, reportSearchResults]);

  // Suivi du chapitre actif au défilement (lecture seule dans rAF, sans re-rendre MarkdownView).
  useEffect(() => {
    if (subView !== 'reports' || reportSearchResults !== null || reportToc.length === 0) return;

    const getHeaderThreshold = () => {
      const header = document.querySelector('header');
      const headerHeight = header ? header.getBoundingClientRect().height : 65;
      return headerHeight + 36;
    };

    let rafId: number | null = null;
    const updateActiveHeading = () => {
      rafId = null;
      const lock = clickLockRef.current;
      if (lock && Date.now() < lock.until) {
        setActiveHeadingId((prev) => (prev === lock.id ? prev : lock.id));
        return;
      }
      clickLockRef.current = null;

      const threshold = getHeaderThreshold();
      let currentId = reportToc[0]!.id;
      for (const item of reportToc) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) {
          currentId = item.id;
        } else {
          break;
        }
      }
      setActiveHeadingId((prev) => (prev === currentId ? prev : currentId));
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
  }, [subView, reportSearchResults, reportToc]);

  // Garde le chapitre actif visible dans un sommaire long sans jamais faire défiler la page.
  useEffect(() => {
    if (subView !== 'reports' || !effectiveActiveHeadingId) return;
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
  }, [subView, effectiveActiveHeadingId]);

  const handleTocClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>, headingId: string) => {
      event.preventDefault();
      setActiveHeadingId(headingId);
      clickLockRef.current = { id: headingId, until: Date.now() + 1800 };

      if (reportSearch) {
        pendingJumpRef.current = { id: headingId, focus: false };
        setReportSearch('');
        return;
      }

      const target = document.getElementById(headingId);
      if (!target) return;
      window.history.replaceState(window.history.state, '', `#${headingId}`);
      target.scrollIntoView({ block: 'start' });
    },
    [reportSearch],
  );

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-6 sm:px-6">
      {/* Sub-view Bar + Freshness */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3">
        <div
          role="tablist"
          aria-label="Base de connaissances"
          className="flex flex-wrap items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            id={subTabId('matrices')}
            aria-selected={subView === 'matrices'}
            aria-controls={subPanelId('matrices')}
            tabIndex={subView === 'matrices' ? 0 : -1}
            onKeyDown={(e) =>
              tabKeyDown(e, SUB_VIEWS, subView, setSubView, subTabId)
            }
            onClick={() => setSubView('matrices')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              subView === 'matrices'
                ? 'bg-action-surface text-action-text-strong ring-1 ring-action/45'
                : 'text-ink-muted hover:bg-surface-active hover:text-ink'
            }`}
          >
            <Table2
              className={`h-4 w-4 ${subView === 'matrices' ? 'text-action-text' : 'text-ink-muted'}`}
              aria-hidden="true"
            />
            Matrices Interactives (SSOT JSON)
          </button>
          <button
            type="button"
            role="tab"
            id={subTabId('reports')}
            aria-selected={subView === 'reports'}
            aria-controls={subPanelId('reports')}
            tabIndex={subView === 'reports' ? 0 : -1}
            onKeyDown={(e) =>
              tabKeyDown(e, SUB_VIEWS, subView, setSubView, subTabId)
            }
            onClick={() => setSubView('reports')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              subView === 'reports'
                ? 'bg-action-surface text-action-text-strong ring-1 ring-action/45'
                : 'text-ink-muted hover:bg-surface-active hover:text-ink'
            }`}
          >
            <BookMarked
              className={`h-4 w-4 ${subView === 'reports' ? 'text-action-text' : 'text-ink-muted'}`}
              aria-hidden="true"
            />
            Rapports Sources Deep Research (01–04)
          </button>
        </div>

        <div className="flex items-center gap-3 text-sm text-ink-muted">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-active px-2.5 py-1 text-[13px] tabular-nums text-ink-secondary">
            <CalendarClock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            Fraîcheur SSOT : {governanceData.updatedAt}
          </span>
          <span className="hidden text-[13px] tabular-nums text-ink-muted sm:inline">
            Ingestion : {REPORTS_GENERATED_AT}
          </span>
        </div>
      </div>

      {/* SUB-VIEW 1: INTERACTIVE MATRICES */}
      {subView === 'matrices' && (
        <div
          role="tabpanel"
          id={subPanelId('matrices')}
          aria-labelledby={subTabId('matrices')}
          className="space-y-5"
        >
          {/* Matrix Selector Pills */}
          <div
            role="tablist"
            aria-label="Matrices interactives"
            className="flex flex-wrap items-center gap-2"
          >
            {[
              {
                id: 'orchestrators' as const,
                label: `Orchestrateurs A2A (${ORCHESTRATORS.length})`,
                icon: Layers,
              },
              {
                id: 'pitfalls' as const,
                label: `Pièges & Limites terrain (${governanceData.pitfallsRegistry.length})`,
                icon: AlertOctagon,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = matrixTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={matrixTabId(tab.id)}
                  aria-selected={active}
                  aria-controls={matrixPanelId(tab.id)}
                  tabIndex={active ? 0 : -1}
                  onKeyDown={(e) => tabKeyDown(e, MATRIX_TABS, matrixTab, setMatrixTab, matrixTabId)}
                  onClick={() => setMatrixTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition ${
                    active
                      ? 'border-action/45 bg-action-surface/75 text-ink'
                      : 'border-border bg-surface text-ink-muted hover:border-border-strong hover:text-ink'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${active ? 'text-action-text' : 'text-ink-muted'}`}
                    aria-hidden="true"
                  />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* MATRIX 1: ORCHESTRATORS */}
          {matrixTab === 'orchestrators' && (
            <div
              role="tabpanel"
              id={matrixPanelId('orchestrators')}
              aria-labelledby={matrixTabId('orchestrators')}
              className="overflow-hidden rounded-xl border border-border bg-surface"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface-active p-4">
                <div className="relative min-w-[240px] max-w-md flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Filtrer les orchestrateurs"
                    value={orchSearch}
                    onChange={(e) => setOrchSearch(e.target.value)}
                    placeholder="Filtrer par outil, harnais, fichier, commande..."
                    className="w-full rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action/60"
                  />
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink-secondary">
                  <input
                    type="checkbox"
                    checked={orchInlineOnly}
                    onChange={(e) => setOrchInlineOnly(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-action"
                  />
                  Commentaires diff inline uniquement
                </label>
              </div>

              <div className="overflow-x-auto">
                <table
                  aria-label="Orchestrateurs A2A : harnais, worktrees, fichier attendu, revue native"
                  className="w-full border-collapse text-left text-sm"
                >
                  <thead className="bg-bg text-[13px] uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th scope="col" className="border-b border-border px-4 py-3">Orchestrateur</th>
                      <th scope="col" className="border-b border-border px-4 py-3">Harnais Login Web</th>
                      <th scope="col" className="border-b border-border px-4 py-3">Worktrees</th>
                      <th scope="col" className="border-b border-border px-4 py-3">Fichier attendu</th>
                      <th scope="col" className="border-b border-border px-4 py-3">Revue native</th>
                      <th scope="col" className="border-b border-border px-4 py-3">Maturité &amp; Licence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredOrchestrators.map((orch) => (
                      <tr key={orch.id} className="hover:bg-white/[0.025]">
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-ink">{orch.name}</div>
                          <div className="mt-0.5 text-[13px] text-ink-muted">{orch.type}</div>
                          {orch.forbiddenLeadHarnesses.length > 0 && (
                            <div className="mt-1.5 inline-flex items-center gap-1 rounded border border-danger/35 bg-danger/12 px-1.5 py-0.5 text-xs text-danger-text">
                              Lead ≠ <span className="font-mono">{orch.forbiddenLeadHarnesses.map((f) => f.harness).join(', ')}</span>
                            </div>
                          )}
                        </td>
                        <td className="max-w-[260px] px-4 py-3.5 align-top text-[13px] leading-relaxed text-ink-secondary">
                          {orch.webLoginHarnessesSummary}
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top text-[13px] leading-relaxed text-ink-secondary">
                          <span className="inline-block rounded border border-border bg-surface-active px-1.5 py-0.5 text-xs font-medium text-ink-strong">
                            {worktreeIncludeLabel(orch.worktreeSupport)}
                          </span>
                          <p className="mt-1 text-ink-muted">{orch.worktreeSupport.summary}</p>
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top">
                          <code className="rounded bg-surface-active px-1.5 py-0.5 font-mono text-[13px] text-ink-strong">
                            {orch.targetFile.fileName}
                          </code>
                          <p className="mt-1 text-[13px] text-ink-muted">
                            {orch.targetFile.pathHint}
                          </p>
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top text-[13px] text-ink-secondary">
                          <code className="font-mono text-ink-strong">{orch.nativeReview.command}</code>
                          <p className="mt-1 text-ink-muted">{orch.nativeReview.summary}</p>
                        </td>
                        <td className="max-w-[210px] px-4 py-3.5 align-top text-[13px] text-ink-secondary">
                          <div>{orch.maturity}</div>
                          <div className="mt-1 text-ink-muted">{orch.license}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MATRIX 2: PITFALLS REGISTRY */}
          {matrixTab === 'pitfalls' && (
            <div
              role="tabpanel"
              id={matrixPanelId('pitfalls')}
              aria-labelledby={matrixTabId('pitfalls')}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-surface-active p-4">
                <div className="relative min-w-[220px] max-w-md flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Rechercher dans les pièges"
                    value={pitfallSearch}
                    onChange={(e) => setPitfallSearch(e.target.value)}
                    placeholder="Rechercher modèle, issue (#5466), CVE, symptôme..."
                    className="w-full rounded-lg border border-border bg-bg py-2 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action/60"
                  />
                </div>

                <div className="flex max-w-full flex-wrap items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                  <select
                    aria-label="Filtrer par criticité"
                    value={pitfallSeverity}
                    onChange={(e) => setPitfallSeverity(e.target.value as Severity | 'all')}
                    className="rounded-lg border border-border bg-bg px-2.5 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
                  >
                    <option value="all">Toute criticité</option>
                    <option value="critical">Critique</option>
                    <option value="high">Élevé</option>
                    <option value="medium">Modéré</option>
                  </select>

                  <select
                    aria-label="Filtrer par harnais"
                    value={pitfallHarness}
                    onChange={(e) =>
                      setPitfallHarness(e.target.value as HarnessId | 'all' | 'transverse')
                    }
                    className="rounded-lg border border-border bg-bg px-2.5 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
                  >
                    <option value="all">Tous harnais &amp; transverse</option>
                    <option value="transverse">Transverse (tous modèles)</option>
                    {governanceData.harnesses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>

                <span role="status" className="ml-auto text-[13px] tabular-nums text-ink-muted">
                  {filteredPitfalls.length}/{governanceData.pitfallsRegistry.length} entrées
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {filteredPitfalls.map((entry) => {
                  const hStyle = entry.harness ? HARNESS_STYLES[entry.harness] : null;
                  return (
                    <article
                      key={entry.id}
                      className="rounded-xl border border-border bg-surface p-4 transition hover:border-border-strong"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-semibold uppercase ${SEVERITY_STYLES[entry.severity]}`}
                          >
                            {SEVERITY_LABELS[entry.severity]}
                          </span>
                          <span className="rounded bg-surface-active px-2 py-0.5 text-xs font-medium text-ink-secondary">
                            {entry.target}
                          </span>
                          {entry.harness && hStyle && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs ${hStyle.pill}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${hStyle.dot}`} aria-hidden="true" />
                              {entry.harness}
                            </span>
                          )}
                        </div>
                        {entry.issueRef && (
                          <span className="rounded bg-bg px-2 py-0.5 font-mono text-xs text-danger-text">
                            <IssueRefLinks issueRef={entry.issueRef} />
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2.5 text-base font-semibold text-ink">{entry.title}</h3>
                      <dl className="mt-2.5 space-y-1.5 text-sm">
                        <div>
                          <dt className="inline font-semibold text-ink-muted">Déclencheur : </dt>
                          <dd className="inline text-ink-secondary">{entry.trigger}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-ink-muted">Impact : </dt>
                          <dd className="inline text-ink-secondary">{entry.impact}</dd>
                        </div>
                        <div className="border-l-2 border-border-strong bg-bg px-3 py-1.5">
                          <dt className="inline font-semibold text-ink">Contournement : </dt>
                          <dd className="inline text-ink-strong">{entry.workaround}</dd>
                        </div>
                      </dl>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-VIEW 2: DEEP RESEARCH SOURCE REPORTS */}
      {subView === 'reports' && (
        <div
          className="space-y-5"
          role="tabpanel"
          id={subPanelId('reports')}
          aria-labelledby={subTabId('reports')}
        >
          {/* 4 Report Selector Cards */}
          <div
            role="tablist"
            aria-label="Rapports sources"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            {LOADED_REPORTS.map((report) => {
              const selected = report.id === activeReport.id;
              const chartCount = report.images.filter((img) => img.bytes >= 5000).length;
              return (
                <button
                  key={report.id}
                  type="button"
                  role="tab"
                  id={reportTabId(report.id)}
                  aria-selected={selected}
                  aria-controls={reportPanelId}
                  tabIndex={selected ? 0 : -1}
                  onKeyDown={(e) =>
                    tabKeyDown(e, REPORT_IDS, activeReport.id, selectReport, reportTabId)
                  }
                  onClick={() => selectReport(report.id)}
                  className={`rounded-xl border p-4 text-left transition ${
                    selected
                      ? 'border-action/55 bg-action-surface/75 shadow-md'
                      : 'border-border bg-surface hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold uppercase tracking-widest ${
                        selected ? 'text-action-text' : 'text-ink-muted'
                      }`}
                    >
                      {report.code}
                    </span>
                    <span className="text-xs tabular-nums text-ink-muted">{report.updatedAt}</span>
                  </div>
                  <div className="mt-1 text-base font-semibold text-ink">{report.shortTitle}</div>
                  <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-muted">
                    {report.summary}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs tabular-nums text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                      {report.wordCount.toLocaleString('fr-FR')} mots
                    </span>
                    <span>·</span>
                    <span>{report.tableCount} tableaux</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-ink-secondary">
                      <ImageIcon className="h-3 w-3 text-ink-muted" aria-hidden="true" />
                      {chartCount} graph.
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Report Reader Layout: Sticky TOC Left + Editorial Column Right */}
          <div
            role="tabpanel"
            id={reportPanelId}
            aria-labelledby={reportTabId(activeReport.id)}
            className="grid grid-cols-1 gap-6 lg:grid-cols-[224px_minmax(0,1fr)] lg:items-start 2xl:grid-cols-[240px_minmax(0,1fr)]"
          >
            {/* Left Sidebar: Quick Search + TOC */}
            <aside className="min-w-0 space-y-4 lg:sticky lg:top-[calc(var(--takt-header-h)+12px)]">
              {/* Quick In-Report Search */}
              <div className="rounded-xl border border-border bg-surface/60 p-3.5">
                <label
                  htmlFor={reportSearchId}
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-muted"
                >
                  Recherche dans {activeReport.code}
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  <input
                    id={reportSearchId}
                    type="text"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Mot-clé, issue, modèle..."
                    className="w-full rounded-lg border border-border bg-bg py-2 pl-8 pr-7 text-sm text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus focus:border-action/60"
                  />
                  {reportSearch && (
                    <button
                      type="button"
                      onClick={() => setReportSearch('')}
                      className="absolute right-2 top-2 text-ink-muted hover:text-ink"
                      aria-label="Effacer la recherche"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {reportSearchResults && (
                  <p role="status" className="mt-2 text-[13px] tabular-nums text-ink-secondary">
                    {reportSearchResults.count} bloc{reportSearchResults.count > 1 ? 's' : ''} trouvé
                    {reportSearchResults.count > 1 ? 's' : ''} pour « {reportSearchResults.query} »
                  </p>
                )}
              </div>

              {/* Auto-generated TOC (H2/H3) */}
              <div className="rounded-xl border border-border bg-surface/60 p-3.5">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <ListTree className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  Sommaire ({reportToc.length})
                </div>
                <nav
                  ref={tocNavRef}
                  aria-label="Sommaire du rapport"
                  className="max-h-[calc(100vh-300px)] space-y-0.5 overflow-y-auto pr-1"
                >
                  {reportToc.map((item) => {
                    const isActive =
                      reportSearchResults === null && effectiveActiveHeadingId === item.id;
                    return (
                      <a
                        key={item.id}
                        ref={(el) => {
                          if (el) tocLinkRefs.current.set(item.id, el);
                          else tocLinkRefs.current.delete(item.id);
                        }}
                        href={`#${item.id}`}
                        aria-current={isActive ? 'location' : undefined}
                        onClick={(e) => handleTocClick(e, item.id)}
                        className={`block border-l-2 py-1.5 pr-2 text-sm leading-snug transition ${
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
              </div>
            </aside>

            {/* Right Main Column: Report Markdown + Margin Notes + Full-Width Tables & Charts */}
            <article className="min-w-0 rounded-xl border border-border bg-surface/60 p-4 sm:p-6 xl:px-7 xl:py-7">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3 text-[13px] text-ink-muted">
                <span className="min-w-0 break-words">
                  Source archivée : <code className="font-mono text-ink">{activeReport.sourceFile}</code>
                </span>
                <span className="tabular-nums">
                  Mis à jour : <strong className="text-ink">{activeReport.updatedAt}</strong>
                </span>
              </div>

              {reportSearchResults ? (
                reportSearchResults.count > 0 ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-active px-3.5 py-2 text-sm text-ink">
                      <span>
                        Affichage filtré : <strong>{reportSearchResults.count}</strong> bloc(s) contenant «{' '}
                        {reportSearchResults.query} »
                      </span>
                      <button
                        type="button"
                        onClick={() => setReportSearch('')}
                        className="rounded border border-action/45 bg-action-surface px-2.5 py-0.5 text-[13px] font-medium text-action-text-strong transition hover:border-action hover:bg-action hover:text-action-ink"
                      >
                        Voir tout le rapport
                      </button>
                    </div>
                    <MarkdownView
                      markdown={reportSearchResults.filteredMarkdown}
                      editorialSources="excerpt"
                      onSourceJump={handleJumpToSourceFromSearch}
                    />
                  </div>
                ) : (
                  <div className="rounded-lg bg-bg p-8 text-center text-base text-ink-muted">
                    Aucun passage ne correspond à « {reportSearchResults.query} » dans ce rapport.
                  </div>
                )
              ) : (
                <MarkdownView markdown={reportMarkdown} editorialSources="full" />
              )}
            </article>
          </div>
        </div>
      )}
    </div>
  );
}
