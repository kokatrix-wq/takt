import { useEffect, useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, GitCompareArrows, Minus, Plus, ShieldCheck, Trophy, X } from 'lucide-react';
import { cardHref } from '../../cardLink';
import { getCardMeta, loadCard } from '../../data/cards';
import { bestMeasuredScore, getRecommendedEffort, isUnmeasured } from '../../engine/ranking';
import type { ModelCard } from '../../types/model-card.schema';
import type { HarnessId, ModelSpec } from '../../types/schema';
import { IssueRefLinks } from '../IssueRefLinks';
import { useModalDialog } from '../useModalDialog';
import { UNDOCUMENTED, formatUsd } from './format';
import { ContextSummary, HarnessTag, OpenBugsBadge, StatusBadge, VerifiedBadge, modelName } from './ModelBadges';
import { CAPABILITY_BADGES, ROLE_COLUMNS } from './roles';
import { ScoreCell } from './ScoreCell';

type CardState = ModelCard | 'loading' | 'error' | 'none';

/** Fiches complètes des modèles comparés, chargées à l'ouverture du comparateur. */
function useCards(models: ModelSpec[]): Record<string, CardState> {
  const [loaded, setLoaded] = useState<Record<string, ModelCard | 'error'>>({});
  const ids = models.map((m) => m.id).join('|');
  useEffect(() => {
    let active = true;
    for (const id of ids.split('|').filter((x) => getCardMeta(x))) {
      const store = (state: ModelCard | 'error') => {
        if (active) setLoaded((prev) => ({ ...prev, [id]: state }));
      };
      loadCard(id).then(store, () => store('error'));
    }
    return () => {
      active = false;
    };
  }, [ids]);
  return Object.fromEntries(
    models.map((m) => [m.id, getCardMeta(m.id) ? (loaded[m.id] ?? 'loading') : 'none']),
  );
}

interface CardRowProps {
  label: string;
  models: ModelSpec[];
  cards: Record<string, CardState>;
  children: (card: ModelCard) => ReactNode;
}

/** Ligne du comparateur lue dans les fiches complètes. */
function CardRow({ label, models, cards, children }: CardRowProps) {
  return (
    <tr>
      <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">{label}</td>
      {models.map((m) => {
        const card = cards[m.id];
        return (
          <td key={m.id} className="px-3 py-3 align-top text-[13px] tabular-nums text-ink-strong">
            {card === undefined || card === 'loading' ? (
              <span className="text-ink-muted">Chargement…</span>
            ) : card === 'error' ? (
              <span className="text-danger-text">Fiche non chargée</span>
            ) : card === 'none' ? (
              UNDOCUMENTED
            ) : (
              children(card)
            )}
          </td>
        );
      })}
    </tr>
  );
}

interface ModelCompareModalProps {
  models: ModelSpec[];
  enabledSet: ReadonlySet<string>;
  onClose: () => void;
  onRemoveModel: (modelId: string) => void;
  onToggleInConfig: (modelId: string, harness: HarnessId) => void;
}

