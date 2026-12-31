import React, { Suspense, lazy, useRef, type ReactNode } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileText,
  Layers,
  ListChecks,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import type { CompanionDocumentId, HarnessSnippet, ProjectContextInput, SopTargetFile } from '../../engine/companion';
import type { CompiledGuideResult } from '../../engine/compiler';
import {
  PROJECT_CONTEXT_LIMITS,
  type GeneratorConfig,
  type ProjectScale,
} from '../../types/schema';
import { ChunkErrorBoundary } from '../ChunkErrorBoundary';
import {
  resolveActiveStudioDoc,
  type CompanionStudioSplit,
  type OutputTab,
} from '../configuratorHelpers';
import { RoutingSummary } from '../RoutingSummary';
import type { FileActions, Notice } from './configuratorLogic';
import { NoticeBanner } from './shared';
import { SnippetsPanel } from './SnippetsPanel';

// Le rendu Markdown (react-markdown + remark-gfm) n'est chargé qu'à l'ouverture de l'aperçu rendu.
// MarkdownView dépend aussi du chargeur de rapports : un import statique le remettrait au démarrage.
const MarkdownView = lazy(() =>
  import('../MarkdownView').then((m) => ({ default: m.MarkdownView })),
);

/** Barre repliable du contexte projet (SOP, HANDOFF.md et Snippets). */
function ProjectContextBar({
  idBase,
  drawerId,
  outputTab,
  isLarge,
  projectContext,
  onProjectContextChange,
  projectDrawerOpen,
  setProjectDrawerOpen,
}: {
  idBase: string;
  drawerId: string;
  outputTab: OutputTab;
  isLarge: boolean;
  projectContext: ProjectContextInput;
  onProjectContextChange: (next: ProjectContextInput) => void;
  projectDrawerOpen: boolean;
  setProjectDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const projectToggleRef = useRef<HTMLButtonElement>(null);

  const updateProject = (patch: Partial<ProjectContextInput>) => {
    onProjectContextChange({ ...projectContext, ...patch });
  };

  return (
    <div
      className="shrink-0 border-b border-border-subtle bg-bg px-4 py-2"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && projectDrawerOpen) {
          e.stopPropagation();
          setProjectDrawerOpen(false);
          projectToggleRef.current?.focus();
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-ink-muted">
            Projet :{' '}
            <strong className="text-ink">
              {projectContext.projectName.trim() || '(nom par défaut)'}
            </strong>
          </span>
          {outputTab === 'sop' && (
            <div
              role="group"
              aria-label="Fichier SOP cible"
              className="inline-flex items-center rounded-md border border-border bg-surface p-0.5 font-mono text-xs"
            >
              {(['AGENTS.md', 'CLAUDE.md'] as SopTargetFile[]).map((target) => (
                <button
                  key={target}
                  type="button"
                  aria-pressed={projectContext.sopTarget === target}
                  onClick={() => updateProject({ sopTarget: target })}
                  className={`rounded px-2 py-0.5 transition ${
                    projectContext.sopTarget === target
                      ? 'bg-action font-semibold text-action-ink'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {target}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          ref={projectToggleRef}
          type="button"
          onClick={() => setProjectDrawerOpen((v) => !v)}
          aria-expanded={projectDrawerOpen}
          aria-controls={drawerId}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
        >
          <SlidersHorizontal className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
          <span>{projectDrawerOpen ? 'Masquer le contexte' : 'Personnaliser le contexte projet'}</span>
          {projectDrawerOpen ? (
            <ChevronUp className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          )}
        </button>
      </div>

      {projectDrawerOpen && (
        <div
          id={drawerId}
          className="mt-2.5 grid grid-cols-1 gap-2 border-t border-border-subtle pt-2.5 sm:grid-cols-2"
        >
          {(
            [
              { key: 'projectName', label: 'Nom du projet' },
              { key: 'stackSummary', label: 'Stack technique' },
              { key: 'keyPaths', label: 'Répertoires clés' },
              { key: 'nonGoals', label: 'Interdits / Non-Goals' },
            ] as const
          ).map((field) => (
            <div key={field.key}>
              <label
                htmlFor={`${idBase}-ctx-${field.key}`}
                className="mb-0.5 block text-xs font-medium text-ink-muted"
              >
                {field.label}
              </label>
              <input
                id={`${idBase}-ctx-${field.key}`}
                type="text"
                value={projectContext[field.key]}
                maxLength={PROJECT_CONTEXT_LIMITS[field.key]}
                onChange={(e) => updateProject({ [field.key]: e.target.value })}
                className="w-full rounded-md border border-border bg-surface px-2.5 py-1.5 text-sm text-ink focus:border-action"
              />
            </div>
          ))}
          <p className="text-xs text-ink-muted sm:col-span-2">
            Utilisé par la SOP, {isLarge ? 'les fichiers de chantier' : 'HANDOFF.md'}, les snippets et le pack ZIP ; inclus dans l’export
            JSON, et dans le lien partagé seulement si vous le cochez.
          </p>
        </div>
      )}
    </div>
  );
}

/** Studio de sorties : onglets, messages et aperçu des fichiers générés. */
export function OutputStudio({
  idBase,
  ids,
  config,
  compiled,
  projectScale,
  outputTab,
  setOutputTab,
  previewMode,
  setPreviewMode,
  companionSplit,
  setSelectedChantierDocId,
  harnessSnippets,
  ioNotice,
  onCloseNotice,
  ioWarnings,
  onCloseWarnings,
  project,
  actions,
  exportBar,
}: {
  idBase: string;
  ids: { studioPanel: string; projectDrawer: string };
  config: GeneratorConfig;
  compiled: CompiledGuideResult;
  projectScale: ProjectScale;
  outputTab: OutputTab;
  setOutputTab: (tab: OutputTab) => void;
  previewMode: 'raw' | 'rendered';
  setPreviewMode: (mode: 'raw' | 'rendered') => void;
  companionSplit: CompanionStudioSplit;
  setSelectedChantierDocId: (id: CompanionDocumentId) => void;
  harnessSnippets: readonly HarnessSnippet[];
  ioNotice: Notice | null;
  onCloseNotice: () => void;
  ioWarnings: { title: string; items: string[] } | null;
  onCloseWarnings: () => void;
  project: {
    projectContext: ProjectContextInput;
    onProjectContextChange: (next: ProjectContextInput) => void;
    projectDrawerOpen: boolean;
    setProjectDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  };
  actions: FileActions;
  exportBar: ReactNode;
}) {
  const { copiedKey, downloadedKey, guarded, copyText, downloadText } = actions;
  const isLarge = projectScale === 'large';
  const outputTabRefs = useRef<Partial<Record<OutputTab, HTMLButtonElement | null>>>({});

  const outputTabs: readonly {
    id: OutputTab;
    label: string;
    icon: typeof FileText;
    badge?: number;
  }[] = [
    { id: 'summary', label: 'Résumé', icon: ListChecks },
    { id: 'guide', label: 'Guide Lead', icon: FileText },
    { id: 'sop', label: 'SOP Projet', icon: FileCode2 },
    isLarge
      ? {
          id: 'handoff',
          label: 'Chantier',
          icon: Layers,
          badge: companionSplit.chantierDocs.length > 0 ? companionSplit.chantierDocs.length : undefined,
        }
      : { id: 'handoff', label: 'HANDOFF.md', icon: ArrowRightLeft },
    { id: 'snippets', label: 'Snippets', icon: Terminal, badge: harnessSnippets.length },
  ];

  const activeDoc = resolveActiveStudioDoc(
    outputTab,
    projectScale,
    config,
    compiled,
    companionSplit,
  );

  const handleOutputTabKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = outputTabs.findIndex((t) => t.id === outputTab);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % outputTabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + outputTabs.length) % outputTabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = outputTabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = outputTabs[nextIndex]!.id;
    setOutputTab(next);
    outputTabRefs.current[next]?.focus();
  };

  const healthColors = activeDoc
    ? {
        green: {
          badge: 'border-border-strong bg-surface-active text-ink-strong',
          bar: 'bg-ink-secondary',
        },
        amber: {
          badge: 'border-warning/40 bg-warning/12 text-warning-text',
          bar: 'bg-warning',
        },
        red: {
          badge: 'border-danger/45 bg-danger/15 text-danger-text',
          bar: 'bg-danger',
        },
      }[activeDoc.metrics.healthLevel]
    : null;

  const docKey = `doc-${outputTab}-${activeDoc?.id ?? 'none'}`;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface/60 shadow-xl">
      {exportBar}

      {/* 5-Tab Output Switcher */}
      <div className="shrink-0 border-b border-border-subtle bg-surface-active px-3 py-2">
        <div
          className="flex flex-wrap items-center gap-1"
          role="tablist"
          aria-label="Fichiers générés par Takt"
          onKeyDown={handleOutputTabKeyDown}
        >
          {outputTabs.map((tab) => {
            const Icon = tab.icon;
            const active = outputTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  outputTabRefs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                id={`${idBase}-tab-${tab.id}`}
                aria-selected={active}
                aria-controls={active ? ids.studioPanel : undefined}
                tabIndex={active ? 0 : -1}
                onClick={() => setOutputTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-semibold transition ${
                  active
                    ? 'bg-action-surface text-ink ring-1 ring-action/50'
                    : 'text-ink-muted hover:bg-white/[0.05] hover:text-ink'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${active ? 'text-action' : 'text-ink-muted'}`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                      active
                        ? 'bg-action/25 text-action-text-strong'
                        : 'bg-white/10 text-ink-secondary'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {ioNotice && (
        <NoticeBanner
          notice={ioNotice}
          // Notice ZIP : ici seulement à partir de `lg` (sous `lg`, elle s'affiche en haut de page).
          visibilityClass={ioNotice.origin === 'zip' ? 'hidden lg:flex' : 'flex'}
          extraClass="shrink-0 border-b border-border-subtle"
          onClose={onCloseNotice}
        />
      )}

      {ioWarnings && (
        <div
          role="status"
          className="flex shrink-0 items-start justify-between gap-2 border-b border-warning/25 bg-warning/[0.08] px-4 py-2 text-sm text-warning-text"
        >
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {ioWarnings.title}
            </p>
            <ul className="mt-0.5 list-disc space-y-0.5 pl-5 text-[13px] text-warning-text/90">
              {ioWarnings.items.map((w, i) => (
                <li key={`${i}-${w}`} className="break-words">
                  {w}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={onCloseWarnings}
            className="shrink-0 rounded p-0.5 opacity-75 hover:bg-white/10 hover:opacity-100"
            aria-label="Fermer les avertissements d’import"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div
        role="tabpanel"
        id={ids.studioPanel}
        aria-labelledby={`${idBase}-tab-${outputTab}`}
        className="flex min-h-0 flex-1 flex-col"
      >
        {/* Collapsible Project Context Bar (SOP, HANDOFF.md et Snippets) */}
        {outputTab !== 'guide' && outputTab !== 'summary' && (
          <ProjectContextBar
            idBase={idBase}
            drawerId={ids.projectDrawer}
            outputTab={outputTab}
            isLarge={isLarge}
            {...project}
          />
        )}

        {/* MARKDOWN OUTPUT MODE (Guide Lead, SOP Projet, HANDOFF.md) */}
        {outputTab === 'summary' ? (
          <RoutingSummary
            compiled={compiled}
            leadEffort={config.leadEffort}
            includeCrossReview={config.includeCrossReview}
          />
        ) : outputTab !== 'snippets' ? (
          <>
            {/* Sélecteur de fichier gros chantier (CHANTIER.md / SPEC.md / STATE.md) */}
            {outputTab === 'handoff' && isLarge && companionSplit.chantierDocs.length > 0 && (
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-active/40 px-4 py-2">
                <div
                  role="group"
                  aria-label="Fichiers du gros chantier"
                  className="flex flex-wrap items-center gap-1"
                >
                  {companionSplit.chantierDocs.map((doc) => {
                    const selected = doc.id === companionSplit.activeChantierDoc?.id;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setSelectedChantierDocId(doc.id)}
                        className={`rounded-md border px-2.5 py-1 font-mono text-xs font-semibold transition ${
                          selected
                            ? 'border-action/60 bg-action-surface text-ink'
                            : 'border-border-subtle bg-bg text-ink-muted hover:border-border-strong hover:text-ink'
                        }`}
                      >
                        {doc.fileName}
                      </button>
                    );
                  })}
                </div>
                {companionSplit.activeChantierDoc?.role && (
                  <span className="text-xs text-ink-muted">
                    {companionSplit.activeChantierDoc.role}
                  </span>
                )}
              </div>
            )}

            {activeDoc && healthColors ? (
              <>
                {/* Barre unique : fichier, mode d'aperçu, copie, téléchargement */}
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-2">
                  <div className="min-w-0">
                    <span className="block font-mono text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                      {activeDoc.fileName}
                    </span>
                    {outputTab === 'handoff' && isLarge && activeDoc.pathHint && (
                      <span className="block font-mono text-xs text-ink-muted [overflow-wrap:anywhere]">
                        {activeDoc.pathHint}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="group"
                      aria-label="Mode d’aperçu"
                      className="flex items-center rounded-lg border border-border bg-bg p-0.5"
                    >
                      <button
                        type="button"
                        aria-pressed={previewMode === 'raw'}
                        onClick={() => setPreviewMode('raw')}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                          previewMode === 'raw'
                            ? 'bg-surface-active text-ink'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Brut
                      </button>
                      <button
                        type="button"
                        aria-pressed={previewMode === 'rendered'}
                        onClick={() => setPreviewMode('rendered')}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium transition ${
                          previewMode === 'rendered'
                            ? 'bg-surface-active text-ink'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Rendu
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        const markdown = activeDoc.markdown;
                        const fileName = activeDoc.fileName;
                        guarded(e, `copier ${fileName}`, 'Copier quand même', () => {
                          void copyText(markdown, docKey, fileName);
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-action/40 bg-action-surface/70 px-3 py-1.5 text-sm font-semibold text-action-text-strong transition hover:border-action hover:bg-action-surface"
                    >
                      {copiedKey === docKey ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copiedKey === docKey ? 'Copié !' : 'Copier le .md'}
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        const markdown = activeDoc.markdown;
                        const fileName = activeDoc.fileName;
                        guarded(e, `télécharger ${fileName}`, 'Télécharger quand même', () => {
                          downloadText(markdown, fileName, 'text/markdown;charset=utf-8', docKey);
                        });
                      }}
                      title={`Télécharger ${activeDoc.fileName}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-active px-3 py-1.5 text-sm font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
                    >
                      {downloadedKey === docKey ? (
                        <Check className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                      ) : (
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {downloadedKey === docKey ? 'Téléchargé' : 'Télécharger'}
                    </button>
                  </div>
                </div>

                {/* Santé du fichier : verdict visible, détail des compteurs dépliable */}
                <details className="group shrink-0 border-b border-border-subtle bg-bg px-4 py-2 text-[13px]">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 text-ink-secondary [&::-webkit-details-marker]:hidden">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${healthColors.badge}`}
                    >
                      {activeDoc.metrics.healthLevel === 'green' ? (
                        <Check className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
                      ) : activeDoc.metrics.healthLevel === 'amber' ? (
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                      )}
                      {activeDoc.metrics.healthLabel}
                    </span>
                    <span className="tabular-nums">
                      {activeDoc.metrics.lineCount} lignes · ~{activeDoc.metrics.estimatedTokensO200k} tokens
                    </span>
                    <span className="ml-auto inline-flex items-center gap-1 text-ink-muted">
                      Détail
                      <ChevronDown
                        className="h-3.5 w-3.5 transition group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </span>
                  </summary>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full ${healthColors.bar}`}
                      style={{ width: `${Math.max(8, activeDoc.metrics.healthPercent)}%` }}
                    />
                  </div>
                  <p className="mt-1.5 tabular-nums text-ink-secondary">
                    {activeDoc.badge} · ~{activeDoc.metrics.estimatedTokensO200k} tokens (o200k) · ~
                    {activeDoc.metrics.estimatedTokensClaude} tokens (Claude +35%) ·{' '}
                    {(activeDoc.metrics.byteSize / 1024).toFixed(2)} Ko
                  </p>
                  <p className="mt-0.5 text-ink-muted">{activeDoc.metrics.healthReason}</p>
                  <p className="mt-0.5 text-ink-muted">
                    Emplacement : <span className="font-mono">{activeDoc.pathHint}</span>
                  </p>
                </details>

                {/* Preview Content Body — Independent scrollable area */}
                <div
                  className={`min-h-[360px] max-h-[65vh] overflow-y-auto p-4 lg:max-h-none lg:min-h-0 lg:flex-1 ${previewMode === 'raw' ? 'bg-bg' : 'bg-surface'}`}
                >
                  {previewMode === 'raw' ? (
                    <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-ink-strong">
                      {activeDoc.markdown}
                    </pre>
                  ) : (
                    <div>
                      <ChunkErrorBoundary
                        resetKey={docKey}
                        title="L’aperçu rendu n’a pas pu être chargé."
                        advice="Connexion perdue ou nouvelle version de Takt en ligne. Le Markdown brut, les copies et les téléchargements restent disponibles. Pour l’aperçu rendu : exportez votre configuration en .json, puis rechargez la page."
                      >
                        <Suspense
                          fallback={
                            <p role="status" className="text-sm text-ink-muted">
                              Chargement de l’aperçu rendu…
                            </p>
                          }
                        >
                          <MarkdownView markdown={activeDoc.markdown} compact />
                        </Suspense>
                      </ChunkErrorBoundary>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="p-6 text-center text-sm text-ink-muted">
                Ce document compagnon n’est pas disponible pour la configuration actuelle.
              </div>
            )}
          </>
        ) : (
          /* SNIPPETS HARNAIS MODE */
          <SnippetsPanel
            orchestrator={compiled.orchestrator}
            harnessSnippets={harnessSnippets}
            actions={actions}
          />
        )}
      </div>
    </div>
  );
}
