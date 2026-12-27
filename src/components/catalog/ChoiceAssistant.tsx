import { useMemo } from 'react';
import { Check, GitCompareArrows, Plus, ShieldCheck } from 'lucide-react';
import { cardHref } from '../../cardLink';
import { getCardMeta } from '../../data/cards';
import { MODELS, governanceData } from '../../data/ssot';
import {
  getRecommendedEffort,
  handlesMassiveContext,
  isUnmeasured,
  rankAuditorsForProducer,
  rankModelsForRole,
  selectMassiveContextJoker,
} from '../../engine/ranking';
import type { HarnessId, ModelSpec, RoleId } from '../../types/schema';
import { backlogEntryId } from './BacklogSection';
import { UNDOCUMENTED } from './format';
import { HARNESS_META, ROLE_BY_ID, ROLE_COLUMNS } from './roles';
import { ScoreCell, ScoreText } from './ScoreCell';

interface ChoiceAssistantProps {
  id: string;
  selectedTaskRole: RoleId;
  onSelectRole: (role: RoleId) => void;
  /** Limite les propositions aux modèles cochés dans le Configurateur. */
  onlyActiveFromConfig: boolean;
  enabledSet: ReadonlySet<string>;
  onToggleModelInConfig: (modelId: string, harness: HarnessId) => void;
  onQuickCompare: (modelIds: string[]) => void;
}

const getEffortHint = (model: ModelSpec, role: RoleId) =>
  model.recommendedEfforts[role]
    ? getRecommendedEffort(model, role)
    : `${getRecommendedEffort(model, role)} (défaut)`;

