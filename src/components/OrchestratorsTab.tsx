import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, Search } from 'lucide-react';
import { ORCHESTRATORS, governanceData } from '../data/ssot';
import type { HarnessId, Orchestrator } from '../types/schema';
import { UNDOCUMENTED } from './catalog/format';
import { HarnessTag } from './catalog/ModelBadges';
import { SEVERITY_LABELS, SEVERITY_STYLES } from './harnessStyles';
import { IssueRefLinks } from './IssueRefLinks';

const SYSTEMS = ['Windows', 'macOS', 'Linux'];
const FIELD =
  'rounded-lg border border-border bg-bg px-2.5 py-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus';

/** Étiquette du support `.worktreeinclude` d'un orchestrateur (valeurs : `literal-only`, `script-required`). */
function worktreeIncludeLabel(wt: Orchestrator['worktreeSupport']): string {
  if (wt.worktreeInclude === 'literal-only') return '.worktreeinclude (chemins littéraux)';
  return wt.setupFile?.path ?? 'script requis';
}

const bytes = (value: number | null | undefined) =>
  value ? `${value.toLocaleString('fr-FR')} octets` : UNDOCUMENTED;

/** Texte cherché : toute la fiche, y compris pièges, primitives et plafonds. */
const SEARCH_TEXT = new Map(ORCHESTRATORS.map((o) => [o.id, JSON.stringify(o).toLowerCase()]));

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-[132px_minmax(0,1fr)] sm:gap-4">
      <h4 className="text-[13px] font-semibold text-ink-muted">{title}</h4>
      <div className="min-w-0 space-y-1.5 text-[13px] leading-relaxed text-ink-secondary [overflow-wrap:anywhere]">
        {children}
      </div>
    </div>
  );
}

function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded border border-border-subtle bg-surface-active px-1.5 py-0.5 font-mono text-xs text-ink-strong">
      {children}
    </code>
  );
}

