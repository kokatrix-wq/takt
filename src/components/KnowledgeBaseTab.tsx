import { useCallback, useId, useMemo, useState } from 'react';
import {
  AlertOctagon,
  BookMarked,
  CalendarClock,
  Cpu,
  FileText,
  Filter,
  Image as ImageIcon,
  Search,
} from 'lucide-react';
import {
  MODEL_DOSSIERS,
  loadModelDossierMarkdown,
  type ModelDossierMeta,
} from '../data/modelReportsLoader';
import { LOADED_REPORTS, REPORTS_GENERATED_AT } from '../data/reportsLoader';
import { governanceData } from '../data/ssot';
import { dossierHref, parseDossierHash } from '../dossierLink';
import type { HarnessId, Severity } from '../types/schema';
import { HARNESS_STYLES, SEVERITY_LABELS, SEVERITY_STYLES } from './harnessStyles';
import { IssueRefLinks } from './IssueRefLinks';
import { ModelDossiersSection } from './ModelDossiersSection';
import { ReportReader } from './ReportReader';
import { tabKeyDown } from './tabKeyDown';

export type KnowledgeSubView = 'reports' | 'models' | 'pitfalls';

const SUB_VIEWS: readonly KnowledgeSubView[] = ['reports', 'models', 'pitfalls'];
const REPORT_IDS: readonly string[] = LOADED_REPORTS.map((r) => r.id);

export interface KnowledgeBaseTabProps {
  /** Id demandé par `#dossier=<id>` (peut ne correspondre à aucun dossier publié). */
  initialDossierId?: string | null;
  /** Retire `#dossier=...` de l'URL lorsque l'utilisateur ferme l'alerte d'un dossier introuvable. */
  onClearDossierHash?: () => void;
  /** Surcharge optionnelle du sous-onglet initial (tests). */
  initialSubView?: KnowledgeSubView;
  /** Injection optionnelle pour les tests (par défaut : manifeste réel). */
  dossiers?: readonly ModelDossierMeta[];
  /** Injection optionnelle du chargeur asynchrone (par défaut : `loadModelDossierMarkdown`). */
  loadDossierMarkdown?: (id: string) => Promise<string>;
  /** Markdown préchargé par id pour le rendu synchrone en test. */
  initialDossierMarkdownById?: Readonly<Record<string, string>>;
}

