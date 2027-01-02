import { useEffect, useState, type ReactNode } from 'react';
import { BookOpen, Check, Copy, ExternalLink } from 'lucide-react';
import { getModelDossierMeta } from '../../data/modelReportsLoader';
import { dossierHref } from '../../dossierLink';
import type { ModelCard } from '../../types/model-card.schema';
import type { RoleId } from '../../types/schema';
import type { ModelScoreDetails } from '../../types/score-detail';
import { HarnessTag } from '../catalog/ModelBadges';
import { UNDOCUMENTED, formatDate, formatUsd } from '../catalog/format';
import { CAPABILITY_BADGES, ROLE_COLUMNS } from '../catalog/roles';
import { ScoreCell, UNMEASURED_LABEL, borderlineLabel } from '../catalog/ScoreCell';
import { SEVERITY_LABELS } from '../harnessStyles';
import { IssueRefLinks } from '../IssueRefLinks';
import { CardTabs } from './CardTabs';
import { ScoreDetail } from './ScoreDetail';
import {
  BUG_SEVERITY,
  BUG_STATUS,
  CARD_HARNESS,
  CONFIDENCE_LABELS,
  EFFORT_PITFALL_LABELS,
  LIMIT_LABELS,
  SOURCE_LABELS,
  SURFACE_LABELS,
  TASK_LABELS,
  sortBugs,
} from './labels';

const host = (url: string) => new URL(url).hostname.replace(/^www\./, '');

function ExtLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="rounded text-action-text underline decoration-action/40 underline-offset-2 [overflow-wrap:anywhere] hover:text-action-text-strong"
    >
      {children}
      <ExternalLink className="ml-1 inline h-3 w-3 shrink-0 align-[-1px]" aria-hidden="true" />
      <span className="sr-only"> (nouvel onglet)</span>
    </a>
  );
}

/** Lien de preuve ; une source absente est dite, pas masquée. */
function Source({ url }: { url: string | null }) {
  return (
    <span className="text-xs text-ink-muted">
      {url ? <ExtLink href={url}>{host(url)}</ExtLink> : 'Source non documentée'}
    </span>
  );
}

function Undocumented() {
  return <span className="text-ink-muted">{UNDOCUMENTED}</span>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <h3 className="text-lg font-semibold text-ink">{title}</h3>
      {children}
    </section>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h4 className="mb-2 text-sm font-semibold text-ink-secondary">{title}</h4>
      {children}
    </div>
  );
}

interface Claim {
  tag?: string | null;
  text: string;
  sourceUrl: string | null;
}