export function ModelCompareModal({
  models,
  enabledSet,
  onClose,
  onRemoveModel,
  onToggleInConfig,
}: ModelCompareModalProps) {
  const dialogRef = useModalDialog(onClose, {
    fallbackFocus: () => document.querySelector<HTMLElement>('[data-compare-dock]'),
  });
  const titleId = useId();

  const cards = useCards(models);
  const documentedContexts = models.flatMap((m) => m.reliableContextK ?? []);
  const bestContext = documentedContexts.length >= 2 ? Math.max(...documentedContexts) : null;
  const distinctHarnesses = new Set(models.map((m) => m.harness));
  const crossReviewValid = distinctHarnesses.size >= 2;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-xs sm:p-6"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl shadow-black/80"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-surface-active px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface">
              <GitCompareArrows className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
            </div>
            <div>
              <h3 id={titleId} className="text-base font-semibold text-ink">
                Comparateur côte à côte ({models.length} modèles)
              </h3>
              <p className="text-[13px] text-ink-muted">
                Les meilleures notes de chaque rôle sont mises en avant.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] font-medium ${
                crossReviewValid
                  ? 'border-border-strong bg-surface text-ink-strong'
                  : 'border-warning/40 bg-warning/12 text-warning-text'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {crossReviewValid
                ? `${distinctHarnesses.size} harnais distincts · Revue croisée valide`
                : 'Même harnais · Revue croisée biaisée'}
            </span>
            <button
              type="button"
              onClick={onClose}
              data-autofocus=""
              className="rounded-lg border border-border bg-surface p-1.5 text-ink-muted transition hover:border-border-strong hover:text-ink"
              aria-label="Fermer le comparateur"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Modal Body — Independent Scroll */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr>
                  <th className="w-44 border-b border-border pb-3 pr-4 align-bottom text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Critère
                  </th>
                  {models.map((m) => {
                    const isInConfig = enabledSet.has(m.id);
                    return (
                      <th
                        key={m.id}
                        className="border-b border-border px-3 pb-3 align-top"
                      >
                        <div className="rounded-xl bg-bg p-3">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-bold text-ink">{modelName(m)}</span>
                            {models.length > 2 && (
                              <button
                                type="button"
                                onClick={() => onRemoveModel(m.id)}
                                className="rounded p-0.5 text-ink-muted hover:bg-white/10 hover:text-ink"
                                title={`Retirer ${m.id}`}
                                aria-label={`Retirer ${m.id} de la comparaison`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <HarnessTag harness={m.harness} />
                            <span className="text-xs font-normal text-ink-muted">
                              {m.provider}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleInConfig(m.id, m.harness)}
                            className={`mt-2.5 inline-flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[13px] font-medium transition ${
                              isInConfig
                                ? 'border-action/45 bg-action-surface text-action-text-strong hover:bg-action-surface/70'
                                : 'border-border bg-surface text-ink-secondary hover:border-action/45 hover:text-ink'
                            }`}
                          >
                            {isInConfig ? (
                              <>
                                <Check className="h-3 w-3 text-action" aria-hidden="true" />
                                Actif dans Configurateur
                              </>
                            ) : (
                              <>
                                <Plus className="h-3 w-3" />
                                Activer dans Configurateur
                              </>
                            )}
                          </button>
                          {getCardMeta(m.id) && (
                            <a
                              href={cardHref(m.id)}
                              onClick={onClose}
                              className="mt-2 block rounded text-center text-[13px] font-medium text-action-text underline underline-offset-2 hover:text-action-text-strong"
                            >
                              Ouvrir la fiche
                            </a>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-border-subtle">
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">Suivi</td>
                  {models.map((m) => {
                    const meta = getCardMeta(m.id);
                    return (
                      <td key={m.id} className="px-3 py-3 align-top">
                        {meta ? (
                          <div className="flex flex-col items-start gap-1.5">
                            <StatusBadge meta={meta} />
                            <VerifiedBadge date={meta.lastVerifiedAt} />
                            <OpenBugsBadge count={meta.openBugs} />
                          </div>
                        ) : (
                          <span className="text-[13px] text-ink-muted">Pas encore documenté, sans suivi</span>
                        )}
                      </td>
                    );
                  })}
                </tr>

                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">Contexte fiable</td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top">
                      <ContextSummary model={m} />
                      {bestContext !== null && m.reliableContextK === bestContext && (
                        <span className="mt-1.5 inline-flex items-center gap-1 rounded border border-border-strong bg-surface-active px-1.5 py-0.5 text-xs font-semibold text-ink">
                          <Trophy className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
                          Plus haut seuil documenté
                        </span>
                      )}
                    </td>
                  ))}
                </tr>

                <CardRow label="Prix API (entrée / sortie)" models={models} cards={cards}>
                  {({ economics: e }) =>
                    e.apiInputPerM === null && e.apiOutputPerM === null
                      ? UNDOCUMENTED
                      : `${formatUsd(e.apiInputPerM)} / ${formatUsd(e.apiOutputPerM)} par million de tokens`
                  }
                </CardRow>
                <CardRow label="Coût réel par tâche" models={models} cards={cards}>
                  {({ economics: { realCostPerTask: cost } }) =>
                    cost ? (
                      <>
                        {cost.value}
                        <span className="mt-0.5 block text-xs text-ink-muted">{cost.context}</span>
                      </>
                    ) : (
                      UNDOCUMENTED
                    )
                  }
                </CardRow>
                <CardRow label="Vitesse" models={models} cards={cards}>
                  {({ economics: { speedTokPerSec: speed } }) =>
                    speed ? (
                      <>
                        {String(speed.value).replace('.', ',')} tokens/s
                        <span className="mt-0.5 block text-xs text-ink-muted">{speed.context}</span>
                      </>
                    ) : (
                      UNDOCUMENTED
                    )
                  }
                </CardRow>

                {/* 7 Role Scores with Winner Highlight */}
                {ROLE_COLUMNS.map((role) => {
                  const bestScore = bestMeasuredScore(models, role.id);
                  return (
                    <tr key={role.id}>
                      <td className="py-2.5 pr-4 align-middle">
                        <div className="font-medium text-ink">{role.fullLabel}</div>
                        <div className="text-xs text-ink-muted">{role.badge}</div>
                      </td>
                      {models.map((m) => {
                        const score = m.scores[role.id];
                        const isWinner = !isUnmeasured(m, role.id) && score === bestScore && bestScore >= 4;
                        return (
                          <td key={m.id} className="px-3 py-2.5 align-middle">
                            <div
                              className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 ${
                                isWinner
                                  ? 'border-l-2 border-ink-strong bg-surface-active'
                                  : 'bg-bg'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <ScoreCell value={score} flags={m.scoreFlags?.[role.id]} />
                                <span className="font-mono text-xs text-ink-muted">
                                  {getRecommendedEffort(m, role.id)}
                                </span>
                              </div>
                              {isWinner && (
                                <span className="inline-flex items-center gap-1 rounded border border-border-strong bg-surface px-1.5 py-0.5 text-xs font-semibold text-ink">
                                  <Trophy className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
                                  Top
                                </span>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}

                {/* Capabilities */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">
                    Capacités clés
                  </td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top">
                      <ul className="space-y-1.5">
                        {CAPABILITY_BADGES.map((cap) => {
                          const has = m.capabilities[cap.key];
                          return (
                            <li
                              key={cap.key}
                              className={`flex items-center gap-1.5 text-[13px] ${
                                has ? 'text-ink' : 'text-ink-muted'
                              }`}
                            >
                              {has ? (
                                <Check className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
                              ) : (
                                <Minus className="h-3.5 w-3.5 shrink-0 opacity-45" />
                              )}
                              <span>{cap.label}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </td>
                  ))}
                </tr>

                {/* Efforts */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">
                    Efforts &amp; interdits
                  </td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top text-xs">
                      <div className="font-mono text-ink-secondary">{m.supportedEfforts.join(', ')}</div>
                      <div className="mt-1 text-ink">Défaut : <code className="font-mono">{m.defaultEffort}</code></div>
                      {m.avoidEfforts.length > 0 && (
                        <div className="mt-1.5 space-y-1">
                          {m.avoidEfforts.map((av) => (
                            <div
                              key={av.effort}
                              className="rounded border-l-2 border-danger bg-danger/10 px-2 py-1 font-sans text-xs text-danger-text"
                            >
                              <strong>Éviter <code className="font-mono">{av.effort}</code> :</strong> {av.reason}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  ))}
                </tr>

                {/* Compact Rule & Pitfalls */}
                <tr>
                  <td className="py-3 pr-4 align-top font-semibold text-ink-secondary">
                    Garde-fou &amp; pièges
                  </td>
                  {models.map((m) => (
                    <td key={m.id} className="px-3 py-3 align-top text-[13px]">
                      <div className="rounded-lg border-l-2 border-border-strong bg-bg p-2.5 text-xs text-ink-strong">
                        {m.compactLimit}
                      </div>
                      {m.pitfalls.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {m.pitfalls.map((p) => (
                            <div
                              key={p.id}
                              className="rounded-lg border border-danger/25 bg-danger/[0.07] p-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-1 font-semibold text-danger-text">
                                <span>{p.summary}</span>
                                {p.issueRef && (
                                  <span className="font-mono text-xs">
                                    <IssueRefLinks issueRef={p.issueRef} />
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-ink-secondary">{p.rule}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
