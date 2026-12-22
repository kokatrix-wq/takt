import { useId, useMemo, useState, type KeyboardEvent } from 'react';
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
import { LOADED_REPORTS, REPORTS_GENERATED_AT, extractTocHeadings } from '../data/reportsLoader';
import { ORCHESTRATORS, governanceData } from '../data/ssot';
import type { HarnessId, Severity } from '../types/schema';
import { HARNESS_STYLES, SEVERITY_LABELS, SEVERITY_STYLES } from './harnessStyles';
import { IssueRefLinks } from './ModelsCatalogTab';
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

  // Quick search matches inside the active report
  const reportSearchResults = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    if (!q || q.length < 2) return null;
    const blocks = reportMarkdown.split(/\n\n+/);
    const matchingBlocks: { index: number; preview: string; heading: string }[] = [];
    let currentHeading = activeReport.title;

    blocks.forEach((block, idx) => {
      const headingMatch = block.match(/^#{1,3}\s+(.+)$/m);
      if (headingMatch?.[1]) {
        currentHeading = headingMatch[1].replace(/\*\*/g, '').trim();
      }
      if (block.toLowerCase().includes(q)) {
        const clean = block.replace(/\s+/g, ' ').trim();
        matchingBlocks.push({
          index: idx,
          heading: currentHeading,
          preview: clean.length > 260 ? `${clean.slice(0, 260)}…` : clean,
        });
      }
    });

    return {
      query: reportSearch.trim(),
      count: matchingBlocks.length,
      matches: matchingBlocks,
      filteredMarkdown:
        matchingBlocks.length > 0
          ? matchingBlocks
              .map((m) => `> **Extrait — ${m.heading}**\n\n${blocks[m.index]}`)
              .join('\n\n---\n\n')
          : '',
    };
  }, [activeReport, reportMarkdown, reportSearch]);

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-6 sm:px-6">
      {/* Sub-view Bar + Freshness */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.1] bg-[#121513] px-4 py-3">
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
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subView === 'matrices'
                ? 'bg-[#0f301f] text-[#a4f4cf] ring-1 ring-[#00c37b]/45'
                : 'text-[#a0a7a2] hover:bg-[#1d201e] hover:text-[#f5f5f5]'
            }`}
          >
            <Table2 className="h-4 w-4 text-[#00c37b]" />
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
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subView === 'reports'
                ? 'bg-[#0f301f] text-[#a4f4cf] ring-1 ring-[#00c37b]/45'
                : 'text-[#a0a7a2] hover:bg-[#1d201e] hover:text-[#f5f5f5]'
            }`}
          >
            <BookMarked className="h-4 w-4 text-[#5ee9b5]" />
            Rapports Sources Deep Research (01–04)
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#a0a7a2]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00c37b]/30 bg-[#0f301f]/75 px-2.5 py-1 font-mono text-[11px] text-[#5ee9b5]">
            <CalendarClock className="h-3.5 w-3.5" />
            Fraîcheur SSOT : {governanceData.updatedAt}
          </span>
          <span className="hidden font-mono text-[11px] text-[#8d948f] sm:inline">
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
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? 'border-[#00c37b]/45 bg-[#0f301f]/70 text-[#f5f5f5]'
                      : 'border-white/[0.1] bg-[#121513] text-[#a0a7a2] hover:border-white/20 hover:text-[#f5f5f5]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-[#00c37b]" />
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
              className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#121513]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#1d201e] p-4">
                <div className="relative min-w-[240px] max-w-md flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8d948f]" />
                  <input
                    type="text"
                    aria-label="Filtrer les orchestrateurs"
                    value={orchSearch}
                    onChange={(e) => setOrchSearch(e.target.value)}
                    placeholder="Filtrer par outil, harnais, fichier, commande..."
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0b0e0c] py-2 pl-9 pr-3 text-xs text-[#f5f5f5] placeholder:text-[#8d948f] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5] focus:border-[#00c37b]/60"
                  />
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#d6dbd7]">
                  <input
                    type="checkbox"
                    checked={orchInlineOnly}
                    onChange={(e) => setOrchInlineOnly(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#00c37b]"
                  />
                  Commentaires diff inline uniquement
                </label>
              </div>

              <div className="overflow-x-auto">
                <table
                  aria-label="Orchestrateurs A2A : harnais, worktrees, fichier attendu, revue native"
                  className="w-full border-collapse text-left text-xs"
                >
                  <thead className="bg-[#0b0e0c] text-[11px] uppercase tracking-wider text-[#a0a7a2]">
                    <tr>
                      <th scope="col" className="border-b border-white/[0.1] px-4 py-3">Orchestrateur</th>
                      <th scope="col" className="border-b border-white/[0.1] px-4 py-3">Harnais Login Web</th>
                      <th scope="col" className="border-b border-white/[0.1] px-4 py-3">Worktrees</th>
                      <th scope="col" className="border-b border-white/[0.1] px-4 py-3">Fichier attendu</th>
                      <th scope="col" className="border-b border-white/[0.1] px-4 py-3">Revue native</th>
                      <th scope="col" className="border-b border-white/[0.1] px-4 py-3">Maturité &amp; Licence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredOrchestrators.map((orch) => (
                      <tr key={orch.id} className="hover:bg-white/[0.025]">
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-[#f5f5f5]">{orch.name}</div>
                          <div className="mt-0.5 text-[11px] text-[#a0a7a2]">{orch.type}</div>
                          {orch.forbiddenLeadHarnesses.length > 0 && (
                            <div className="mt-1.5 inline-flex items-center gap-1 rounded border border-[#ff6568]/35 bg-[#ff6568]/12 px-1.5 py-0.5 font-mono text-[10px] text-[#ff8f91]">
                              Lead ≠ {orch.forbiddenLeadHarnesses.map((f) => f.harness).join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="max-w-[260px] px-4 py-3.5 align-top text-[11px] leading-relaxed text-[#d6dbd7]">
                          {orch.webLoginHarnessesSummary}
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top text-[11px] leading-relaxed text-[#d6dbd7]">
                          <span className="inline-block rounded bg-[#00c37b]/15 px-1.5 py-0.5 font-mono text-[10px] text-[#5ee9b5]">
                            {worktreeIncludeLabel(orch.worktreeSupport)}
                          </span>
                          <p className="mt-1 text-[#a0a7a2]">{orch.worktreeSupport.summary}</p>
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top">
                          <code className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[11px] text-[#ffd236]">
                            {orch.targetFile.fileName}
                          </code>
                          <p className="mt-1 text-[11px] text-[#a0a7a2]">
                            {orch.targetFile.pathHint}
                          </p>
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top text-[11px] text-[#d6dbd7]">
                          <code className="font-mono text-[#5ee9b5]">{orch.nativeReview.command}</code>
                          <p className="mt-1 text-[#a0a7a2]">{orch.nativeReview.summary}</p>
                        </td>
                        <td className="max-w-[210px] px-4 py-3.5 align-top text-[11px] text-[#d6dbd7]">
                          <div>{orch.maturity}</div>
                          <div className="mt-1 text-[#8d948f]">{orch.license}</div>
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
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/[0.1] bg-[#1d201e] p-4">
                <div className="relative min-w-[220px] max-w-md flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8d948f]" />
                  <input
                    type="text"
                    aria-label="Rechercher dans les pièges"
                    value={pitfallSearch}
                    onChange={(e) => setPitfallSearch(e.target.value)}
                    placeholder="Rechercher modèle, issue (#5466), CVE, symptôme..."
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0b0e0c] py-2 pl-9 pr-3 text-xs text-[#f5f5f5] placeholder:text-[#8d948f] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5] focus:border-[#ff6568]/60"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-[#a0a7a2]" />
                  <select
                    aria-label="Filtrer par criticité"
                    value={pitfallSeverity}
                    onChange={(e) => setPitfallSeverity(e.target.value as Severity | 'all')}
                    className="rounded-lg border border-white/[0.12] bg-[#0b0e0c] px-2.5 py-2 text-xs text-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5]"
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
                    className="rounded-lg border border-white/[0.12] bg-[#0b0e0c] px-2.5 py-2 text-xs text-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5]"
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

                <span role="status" className="ml-auto font-mono text-[11px] text-[#a0a7a2]">
                  {filteredPitfalls.length}/{governanceData.pitfallsRegistry.length} entrées
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {filteredPitfalls.map((entry) => {
                  const hStyle = entry.harness ? HARNESS_STYLES[entry.harness] : null;
                  return (
                    <article
                      key={entry.id}
                      className="rounded-xl border border-white/[0.1] bg-[#121513] p-4 transition hover:border-white/[0.18]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_STYLES[entry.severity]}`}
                          >
                            {SEVERITY_LABELS[entry.severity]}
                          </span>
                          <span className="rounded bg-white/[0.07] px-2 py-0.5 text-[10px] font-medium text-[#d6dbd7]">
                            {entry.target}
                          </span>
                          {entry.harness && hStyle && (
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${hStyle.pill}`}
                            >
                              {entry.harness}
                            </span>
                          )}
                        </div>
                        {entry.issueRef && (
                          <span className="rounded bg-black/45 px-2 py-0.5 font-mono text-[10px] text-[#ff8f91]">
                            <IssueRefLinks issueRef={entry.issueRef} />
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2.5 text-sm font-semibold text-[#f5f5f5]">{entry.title}</h3>
                      <dl className="mt-2.5 space-y-1.5 text-xs">
                        <div>
                          <dt className="inline font-semibold text-[#a0a7a2]">Déclencheur : </dt>
                          <dd className="inline text-[#d6dbd7]">{entry.trigger}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-[#a0a7a2]">Impact : </dt>
                          <dd className="inline text-[#d6dbd7]">{entry.impact}</dd>
                        </div>
                        <div className="rounded-lg border border-[#00c37b]/25 bg-[#0f301f]/55 px-2.5 py-1.5">
                          <dt className="inline font-semibold text-[#5ee9b5]">Contournement : </dt>
                          <dd className="inline text-[#e8ece9]">{entry.workaround}</dd>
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
                    tabKeyDown(
                      e,
                      REPORT_IDS,
                      activeReport.id,
                      (id) => {
                        setSelectedReportId(id);
                        setReportSearch('');
                      },
                      reportTabId,
                    )
                  }
                  onClick={() => {
                    setSelectedReportId(report.id);
                    setReportSearch('');
                  }}
                  className={`rounded-xl border p-4 text-left transition ${
                    selected
                      ? 'border-[#00c37b]/55 bg-[#0f301f]/65 shadow-md'
                      : 'border-white/[0.1] bg-[#121513] hover:border-white/[0.2]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#00c37b]">
                      {report.code}
                    </span>
                    <span className="font-mono text-[10px] text-[#a0a7a2]">{report.updatedAt}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[#f5f5f5]">{report.shortTitle}</div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#a0a7a2]">
                    {report.summary}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#a0a7a2]">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3 w-3 text-[#8d948f]" />
                      {report.wordCount.toLocaleString('fr-FR')} mots
                    </span>
                    <span>·</span>
                    <span>{report.tableCount} tableaux</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-[#5ee9b5]">
                      <ImageIcon className="h-3 w-3" />
                      {chartCount} graph.
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Report Reader Layout: Sticky TOC Left + Markdown Body Right */}
          <div
            role="tabpanel"
            id={reportPanelId}
            aria-labelledby={reportTabId(activeReport.id)}
            className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
          >
            {/* Left Sidebar: Quick Search + TOC */}
            <aside className="space-y-4 lg:sticky lg:top-[76px] lg:col-span-3">
              {/* Quick In-Report Search */}
              <div className="rounded-xl border border-white/[0.1] bg-[#121513] p-3.5">
                <label
                  htmlFor={reportSearchId}
                  className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#a0a7a2]"
                >
                  Recherche dans {activeReport.code}
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#8d948f]" />
                  <input
                    id={reportSearchId}
                    type="text"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Mot-clé, issue, modèle..."
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0b0e0c] py-2 pl-8 pr-7 text-xs text-[#f5f5f5] placeholder:text-[#8d948f] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#5ee9b5] focus:border-[#00c37b]/60"
                  />
                  {reportSearch && (
                    <button
                      type="button"
                      onClick={() => setReportSearch('')}
                      className="absolute right-2 top-2 text-[#a0a7a2] hover:text-[#f5f5f5]"
                      aria-label="Effacer la recherche"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {reportSearchResults && (
                  <p role="status" className="mt-2 font-mono text-[11px] text-[#5ee9b5]">
                    {reportSearchResults.count} bloc{reportSearchResults.count > 1 ? 's' : ''} trouvé
                    {reportSearchResults.count > 1 ? 's' : ''} pour « {reportSearchResults.query} »
                  </p>
                )}
              </div>

              {/* Auto-generated TOC (H2/H3) */}
              <div className="rounded-xl border border-white/[0.1] bg-[#121513] p-3.5">
                <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#a0a7a2]">
                  <ListTree className="h-3.5 w-3.5 text-[#00c37b]" />
                  Sommaire ({reportToc.length})
                </div>
                <nav aria-label="Sommaire du rapport" className="max-h-[calc(100vh-300px)] space-y-1 overflow-y-auto pr-1">
                  {reportToc.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={() => {
                        if (reportSearch) setReportSearch('');
                      }}
                      className={`block rounded-md px-2 py-1.5 text-xs transition hover:bg-[#1d201e] hover:text-[#f5f5f5] ${
                        item.level === 2
                          ? 'font-medium text-[#d6dbd7]'
                          : 'pl-4 text-[11px] text-[#a0a7a2]'
                      }`}
                    >
                      {item.text}
                    </a>
                  ))}
                </nav>
              </div>
            </aside>

            {/* Right Main Column: Report Markdown + Extracted Charts */}
            <div className="rounded-xl border border-white/[0.1] bg-[#121513] p-5 sm:p-8 lg:col-span-9">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3 text-[11px] text-[#a0a7a2]">
                <span className="font-mono">
                  Source archivée : <code className="text-[#f5f5f5]">{activeReport.sourceFile}</code>
                </span>
                <span className="font-mono">
                  Mis à jour : <strong className="text-[#5ee9b5]">{activeReport.updatedAt}</strong>
                </span>
              </div>

              {reportSearchResults ? (
                reportSearchResults.count > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between rounded-lg border border-[#00c37b]/35 bg-[#0f301f]/75 px-3.5 py-2 text-xs text-[#a4f4cf]">
                      <span>
                        Affichage filtré : <strong>{reportSearchResults.count}</strong> bloc(s) contenant «{' '}
                        {reportSearchResults.query} »
                      </span>
                      <button
                        type="button"
                        onClick={() => setReportSearch('')}
                        className="rounded bg-black/35 px-2 py-0.5 text-[11px] font-medium hover:bg-black/55"
                      >
                        Voir tout le rapport
                      </button>
                    </div>
                    <MarkdownView markdown={reportSearchResults.filteredMarkdown} />
                  </div>
                ) : (
                  <div className="rounded-lg border border-white/[0.1] bg-[#0b0e0c] p-8 text-center text-sm text-[#a0a7a2]">
                    Aucun passage ne correspond à « {reportSearchResults.query} » dans ce rapport.
                  </div>
                )
              ) : (
                <MarkdownView markdown={reportMarkdown} />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
