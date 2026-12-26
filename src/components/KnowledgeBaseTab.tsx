import { useId, useMemo, useState } from 'react';
import { Filter, Search } from 'lucide-react';
import {
  MODEL_DOSSIERS,
  loadModelDossierMarkdown,
  type ModelDossierMeta,
} from '../data/modelReportsLoader';
import notationMarkdown from '../data/notation.md?raw';
import { LOADED_REPORTS } from '../data/reportsLoader';
import { governanceData } from '../data/ssot';
import type { HarnessId, Severity } from '../types/schema';
import { HARNESS_STYLES, SEVERITY_LABELS, SEVERITY_STYLES } from './harnessStyles';
import { IssueRefLinks } from './IssueRefLinks';
import { ModelDossiersSection } from './ModelDossiersSection';
import { ReportReader } from './ReportReader';

export type KnowledgeSubView = 'reports' | 'models' | 'pitfalls' | 'notation';

export interface KnowledgeBaseTabProps {
  reportId?: string | null;
  restoreScroll?: boolean;
  initialDossierId?: string | null;
  /** Retire `#dossier=...` de l'URL lorsque l'utilisateur ferme l'alerte d'un dossier introuvable. */
  onClearDossierHash?: () => void;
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
  reportId,
  restoreScroll = false,
  onClearDossierHash,
  initialSubView,
  dossiers = MODEL_DOSSIERS,
  loadDossierMarkdown = loadModelDossierMarkdown,
  initialDossierMarkdownById,
}: KnowledgeBaseTabProps = {}) {
  const uid = useId();
  const reader = { panelId: uid, labelledById: uid + '-title', restoreScroll };
  const subView = initialDossierId ? 'models' : (initialSubView ?? 'reports');

  // Pitfalls filters
  const [pitfallSearch, setPitfallSearch] = useState('');
  const [pitfallSeverity, setPitfallSeverity] = useState<Severity | 'all'>('all');
  const [pitfallHarness, setPitfallHarness] = useState<HarnessId | 'all' | 'transverse'>('all');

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

  const activeReport = reportId ? LOADED_REPORTS.find((r) => r.id === reportId) : LOADED_REPORTS[0];
  if (subView === 'reports' && !activeReport) {
    return <p role="alert">Rapport introuvable. Choisissez un autre rapport dans le menu.</p>;
  }

  return (
    <div>
      {subView === 'pitfalls' && (
        <div className="space-y-4">
          <h3 className="sr-only">Registre des pièges</h3>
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
          selectedDossierId={initialDossierId}
          onDismissMissingDossier={onClearDossierHash}
          restoreScroll={restoreScroll}
          loadDossierMarkdown={loadDossierMarkdown}
          initialDossierMarkdownById={initialDossierMarkdownById}
        />
      )}

      {subView === 'reports' && activeReport && (
        <>
          <h3 className="sr-only" id={reader.labelledById}>{activeReport.shortTitle}</h3>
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
            {...reader}
          />
        </>
      )}

      {subView === 'notation' && (
        <>
          <h3 className="sr-only" id={reader.labelledById}>Notation</h3>
          <ReportReader
            title="Comment Takt note les modèles"
            searchLabel="Recherche dans Notation"
            markdown={notationMarkdown}
            resetSearchLabel="Voir toute la page"
            emptySearchSubject="cette page"
            tocAriaLabel="Sommaire de la notation"
            {...reader}
          />
        </>
      )}
    </div>
  );
}