/** Affirmations sourcées ; liste vide = « Non documenté ». */
function Claims({ items }: { items: Claim[] }) {
  if (items.length === 0) return <Undocumented />;
  return (
    <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle bg-surface">
      {items.map((item, i) => (
        <li key={i} className="px-3 py-1.5 sm:py-2.5 text-sm leading-normal sm:leading-relaxed text-ink-secondary">
          {item.tag && (
            <span className="mr-2 inline-block rounded bg-surface-active px-1.5 text-xs font-semibold text-ink-strong">
              {item.tag}
            </span>
          )}
          {item.text} <Source url={item.sourceUrl} />
        </li>
      ))}
    </ul>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-border-subtle bg-surface p-3">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-1 text-sm text-ink-strong [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function Access({ card }: { card: ModelCard }) {
  if (!card.harnesses.length) return <Undocumented />;
  return (
    <div className="flex flex-wrap gap-1.5">
      {card.harnesses.map((h) => {
        const harness = CARD_HARNESS[h];
        return harness ? (
          <HarnessTag key={h} harness={harness} />
        ) : (
          <span
            key={h}
            className="inline-flex items-center rounded-full border border-border bg-surface-active px-2 py-0.5 text-xs font-medium text-ink-strong"
          >
            API directe
          </span>
        );
      })}
    </div>
  );
}

function Essential({ card, full }: { card: ModelCard; full: boolean }) {
  const { economics, engine, roleScores } = card;
  const cliff = engine?.pricingCliffK;
  const speed = economics.speedTokPerSec;
  return (
    <>
      {card.enrichment === 'skeleton' && (
        <p className="border-l-2 border-dashed border-warning/60 pl-3 text-sm text-warning-text">
          Fiche pas encore enquêtée : seules les données du Rapport 02 sont présentes, le reste est « Non
          documenté ».
        </p>
      )}
      <dl className="grid grid-cols-2 gap-2 tabular-nums lg:grid-cols-[1.2fr_2fr_1fr_1fr] lg:gap-4">
        <Fact label="Entrée / sortie · par million de tokens">
          <strong>
            {formatUsd(economics.apiInputPerM)} / {formatUsd(economics.apiOutputPerM)}
          </strong>
          <span className="block text-xs text-ink-muted">
            Palier : {cliff == null ? UNDOCUMENTED : `${cliff}K tokens`}
          </span>
        </Fact>
        <Fact label="Coût par tâche">
          <strong>{economics.realCostPerTask?.value ?? UNDOCUMENTED}</strong>
        </Fact>
        <Fact label="Vitesse">
          <strong>{speed ? `${String(speed.value).replace('.', ',')} tokens/s` : UNDOCUMENTED}</strong>
        </Fact>
        <Fact label="Bugs ouverts">
          <strong>
            {card.enrichment === 'skeleton'
              ? UNDOCUMENTED
              : card.harnessBugs.filter((bug) => bug.status === 'open').length}
          </strong>
        </Fact>
      </dl>
      {full ? (
        <p className="max-w-prose text-sm leading-normal sm:leading-relaxed text-ink-secondary">
          {engine?.rationale || UNDOCUMENTED}
        </p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[2fr_3fr]">
          <div className="space-y-3 rounded-lg border border-border-subtle bg-surface p-3 max-lg:order-last">
            <Block title="Notes par rôle · effort conseillé">
              {roleScores ? (
                <ul className="divide-y divide-border-subtle">
                  {ROLE_COLUMNS.map(({ id, shortHeader }) => (
                    <li key={id} className="grid grid-cols-[auto_1fr_1.2fr] items-center gap-2 py-1 text-sm">
                      <ScoreCell value={roleScores[id].score} flags={roleScores[id]} />
                      <span className="font-medium">{shortHeader}</span>
                      <span className="text-[13px] text-ink-muted">
                        {card.recommendedEffortByRole[id] || UNDOCUMENTED}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Undocumented />
              )}
            </Block>
            <Block title="Accès">
              <Access card={card} />
            </Block>
          </div>
          <div className="space-y-3 rounded-lg border border-border-subtle bg-surface p-3 text-sm text-ink-secondary">
            <Block title="À retenir">
              <p className="leading-normal sm:leading-relaxed">{engine?.rationale || UNDOCUMENTED}</p>
            </Block>
            <Block title="Pièges et règles">
              {engine?.pitfalls.length ? (
                <ul className="space-y-2">
                  {engine.pitfalls.map((p) => (
                    <li key={p.id} className="border-l-2 border-warning/60 pl-3">
                      <strong className="font-medium text-ink">{p.summary}</strong>
                      <p>{p.rule}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <Undocumented />
              )}
            </Block>
            <p>
              <strong className="font-semibold">Efforts à éviter : </strong>
              <span className="text-warning-text">
                {engine?.avoidEfforts.map((a) => a.effort).join(', ') || UNDOCUMENTED}
              </span>
            </p>
          </div>
        </div>
      )}
    </>
  );
}

type RoleScore = NonNullable<ModelCard['roleScores']>[RoleId];

/** Ce que la note ne dit pas seule : confiance, cas limite, absence de mesure. */
function ScoreTags({ role, entry }: { role: RoleId; entry: RoleScore }) {
  const tags = [
    entry.unmeasured && UNMEASURED_LABEL,
    entry.unmeasured && role === 'auditor' && 'Exclu de la relecture',
    entry.confidence && `Confiance ${CONFIDENCE_LABELS[entry.confidence]}`,
    entry.borderlineWith && borderlineLabel(entry.borderlineWith),
  ].filter((tag): tag is string => Boolean(tag));
  if (tags.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-1">
      {tags.map((tag) => (
        <li key={tag} className="rounded-md border border-border bg-surface-active px-1.5 text-xs text-ink-strong">
          {tag}
        </li>
      ))}
    </ul>
  );
}

function Identity({ card, scoreDetails }: { card: ModelCard; scoreDetails?: ModelScoreDetails | null }) {
  const { engine } = card;
  return (
    <>
      {engine && CAPABILITY_BADGES.some((c) => engine.capabilities[c.key]) && (
        <ul aria-label="Capacités clés" className="flex flex-wrap gap-1.5">
          {CAPABILITY_BADGES.filter((c) => engine.capabilities[c.key]).map((c) => (
            <li
              key={c.key}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-0.5 text-xs text-ink-strong"
            >
              <Check className="h-3 w-3" aria-hidden="true" />
              {c.label}
            </li>
          ))}
        </ul>
      )}
      <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {card.observation && <Fact label="En observation">{card.observation}</Fact>}
        <Fact label="Date de sortie">{formatDate(card.releaseDate)}</Fact>
        <Fact label="Dernière vérification">{formatDate(card.lastVerifiedAt)}</Fact>
        <Fact label="Vérifiée par">
          {card.verifiedBy.workerModel ?? UNDOCUMENTED}
          {card.verifiedBy.auditorModel && (
            <span className="block text-xs text-ink-muted">
              Contre-audit : {card.verifiedBy.auditorModel}
            </span>
          )}
        </Fact>
        <Fact label="Efforts acceptés">
          <span className="font-mono text-[13px]">{card.effortsSupported.join(', ') || UNDOCUMENTED}</span>
          {engine && (
            <span className="block text-xs text-ink-muted">
              Défaut : <span className="font-mono">{engine.defaultEffort}</span>
            </span>
          )}
        </Fact>
      </dl>
      <Block title="Accès">
        <Access card={card} />
      </Block>
      <Block title="Notes par rôle">
        {card.roleScores ? (
          <ul className="grid items-start gap-3 lg:grid-cols-2">
            {ROLE_COLUMNS.map((role) => {
              const entry = card.roleScores![role.id];
              const { score, justification } = entry;
              const effort = card.recommendedEffortByRole[role.id];
              return (
                <li
                  key={role.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border border-border-subtle bg-surface p-3"
                >
                  <ScoreCell value={score} flags={{ unmeasured: entry.unmeasured }} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      {role.fullLabel}
                      {effort && <span className="font-normal text-ink-muted"> · effort {effort}</span>}
                    </p>
                    <ScoreTags role={role.id} entry={entry} />
                    <p className="mt-0.5 text-[13px] leading-normal sm:leading-relaxed text-ink-secondary">{justification}</p>
                  </div>
                  {scoreDetails && (
                    <ScoreDetail
                      role={role.id}
                      roleLabel={role.fullLabel}
                      detail={scoreDetails.roles[role.id]}
                      tests={scoreDetails.tests}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <Undocumented />
        )}
      </Block>
      <div className="grid gap-4 lg:grid-cols-2">
        <Block title="Variantes">
          {card.variants && card.variants.length > 0 ? (
            <div className="space-y-3">
              {card.variants.map((v) => (
                <div key={v.id}>
                  <p className="mb-1 text-sm font-semibold text-ink">{v.label}</p>
                  <Claims items={v.differences.map((d) => ({ text: d.claim, sourceUrl: d.sourceUrl }))} />
                </div>
              ))}
            </div>
          ) : (
            <Undocumented />
          )}
        </Block>
        {engine && engine.uncertainFields.length > 0 && (
          <Block title="Points restés incertains">
            <ul className="list-disc space-y-1 pl-5 text-sm text-warning-text">
              {engine.uncertainFields.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </Block>
        )}
      </div>
    </>
  );
}

const EVIDENCE_STYLES = {
  independent: 'border-info/60 bg-info/[0.05]',
  vendor: 'border-warning/60 bg-warning/[0.05]',
  field: 'border-evidence-field/60 bg-evidence-field/[0.06]',
};

function Evidence({
  kind,
  title,
  hint,
  children,
}: {
  kind: keyof typeof EVIDENCE_STYLES;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className={`min-w-0 rounded-r-lg border-l-4 px-3 py-3 sm:px-4 ${EVIDENCE_STYLES[kind]}`}>
      <h4 className="text-[15px] font-semibold text-ink">{title}</h4>
      <p className="mb-3 text-[13px] text-ink-muted">{hint}</p>
      {children}
    </div>
  );
}

function Benchmarks({ items }: { items: ModelCard['benchmarks']['independent'] }) {
  if (items.length === 0) return <Undocumented />;
  return (
    <ul className="divide-y divide-border-subtle">
      {items.map((b, i) => (
        <li
          key={i}
          className="grid grid-cols-1 gap-x-4 gap-y-0.5 py-1.5 sm:py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"
        >
          <div className="min-w-0">
            <p className="text-[13px] text-ink-secondary">{b.metric}</p>
            <p className="text-base font-semibold tabular-nums text-ink">{b.score}</p>
          </div>
          <div className="min-w-0 text-[13px] leading-normal sm:leading-relaxed text-ink-secondary">
            {b.context}
            <p className="text-xs text-ink-muted">
              {b.date ? formatDate(b.date) : 'Date non documentée'} · <Source url={b.sourceUrl} />
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Proofs({ card }: { card: ModelCard }) {
  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Evidence
          kind="independent"
          title={`Mesures indépendantes (${card.benchmarks.independent.length})`}
          hint="Réalisées par un tiers, hors éditeur du modèle."
        >
          <Benchmarks items={card.benchmarks.independent} />
        </Evidence>
        <div className="space-y-4">
          <Block title="Points forts">
            <Claims
              items={card.strengths.map((s) => ({
                tag: TASK_LABELS[s.taskFamily],
                text: s.claim,
                sourceUrl: s.sourceUrl,
              }))}
            />
          </Block>
          <Evidence
            kind="vendor"
            title={`Revendiqué par l’éditeur (${card.benchmarks.vendor.length})`}
            hint="Chiffres publiés par le fournisseur du modèle, à lire comme tels."
          >
            <Benchmarks items={card.benchmarks.vendor} />
          </Evidence>
          <Evidence
            kind="field"
            title={`Notes de terrain (${card.fieldNotes.length})`}
            hint="Témoignages : ni mesure, ni échantillon contrôlé."
          >
            {card.fieldNotes.length === 0 ? (
              <Undocumented />
            ) : (
              <ul className="divide-y divide-border-subtle">
                {card.fieldNotes.map((n, i) => (
                  <li key={i} className="py-2.5 text-sm leading-normal sm:leading-relaxed text-ink-secondary">
                    {n.note}
                    <p className="text-xs text-ink-muted">
                      {n.origin === 'user' ? 'Utilisateur de Takt' : 'Communauté'} ·{' '}
                      {n.date ? formatDate(n.date) : 'Date non documentée'} · <Source url={n.sourceUrl} />
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Evidence>
        </div>
      </div>
    </>
  );
}

function EconomicsAndLimits({ card }: { card: ModelCard }) {
  const { economics: e, contextWindow: ctx, engine } = card;
  return (
    <>
      <Block title="Coût et vitesse constatés">
        <dl className="grid grid-cols-1 gap-2 lg:grid-cols-3">
          <Fact label="Coût réel par tâche">
            {e.realCostPerTask ? (
              <>
                <span className="font-semibold text-ink">{e.realCostPerTask.value}</span>
                <span className="mt-1 block text-[13px] text-ink-secondary">{e.realCostPerTask.context}</span>
                <Source url={e.realCostPerTask.sourceUrl} />
              </>
            ) : (
              UNDOCUMENTED
            )}
          </Fact>
          <Fact label="Vitesse">
            {e.speedTokPerSec ? (
              <>
                <span className="font-semibold text-ink">
                  {String(e.speedTokPerSec.value).replace('.', ',')} tokens/s
                </span>
                <span className="mt-1 block text-[13px] text-ink-secondary">{e.speedTokPerSec.context}</span>
                <Source url={e.speedTokPerSec.sourceUrl} />
              </>
            ) : (
              UNDOCUMENTED
            )}
          </Fact>
          <Fact label="Verbosité">
            {e.verbosityNote ? (
              <>
                <span className="block text-[13px] text-ink-secondary">{e.verbosityNote.claim}</span>
                <Source url={e.verbosityNote.sourceUrl} />
              </>
            ) : (
              UNDOCUMENTED
            )}
          </Fact>
        </dl>
      </Block>
      <Block title="Fenêtre de contexte">
        <dl className="grid grid-cols-1 gap-2 lg:grid-cols-3">
          <Fact label="Seuil fiable">
            {ctx.reliableThreshold.label}
            <span className="block">
              <Source url={ctx.reliableThreshold.sourceUrl} />
            </span>
          </Fact>
          <Fact label="Annoncée">
            {ctx.advertised.label}
            <span className="block">
              <Source url={ctx.advertised.sourceUrl} />
            </span>
          </Fact>
          <Fact label="Dégradation en contexte long">
            {ctx.rotBehavior ? (
              <>
                <span className="block text-[13px] text-ink-secondary">{ctx.rotBehavior.claim}</span>
                <Source url={ctx.rotBehavior.sourceUrl} />
              </>
            ) : (
              UNDOCUMENTED
            )}
          </Fact>
        </dl>
      </Block>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Block title="Prix facial (API, par million de tokens)">
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Fact label="Entrée">{formatUsd(e.apiInputPerM)}</Fact>
              <Fact label="Sortie">{formatUsd(e.apiOutputPerM)}</Fact>
              <Fact label="Lecture du cache">{formatUsd(e.apiCacheReadPerM)}</Fact>
            </dl>
            <p className="mt-1.5">
              <Source url={e.priceSourceUrl} />
            </p>
          </Block>
          <Block title="Falaises tarifaires">
            <Claims
              items={card.pricingCliffs.map((c) => ({
                tag: c.thresholdTokensK === null ? null : `${c.thresholdTokensK}K`,
                text: c.effect,
                sourceUrl: c.sourceUrl,
              }))}
            />
          </Block>
          <Block title="Contraintes d’abonnement et de quota">
            <Claims
              items={card.subscriptionConstraints.map((c) => ({
                tag: SURFACE_LABELS[c.surface],
                text: c.claim,
                sourceUrl: c.sourceUrl,
              }))}
            />
          </Block>
        </div>
        <div className="space-y-4">
          <Block title="Pièges d’effort">
            {engine && engine.avoidEfforts.length > 0 && (
              <ul className="mb-2 space-y-1.5">
                {engine.avoidEfforts.map((a) => (
                  <li
                    key={a.effort}
                    className="rounded-r border-l-2 border-danger bg-danger/10 px-3 py-2 text-[13px] text-danger-text"
                  >
                    <strong>
                      Éviter <span className="font-mono">{a.effort}</span> :
                    </strong>{' '}
                    {a.reason}
                  </li>
                ))}
              </ul>
            )}
            <Claims
              items={card.effortPitfalls.map((p) => ({
                tag: [p.effort, EFFORT_PITFALL_LABELS[p.kind]].filter(Boolean).join(' · '),
                text: p.claim,
                sourceUrl: p.sourceUrl,
              }))}
            />
          </Block>
          <Block title="Limites du modèle">
            <Claims
              items={card.intrinsicLimits.map((l) => ({
                tag: LIMIT_LABELS[l.category],
                text: l.claim,
                sourceUrl: l.sourceUrl,
              }))}
            />
          </Block>
        </div>
      </div>
      {engine && engine.pitfalls.length > 0 && (
        <Block title="Pièges opérationnels (repris par le Configurateur)">
          <ul className="grid gap-3 lg:grid-cols-2">
            {engine.pitfalls.map((p) => (
              <li key={p.id} className="rounded-lg border border-border-subtle bg-surface p-3 text-sm">
                <p className="font-semibold text-ink">
                  {p.summary}{' '}
                  <span className="font-normal text-ink-muted">
                    · {SEVERITY_LABELS[p.severity]}
                    {p.issueRef && (
                      <>
                        {' · '}
                        <IssueRefLinks issueRef={p.issueRef} />
                      </>
                    )}
                  </span>
                </p>
                <p className="mt-1 text-[13px] text-ink-secondary">{p.impact}</p>
                <p className="mt-1 text-[13px] text-ink-strong">
                  <strong>À faire : </strong>
                  {p.rule}
                </p>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}

function Bugs({ card }: { card: ModelCard }) {
  if (card.harnessBugs.length === 0) return <Undocumented />;
  const bugs = sortBugs(card.harnessBugs);
  const cell = 'max-md:block max-md:py-1 md:border-b md:border-border-subtle md:px-3 md:py-3 md:align-top';
  const label = (text: string) => <span className="mr-1 text-xs text-ink-muted md:hidden">{text} :</span>;
  // Sous `md`, chaque ligne devient un bloc ; les rôles ARIA conservent alors la sémantique du tableau.
  return (
    <table
      role="table"
      aria-label="Bugs harnais × modèle"
      className="w-full text-left text-[13px] max-md:block"
    >
      <thead role="rowgroup" className="max-md:sr-only">
        <tr role="row" className="text-xs text-ink-muted">
          {['État', 'Issue', 'Symptôme', 'Contournement', 'Vérifié le'].map((h) => (
            <th
              key={h}
              role="columnheader"
              scope="col"
              className="border-b border-border px-3 py-2 font-semibold"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="max-md:block max-md:space-y-3">
        {bugs.map((bug) => {
          const status = BUG_STATUS[bug.status];
          const harness = CARD_HARNESS[bug.harness];
          return (
            <tr
              key={bug.id}
              role="row"
              className="max-md:block max-md:rounded-lg max-md:border max-md:border-border-subtle max-md:bg-surface max-md:p-3"
            >
              <td role="cell" className={cell}>
                <span
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap font-semibold ${status.text}`}
                >
                  <span className={`h-2 w-2 rounded-full ${status.dot}`} aria-hidden="true" />
                  {status.label}
                </span>
                <span className="text-ink-secondary max-md:ml-2 md:block">{BUG_SEVERITY[bug.severity]}</span>
              </td>
              <td role="cell" className={cell}>
                <span className="md:whitespace-nowrap">
                  <ExtLink href={bug.url}>
                    {bug.repo.split('/')[1]}#{bug.issueNumber}
                  </ExtLink>
                </span>
                <span className="mt-1 block">
                  {harness ? <HarnessTag harness={harness} label={harness} /> : 'API directe'}
                </span>
              </td>
              <td role="cell" className={`leading-normal sm:leading-relaxed text-ink-secondary ${cell}`}>
                {label('Symptôme')}
                {bug.symptom}
              </td>
              <td role="cell" className={`leading-normal sm:leading-relaxed text-ink-strong ${cell}`}>
                {label('Contournement')}
                {bug.workaround}
              </td>
              <td role="cell" className={`tabular-nums text-ink-secondary md:whitespace-nowrap ${cell}`}>
                {label('Vérifié le')}
                {formatDate(bug.lastCheckedAt)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function InjectableRule({ rule }: { rule: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return undefined;
    const timer = window.setTimeout(() => setState('idle'), 2500);
    return () => window.clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(rule);
      setState('copied');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-action/35 bg-action-surface/50 p-3">
      <p className="min-w-0 flex-1 basis-60 font-mono text-[13px] leading-normal sm:leading-relaxed text-ink [overflow-wrap:anywhere]">
        {rule}
      </p>
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-action/50 bg-surface px-3 py-1.5 text-[13px] font-medium text-ink transition hover:border-action"
      >
        {state === 'copied' ? (
          <Check className="h-3.5 w-3.5 text-action-text" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span aria-live="polite">
          {state === 'copied'
            ? 'Copié'
            : state === 'failed'
              ? 'Copie refusée, sélectionnez le texte'
              : 'Copier la règle'}
        </span>
      </button>
    </div>
  );
}

function RuleAndSources({ card }: { card: ModelCard }) {
  const types = Object.keys(SOURCE_LABELS) as (keyof typeof SOURCE_LABELS)[];
  return (
    <>
      <Block title="Règle injectée dans le .md">
        {card.injectableRule ? <InjectableRule rule={card.injectableRule} /> : <Undocumented />}
      </Block>
      <Block title={`Sources (${card.sources.length})`}>
        {card.sources.length === 0 ? (
          <Undocumented />
        ) : (
          <div className="gap-6 space-y-4 lg:columns-2">
            {types
              .map((type) => ({ type, items: card.sources.filter((s) => s.type === type) }))
              .filter((g) => g.items.length > 0)
              .map(({ type, items }) => (
                <div key={type}>
                  <h5 className="mb-1 break-after-avoid text-[13px] font-semibold text-ink-muted">
                    {SOURCE_LABELS[type]}
                  </h5>
                  <ul className="space-y-1.5 text-sm">
                    {items.map((s) => (
                      <li key={s.url} className="break-inside-avoid">
                        <ExtLink href={s.url}>{s.title}</ExtLink>{' '}
                        <span className="text-xs text-ink-muted">
                          {host(s.url)}, consulté le {formatDate(s.accessedAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        )}
      </Block>
    </>
  );
}

export function DossierLink({ id, hasDossier }: { id: string; hasDossier?: boolean }) {
  const dossier = getModelDossierMeta(id);
  if (!(hasDossier ?? dossier !== undefined)) return null;
  return (
    <a
      href={dossierHref(id)}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-action/55 bg-action-surface px-3 py-1.5 text-[13px] font-semibold text-action-text-strong transition hover:border-action hover:bg-action hover:text-action-ink"
    >
      <BookOpen className="size-4 shrink-0" aria-hidden="true" />
      Lire le dossier de fond
      {dossier && <span className="max-sm:sr-only"> · {formatDate(dossier.researchedAt, 'short')}</span>}
    </a>
  );
}

const details = [
  { id: 'notes', title: 'Identité, accès et notes', Body: Identity },
  { id: 'mesures', title: 'Points forts et mesures', Body: Proofs },
  { id: 'couts', title: 'Économie réelle, contraintes et limites', Body: EconomicsAndLimits },
  { id: 'bugs', title: 'Bugs harnais × modèle', Body: Bugs },
  { id: 'sources', title: 'Règle injectable et sources', Body: RuleAndSources },
] as const;

export function ModelCardBody({
  card,
  scoreDetails,
}: {
  card: ModelCard;
  scoreDetails?: ModelScoreDetails | null;
}) {
  return (
    <CardTabs modelId={card.id} bugCount={card.harnessBugs.length}>
      {(tab) => (
        <>
          {(tab === 'essentiel' || tab === 'tout') && <Essential card={card} full={tab === 'tout'} />}
          {details.map(
            ({ id, title, Body }) =>
              (tab === id || tab === 'tout') && (
                <Section key={id} title={title}>
                  <Body card={card} scoreDetails={scoreDetails} />
                </Section>
              ),
          )}
        </>
      )}
    </CardTabs>
  );
}