export function KnowledgeBaseTab({
  initialDossierId = null,
  onClearDossierHash,
  initialSubView,
  dossiers = MODEL_DOSSIERS,
  loadDossierMarkdown = loadModelDossierMarkdown,
  initialDossierMarkdownById,
}: KnowledgeBaseTabProps = {}) {
  const uid = useId();
  const subTabId = (id: KnowledgeSubView) => `${uid}-sub-${id}`;
  const subPanelId = (id: KnowledgeSubView) => `${uid}-subpanel-${id}`;
  const reportTabId = (id: string) => `${uid}-report-${id}`;
  const reportPanelId = `${uid}-reportpanel`;

  const [subView, setSubView] = useState<KnowledgeSubView>(() =>
    initialDossierId ? 'models' : (initialSubView ?? 'reports'),
  );

  // Pitfalls filters
  const [pitfallSearch, setPitfallSearch] = useState('');
  const [pitfallSeverity, setPitfallSeverity] = useState<Severity | 'all'>('all');
  const [pitfallHarness, setPitfallHarness] = useState<HarnessId | 'all' | 'transverse'>('all');

  // Report reader state
  const [selectedReportId, setSelectedReportId] = useState<string>(
    LOADED_REPORTS[0]?.id ?? '01-orchestrateurs-a2a',
  );

  // Model dossiers state
  const [selectedDossierId, setSelectedDossierId] = useState<string | null>(() => {
    if (initialDossierId && dossiers.some((d) => d.id === initialDossierId)) {
      return initialDossierId;
    }
    return dossiers[0]?.id ?? null;
  });
  const [dismissedMissingDossierId, setDismissedMissingDossierId] = useState<string | null>(null);
  const [prevInitialDossierId, setPrevInitialDossierId] = useState<string | null>(initialDossierId);

  if (initialDossierId !== prevInitialDossierId) {
    setPrevInitialDossierId(initialDossierId);
    if (initialDossierId !== null) {
      setSubView('models');
      setDismissedMissingDossierId(null);
      if (dossiers.some((d) => d.id === initialDossierId)) {
        setSelectedDossierId(initialDossierId);
      }
    }
  }

  const missingDossierId = useMemo(() => {
    if (!initialDossierId || initialDossierId === dismissedMissingDossierId) return null;
    return dossiers.some((d) => d.id === initialDossierId) ? null : initialDossierId;
  }, [dossiers, initialDossierId, dismissedMissingDossierId]);

  const handleSelectDossier = useCallback((id: string) => {
    setSelectedDossierId(id);
    setDismissedMissingDossierId(initialDossierId);
    if (typeof window !== 'undefined' && parseDossierHash(window.location.hash) !== null) {
      window.history.replaceState(window.history.state, '', dossierHref(id));
    }
  }, [initialDossierId]);

  const handleDismissMissingDossier = useCallback(() => {
    setDismissedMissingDossierId(initialDossierId);
    onClearDossierHash?.();
  }, [initialDossierId, onClearDossierHash]);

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

  return (
    <div>
      {/* Sub-view Bar + Freshness */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3">
        <div
          role="tablist"
          aria-label="Dossiers de fond"
          className="flex flex-wrap items-center gap-2"
        >
          {[
            { id: 'reports' as const, label: `Rapports sources (${LOADED_REPORTS.length})`, icon: BookMarked },
            { id: 'models' as const, label: `Modèles (${dossiers.length})`, icon: Cpu },
            {
              id: 'pitfalls' as const,
              label: `Registre des pièges (${governanceData.pitfallsRegistry.length})`,
              icon: AlertOctagon,
            },
          ].map(({ id, label, icon: Icon }) => {
            const active = subView === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                id={subTabId(id)}
                aria-selected={active}
                aria-controls={active ? subPanelId(id) : undefined}
                tabIndex={active ? 0 : -1}
                onKeyDown={(e) => tabKeyDown(e, SUB_VIEWS, subView, setSubView, subTabId)}
                onClick={() => setSubView(id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                  active
                    ? 'bg-action-surface text-action-text-strong ring-1 ring-action/45'
                    : 'text-ink-muted hover:bg-surface-active hover:text-ink'
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${active ? 'text-action-text' : 'text-ink-muted'}`}
                  aria-hidden="true"
                />
                {label}
              </button>
            );
          })}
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

      {subView === 'pitfalls' && (
        <div
          role="tabpanel"
          id={subPanelId('pitfalls')}
          aria-labelledby={subTabId('pitfalls')}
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

      {subView === 'models' && (
        <ModelDossiersSection
          dossiers={dossiers}
          selectedDossierId={selectedDossierId}
          onSelectDossier={handleSelectDossier}
          missingDossierId={missingDossierId}
          onDismissMissingDossier={handleDismissMissingDossier}
          loadDossierMarkdown={loadDossierMarkdown}
          initialDossierMarkdownById={initialDossierMarkdownById}
          panelId={subPanelId('models')}
          labelledById={subTabId('models')}
        />
      )}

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
                    tabKeyDown(e, REPORT_IDS, activeReport.id, setSelectedReportId, reportTabId)
                  }
                  onClick={() => setSelectedReportId(report.id)}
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

          <ReportReader
            key={activeReport.id}
            title={activeReport.title}
            searchLabel={`Recherche dans ${activeReport.code}`}
            sourceFile={activeReport.sourceFile}
            dateLabel="Mis à jour"
            dateValue={activeReport.updatedAt}
            markdown={activeReport.markdown}
            resetSearchLabel="Voir tout le rapport"
            emptySearchSubject="ce rapport"
            tocAriaLabel="Sommaire du rapport"
            panelId={reportPanelId}
            labelledById={reportTabId(activeReport.id)}
          />
        </div>
      )}
    </div>
  );
}