/** Assistant « quelle tâche, quel modèle » : même classement que le Configurateur. */
export function ChoiceAssistant({
  id,
  selectedTaskRole,
  onSelectRole,
  onlyActiveFromConfig,
  enabledSet,
  onToggleModelInConfig,
  onQuickCompare,
}: ChoiceAssistantProps) {
  const guidePool = useMemo(
    () => (onlyActiveFromConfig ? MODELS.filter((m) => enabledSet.has(m.id)) : MODELS),
    [onlyActiveFromConfig, enabledSet],
  );
  const activeTaskMeta = ROLE_BY_ID.get(selectedTaskRole)!;

  const taskRecommendations = useMemo(() => {
    const ranked = rankModelsForRole(selectedTaskRole, guidePool);
    const primary = ranked[0] ?? null;
    const secondary = ranked[1] ?? null;
    const fallbacks = ranked.slice(2, 4);

    // Même règle que le Configurateur (computeCrossReviewMatrix) : auditeur d'un autre harnais ET
    // d'un autre fournisseur que le producteur, score auditeur minimal, puis `rankAuditorsForProducer`.
    let suggestedAuditor: ModelSpec | null = null;
    if (primary && selectedTaskRole !== 'auditor') {
      const producerProviders = new Set(
        guidePool.filter((m) => m.harness === primary.harness).map((m) => m.provider),
      );
      const candidates = guidePool.filter(
        (m) =>
          m.harness !== primary.harness &&
          !producerProviders.has(m.provider) &&
          m.scores.auditor >= governanceData.rolePreferences.minAuditorScore,
      );
      suggestedAuditor = rankAuditorsForProducer(primary.harness, candidates)[0] ?? null;
    }

    const massiveJoker =
      selectedTaskRole === 'joker' && primary && !handlesMassiveContext(primary)
        ? selectMassiveContextJoker(guidePool)
        : null;

    return { primary, secondary, fallbacks, suggestedAuditor, massiveJoker };
  }, [guidePool, selectedTaskRole]);

  return (
    <section
      id={id}
      aria-label="Assistant de choix du modèle"
      className="mb-5 rounded-xl border border-border bg-surface/60 p-4"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold text-ink">Quelle tâche souhaitez-vous confier ?</h3>
        <span className="text-sm tabular-nums text-ink-muted">
          {onlyActiveFromConfig
            ? `Parmi votre pile active (${guidePool.length})`
            : `Parmi tout le catalogue (${guidePool.length})`}
        </span>
      </div>

      <div
        className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7"
        role="group"
        aria-label="Rôle à confier"
      >
        {ROLE_COLUMNS.map((role) => {
          const selected = role.id === selectedTaskRole;
          return (
            <button
              key={role.id}
              type="button"
              onClick={() => onSelectRole(role.id)}
              aria-pressed={selected}
              className={`flex flex-col justify-start rounded-lg border px-3 py-2.5 text-left transition ${
                selected
                  ? 'border-action bg-action-surface'
                  : 'border-border bg-bg hover:border-border-strong'
              }`}
            >
              <span className="block text-sm font-semibold text-ink">{role.shortHeader}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-ink-secondary">{role.hint}</span>
            </button>
          );
        })}
      </div>

      <p className="mt-4 max-w-[110ch] text-sm leading-relaxed text-ink-secondary">
        <strong className="text-ink">{activeTaskMeta.fullLabel} : </strong>
        {activeTaskMeta.description}{' '}
        <span className="text-ink-muted">Cas typiques : {activeTaskMeta.typicalTasks}.</span>
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {[
          { rank: 1, label: 'Recommandé', model: taskRecommendations.primary, span: 'lg:col-span-5' },
          { rank: 2, label: 'Alternative', model: taskRecommendations.secondary, span: 'lg:col-span-4' },
        ].map((slot) => {
          const m = slot.model;
          const isPrimary = slot.rank === 1;
          return (
            <article
              key={slot.rank}
              className={`flex flex-col gap-3 rounded-lg border p-4 ${slot.span} ${
                isPrimary ? 'border-border-strong bg-surface-active' : 'border-border bg-bg'
              }`}
            >
              {m ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink-secondary">
                        {slot.label}
                      </p>
                      <h4
                        className={`font-mono font-bold text-ink [overflow-wrap:anywhere] ${
                          isPrimary ? 'text-xl' : 'text-lg'
                        }`}
                      >
                        {m.id}
                      </h4>
                    </div>
                    <span className="flex shrink-0 items-center gap-1.5 text-[13px] tabular-nums text-ink-muted">
                      <ScoreCell value={m.scores[selectedTaskRole]} flags={m.scoreFlags?.[selectedTaskRole]} />
                      {!isUnmeasured(m, selectedTaskRole) && '/5'}
                    </span>
                  </div>

                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                    <dt className="text-ink-muted">Outil</dt>
                    <dd className="text-ink">
                      {HARNESS_META.get(m.harness)?.name ?? m.harness}
                      <span className="block text-[13px] text-ink-muted">
                        {HARNESS_META.get(m.harness)?.subscriptionLabel}
                      </span>
                    </dd>
                    <dt className="text-ink-muted">Effort</dt>
                    <dd className="text-ink">{getEffortHint(m, selectedTaskRole)}</dd>
                    <dt className="text-ink-muted">Contexte fiable</dt>
                    <dd className="text-ink tabular-nums">
                      {m.reliableContextK !== null ? `≤ ${m.reliableContextK}K` : UNDOCUMENTED}
                      {m.pricingCliffK && (
                        <span className="text-danger-text"> · surcoût au-delà de {m.pricingCliffK}K</span>
                      )}
                    </dd>
                  </dl>

                  <p className="text-sm leading-relaxed text-ink-secondary">{m.rationale}</p>
                  <p className="text-[13px] leading-relaxed text-ink-secondary">
                    <strong className="text-warning-text">Garde-fou : </strong>
                    {m.compactLimit}
                  </p>

                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onToggleModelInConfig(m.id, m.harness)}
                      aria-pressed={enabledSet.has(m.id)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${
                        enabledSet.has(m.id)
                          ? 'border-action/50 bg-action-surface text-action-text-strong hover:border-action'
                          : 'border-action bg-action text-action-ink hover:bg-action-hover'
                      }`}
                    >
                      {enabledSet.has(m.id) ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      )}
                      {enabledSet.has(m.id) ? 'Dans ma pile' : 'Ajouter à ma pile'}
                    </button>
                    <a
                      href={getCardMeta(m.id) ? cardHref(m.id) : `#${backlogEntryId(m.id)}`}
                      className="inline-flex min-h-9 items-center rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm font-medium text-ink transition hover:border-ink-muted"
                    >
                      Fiche et pièges
                    </a>
                  </div>
                </>
              ) : (
                <p className="text-sm text-ink-muted">Aucun modèle disponible dans le filtre actuel.</p>
              )}
            </article>
          );
        })}

        <div className="flex flex-col gap-4 rounded-lg border border-border bg-bg p-4 lg:col-span-3">
          <div>
            <h4 className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
              <ShieldCheck className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
              {selectedTaskRole === 'auditor' ? 'Règle de revue croisée' : 'Qui relit ?'}
            </h4>
            {selectedTaskRole === 'auditor' ? (
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                Toujours lancer l’auditeur sur un <strong>harnais distinct du worker auteur</strong>, en
                session vierge lecture seule sur le <code className="font-mono">git diff</code> brut (0
                résumé narratif).
              </p>
            ) : taskRecommendations.suggestedAuditor && taskRecommendations.primary ? (
              <div className="mt-2 space-y-1.5 text-sm text-ink-secondary">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-ink [overflow-wrap:anywhere]">
                    {taskRecommendations.suggestedAuditor.id}
                  </span>
                  <ScoreCell
                    value={taskRecommendations.suggestedAuditor.scores.auditor}
                    flags={taskRecommendations.suggestedAuditor.scoreFlags?.auditor}
                  />
                </div>
                <p>
                  Harnais {taskRecommendations.suggestedAuditor.harness}, différent de l’auteur (
                  {taskRecommendations.primary.harness}).
                </p>
                <p>Effort : {getEffortHint(taskRecommendations.suggestedAuditor, 'auditor')}</p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-warning-text">
                Activez au moins 2 harnais distincts pour obtenir une paire de revue croisée indépendante.
              </p>
            )}
          </div>

          {taskRecommendations.massiveJoker && (
            <div className="border-t border-border-subtle pt-3 text-sm">
              <h4 className="font-semibold text-ink">Au-delà de 250K de contexte</h4>
              <p className="mt-1 flex justify-between gap-2 text-ink-secondary">
                <span className="font-mono text-[13px] [overflow-wrap:anywhere]">
                  {taskRecommendations.massiveJoker.id}
                </span>
                <span className="shrink-0 tabular-nums text-ink-muted">
                  <ScoreText
                    value={taskRecommendations.massiveJoker.scores.joker}
                    flags={taskRecommendations.massiveJoker.scoreFlags?.joker}
                  />
                </span>
              </p>
            </div>
          )}

          {taskRecommendations.fallbacks.length > 0 && (
            <div className="border-t border-border-subtle pt-3 text-sm">
              <h4 className="font-semibold text-ink">Autres options</h4>
              <ul className="mt-1 space-y-1 text-ink-secondary">
                {taskRecommendations.fallbacks.map((f) => (
                  <li key={f.id} className="flex justify-between gap-2">
                    <span className="font-mono text-[13px] [overflow-wrap:anywhere]">{f.id}</span>
                    <span className="shrink-0 tabular-nums text-ink-muted">
                      <ScoreText value={f.scores[selectedTaskRole]} flags={f.scoreFlags?.[selectedTaskRole]} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {taskRecommendations.primary && taskRecommendations.secondary && (
            <button
              type="button"
              onClick={() =>
                onQuickCompare([
                  taskRecommendations.primary!.id,
                  taskRecommendations.secondary!.id,
                  ...(taskRecommendations.fallbacks[0] ? [taskRecommendations.fallbacks[0].id] : []),
                ])
              }
              className="mt-auto inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface-active px-3 py-1.5 text-sm font-medium text-ink transition hover:border-ink-muted"
            >
              <GitCompareArrows className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
              Comparer le Top {taskRecommendations.fallbacks[0] ? 3 : 2}
            </button>
          )}
        </div>
      </div>

      {taskRecommendations.primary &&
        taskRecommendations.secondary &&
        !isUnmeasured(taskRecommendations.primary, selectedTaskRole) &&
        !isUnmeasured(taskRecommendations.secondary, selectedTaskRole) &&
        taskRecommendations.primary.scores[selectedTaskRole] ===
          taskRecommendations.secondary.scores[selectedTaskRole] && (
          <p className="mt-3 text-[13px] text-ink-muted">
            À note égale, l’ordre suit les critères propres au rôle, puis les préférences du Rapport 02 et le
            statut du modèle.
          </p>
        )}
    </section>
  );
}