function OrchestratorCard({ orchestrator: o }: { orchestrator: Orchestrator }) {
  const { targetFile: file, worktreeSupport: wt } = o;
  return (
    <article className="min-w-0 rounded-xl border border-border bg-surface p-4 sm:p-5">
      <h3 className="text-lg font-semibold text-ink">{o.name}</h3>
      <p className="text-[13px] text-ink-muted">{o.type}</p>
      <p className="mt-1 text-[13px] text-ink-secondary">
        {o.maturity} · {o.license}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Harnais pris en charge">
        {o.supportedHarnesses.map((h) => (
          <HarnessTag key={h} harness={h} label={h} />
        ))}
      </div>
      {o.forbiddenLeadHarnesses.map((f) => (
        <p
          key={f.harness}
          className="mt-3 flex gap-2 rounded-lg border border-danger/35 bg-danger/10 px-3 py-2 text-[13px] text-danger-text"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">
            <strong>
              Lead {f.harness} {f.severity === 'block' ? 'interdit' : 'déconseillé'}
              {f.affectedVersions ? ` ${f.affectedVersions}` : ''} :
            </strong>{' '}
            {f.reason}
            {f.issueRef && (
              <>
                {' '}
                (<IssueRefLinks issueRef={f.issueRef} />)
              </>
            )}
          </span>
        </p>
      ))}
      <div className="mt-2 divide-y divide-border-subtle">
        <Row title="Fichiers attendus">
          <p>
            <Code>{file.bundlePath}</Code> <Code>{o.sopFile}</Code>
          </p>
          <p>{file.pathHint}</p>
          <p className="text-ink-muted">{file.channelNote}</p>
        </Row>
        <Row title="Worktrees">
          <p>
            <Code>{worktreeIncludeLabel(wt)}</Code> <Code>{wt.pathPattern}</Code>
          </p>
          <p>{wt.summary}</p>
          {wt.setupFile && <p className="text-ink-muted">{wt.setupFile.note}</p>}
        </Row>
        <Row title="Primitives">
          <ul className="flex flex-wrap gap-1.5">
            {o.nativePrimitives.map((p) => (
              <li key={p}>
                <Code>{p}</Code>
              </li>
            ))}
          </ul>
        </Row>
        <Row title="Plafonds durs">
          <p>
            Guide : {bytes(file.maxBytes)} ·{' '}
            {file.maxLines === null ? `lignes : ${UNDOCUMENTED.toLowerCase()}` : `${file.maxLines} lignes`}
            {file.configMaxBytes !== undefined && <> · fichier de configuration : {bytes(file.configMaxBytes)}</>}
          </p>
          <p className="text-ink-muted">{file.limitNote}</p>
        </Row>
        <Row title="Revue native">
          <p>
            <Code>{o.nativeReview.command}</Code>{' '}
            {o.nativeReview.inlineDiffComments ? 'Commentaires dans le diff' : 'Sans commentaire dans le diff'}
          </p>
          <p>{o.nativeReview.summary}</p>
        </Row>
        <Row title="Injection">
          <p>{o.injectionRules.mechanism}</p>
          <p className="text-ink-muted">Priorité : {o.injectionRules.precedence}</p>
        </Row>
        <Row title="À savoir">
          <ul className="list-disc space-y-1 pl-4">
            {o.peculiarities.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Row>
        <Row title={`Pièges (${o.knownPitfalls.length})`}>
          <ul className="space-y-2.5">
            {o.knownPitfalls.map((p) => (
              <li key={p.id}>
                <span
                  className={`mr-2 inline-block rounded-full border px-2 text-xs font-semibold ${SEVERITY_STYLES[p.severity]}`}
                >
                  {SEVERITY_LABELS[p.severity]}
                </span>
                <strong className="text-ink">{p.title}</strong>
                {p.issueRef && (
                  <span className="ml-1.5 font-mono text-xs text-ink-muted">
                    <IssueRefLinks issueRef={p.issueRef} />
                  </span>
                )}
                <p>{p.trigger}</p>
                <p className="text-ink-strong">
                  <strong>À faire : </strong>
                  {p.workaround}
                </p>
              </li>
            ))}
          </ul>
        </Row>
      </div>
    </article>
  );
}

export function OrchestratorsTab() {
  const [search, setSearch] = useState('');
  const [harness, setHarness] = useState<HarnessId | 'all'>('all');
  const [system, setSystem] = useState('all');
  const [inlineOnly, setInlineOnly] = useState(false);

  const visible = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return ORCHESTRATORS.filter(
      (o) =>
        (harness === 'all' || o.supportedHarnesses.includes(harness)) &&
        (system === 'all' || o.platforms.some((p) => p.includes(system))) &&
        (!inlineOnly || o.nativeReview.inlineDiffComments) &&
        words.every((w) => SEARCH_TEXT.get(o.id)!.includes(w)),
    );
  }, [search, harness, system, inlineOnly]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-surface-active p-3 sm:p-4">
        <div className="relative min-w-0 flex-1 basis-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" aria-hidden="true" />
          <input
            type="search"
            aria-label="Rechercher un orchestrateur"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Outil, fichier, primitive, piège…"
            className={`w-full pl-9 placeholder:text-ink-muted ${FIELD}`}
          />
        </div>
        <select
          aria-label="Harnais pris en charge"
          value={harness}
          onChange={(e) => setHarness(e.target.value as HarnessId | 'all')}
          className={FIELD}
        >
          <option value="all">Tous les harnais</option>
          {governanceData.harnesses.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Système"
          value={system}
          onChange={(e) => setSystem(e.target.value)}
          className={FIELD}
        >
          <option value="all">Tous les systèmes</option>
          {SYSTEMS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm text-ink-secondary">
          <input
            type="checkbox"
            checked={inlineOnly}
            onChange={(e) => setInlineOnly(e.target.checked)}
            className="h-4 w-4 accent-action"
          />
          Commentaires dans le diff
        </label>
        <span role="status" className="text-[13px] tabular-nums text-ink-secondary">
          {visible.length}/{ORCHESTRATORS.length} orchestrateurs
        </span>
      </div>
      {visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-muted">Aucun orchestrateur ne correspond à ces filtres.</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          {visible.map((o) => (
            <OrchestratorCard key={o.id} orchestrator={o} />
          ))}
        </div>
      )}
    </div>
  );
}
