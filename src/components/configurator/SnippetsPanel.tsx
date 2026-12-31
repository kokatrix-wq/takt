import {
  Check,
  Copy,
  Download,
} from 'lucide-react';
import type { HarnessSnippet } from '../../engine/companion';
import type { Orchestrator } from '../../types/schema';
import { HARNESS_STYLES } from '../harnessStyles';
import type { FileActions } from './configuratorLogic';
import { IssueRefLinks } from './shared';

/** Onglet « Snippets » : fichiers natifs par harnais. */
export function SnippetsPanel({
  orchestrator,
  harnessSnippets,
  actions: { copiedKey, downloadedKey, guarded, copyText, downloadText },
}: {
  orchestrator: Orchestrator;
  harnessSnippets: readonly HarnessSnippet[];
  actions: FileActions;
}) {
  return (
    <>
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-bg px-4 py-2.5">
        <div className="text-[13px] text-ink-muted">
          Blocs natifs prêts à copier, filtrés pour vos harnais actifs et{' '}
          <strong className="text-ink">{orchestrator.shortName}</strong> (identiques à
          ceux du pack ZIP).
        </div>
        <span className="rounded-full border border-border bg-surface-active px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink-secondary">
          {harnessSnippets.length} snippet{harnessSnippets.length > 1 ? 's' : ''}
        </span>
      </div>

      <div className="min-h-[360px] max-h-[65vh] divide-y divide-border overflow-y-auto bg-surface lg:max-h-none lg:min-h-0 lg:flex-1">
        {harnessSnippets.length === 0 ? (
          <div className="p-6 text-center text-sm text-ink-muted">
            Activez au moins un harnais (Claude, Codex, Antigravity, OpenCode) ou l’isolation worktree pour générer vos fichiers natifs.
          </div>
        ) : (
          harnessSnippets.map((snippet: HarnessSnippet) => {
            const hStyle =
              snippet.harness !== 'orchestrator' ? HARNESS_STYLES[snippet.harness] : null;
            const isCopied = copiedKey === snippet.id;
            const isDownloaded = downloadedKey === snippet.id;

            return (
              <article
                key={snippet.id}
                className="bg-surface"
              >
                <div className="border-b border-border-subtle bg-surface-active/60 px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-sm font-semibold text-ink">
                          {snippet.title}
                        </h3>
                        {hStyle ? (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs ${hStyle.pill}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${hStyle.dot}`} />
                            {snippet.harness}
                          </span>
                        ) : (
                          <span className="rounded-full border border-border-strong bg-surface px-2 py-0.5 text-xs font-medium text-ink-strong">
                            {orchestrator.shortName}
                          </span>
                        )}
                        <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-xs font-medium text-ink-secondary">
                          {snippet.badge}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-xs text-ink-muted">
                        {snippet.pathHint}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) =>
                          guarded(e, `copier ${snippet.fileName}`, 'Copier quand même', () => {
                            void copyText(snippet.content, snippet.id, snippet.fileName);
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-action/40 bg-action-surface/70 px-2.5 py-1 text-[13px] font-semibold text-action-text-strong transition hover:border-action hover:bg-action-surface"
                      >
                        {isCopied ? (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3 w-3" aria-hidden="true" />
                        )}
                        {isCopied ? 'Copié' : 'Copier'}
                      </button>
                      <button
                        type="button"
                        onClick={(e) =>
                          guarded(
                            e,
                            `télécharger ${snippet.fileName}`,
                            'Télécharger quand même',
                            () => {
                              downloadText(
                                snippet.content,
                                snippet.fileName,
                                'text/plain;charset=utf-8',
                                snippet.id,
                              );
                            },
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
                        title={`Télécharger ${snippet.fileName}`}
                        aria-label={`Télécharger ${snippet.fileName}`}
                      >
                        {isDownloaded ? (
                          <Check className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
                        ) : (
                          <Download className="h-3 w-3" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <p className="mt-1.5 text-[13px] leading-snug text-ink-muted">
                    {snippet.reason}
                  </p>

                  {snippet.issueRefs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {snippet.issueRefs.map((ref) => (
                        <IssueRefLinks
                          key={ref}
                          issueRef={ref}
                          className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-xs text-danger-text"
                        />
                      ))}
                    </div>
                  )}
                </div>

                <pre className="max-h-56 overflow-auto bg-bg p-4 font-mono text-[13px] leading-relaxed text-ink-strong">
                  {snippet.content}
                </pre>
              </article>
            );
          })
        )}
      </div>
    </>
  );
}
