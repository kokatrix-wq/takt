import { Fragment } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  Zap,
} from 'lucide-react';
import { hasChantierLeads, toolTexts } from '../../engine/chantierGuide';
import { MAX_DONE_CHECKS_CMD_LENGTH, sanitizeDoneChecksCmd } from '../../engine/compiler';
import type { GeneratorConfig, Orchestrator, ProjectScale } from '../../types/schema';
import { asUiText, type UpdateConfig } from './configuratorLogic';

/** Section 04 : taille du chantier, densité, garde-fous et commande de preuves. */
export function GovernanceSection({
  ids,
  config,
  orchestrator,
  projectScale,
  advancedOpen,
  onToggleAdvanced,
  update,
}: {
  ids: {
    scaleTitle: string;
    densityTitle: string;
    advanced: string;
    doneCmd: string;
    doneCmdHint: string;
  };
  config: GeneratorConfig;
  orchestrator: Orchestrator;
  projectScale: ProjectScale;
  advancedOpen: boolean;
  onToggleAdvanced: () => void;
  update: UpdateConfig;
}) {
  const isLarge = projectScale === 'large';
  const tool = toolTexts(orchestrator);
  const doneCmdCheck = sanitizeDoneChecksCmd(config.customDoneChecksCmd);
  const optionValues = [
    config.includeWorktreeIsolation,
    config.includeRetryLadder,
    config.includeCrossReview,
    config.selectiveLimitsOnly,
    config.includeAutoModelsBlock,
    // La sous-option n'existe à l'écran que si la revue est active ; un outil seul l'impose.
    ...(config.includeCrossReview ? [tool !== null || config.requireExplicitReviewApproval] : []),
  ];
  const optionCount = optionValues.length;
  const activeOptionCount = optionValues.filter(Boolean).length;

  const selectProjectScale = (next: ProjectScale) => {
    if (next === projectScale) return;
    update({ projectScale: next });
  };

  return (
    <section className="rounded-xl border border-border bg-surface/60 p-5">
      <div className="mb-3.5">
        <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
          04 · Gouvernance &amp; Contrat
        </span>
        <h2 className="text-lg font-semibold text-ink">Densité, Isolation &amp; Garde-fous</h2>
      </div>

      {/* Taille du chantier */}
      <div className="mb-4" role="group" aria-labelledby={ids.scaleTitle}>
        <h3
          id={ids.scaleTitle}
          className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary"
        >
          Taille du chantier
        </h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={projectScale === 'simple'}
            onClick={() => selectProjectScale('simple')}
            className={`rounded-lg border p-3 text-left transition ${
              projectScale === 'simple'
                ? 'border-action/60 bg-action-surface/80'
                : 'border-border-subtle bg-bg hover:border-border-strong'
            }`}
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <FileText
                className={`h-3.5 w-3.5 shrink-0 ${projectScale === 'simple' ? 'text-action' : 'text-ink-muted'}`}
                aria-hidden="true"
              />
              Chantier simple
            </div>
            <p className="mt-1 text-[13px] text-ink-muted">
              Un Lead, des {tool ? 'sous-agents' : 'workers'}. AGENTS.md court : commandes, limites, preuves.
            </p>
          </button>

          <button
            type="button"
            aria-pressed={projectScale === 'large'}
            onClick={() => selectProjectScale('large')}
            className={`rounded-lg border p-3 text-left transition ${
              projectScale === 'large'
                ? 'border-action/60 bg-action-surface/80'
                : 'border-border-subtle bg-bg hover:border-border-strong'
            }`}
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Layers
                className={`h-3.5 w-3.5 shrink-0 ${projectScale === 'large' ? 'text-action' : 'text-ink-muted'}`}
                aria-hidden="true"
              />
              Gros chantier
            </div>
            <p className="mt-1 text-[13px] text-ink-muted">
              Cadrage validé,{' '}
              {hasChantierLeads(orchestrator) ? 'leads de chantier' : 'chantiers menés l’un après l’autre'},
              boucle de finition et suivi dans la durée.
            </p>
          </button>
        </div>
      </div>

      {/* Densité du guide */}
      <div className="mb-4" role="group" aria-labelledby={ids.densityTitle}>
        <h3
          id={ids.densityTitle}
          className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary"
        >
          Densité du guide
        </h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={config.density === 'token-golf'}
            onClick={() => update({ density: 'token-golf' })}
            className={`rounded-lg border p-3 text-left transition ${
              config.density === 'token-golf'
                ? 'border-action/60 bg-action-surface/80'
                : 'border-border-subtle bg-bg hover:border-border-strong'
            }`}
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <Zap
                className={`h-3.5 w-3.5 shrink-0 ${config.density === 'token-golf' ? 'text-action' : 'text-ink-muted'}`}
                aria-hidden="true"
              />
              Token-Golf (Ultra-compact)
            </div>
            <p className="mt-1 text-[13px] text-ink-muted">
              ~30–55 lignes, fidèle au guide de référence, préserve le budget attentionnel du Lead.
            </p>
          </button>

          <button
            type="button"
            aria-pressed={config.density === 'documented'}
            onClick={() => update({ density: 'documented' })}
            className={`rounded-lg border p-3 text-left transition ${
              config.density === 'documented'
                ? 'border-action/60 bg-action-surface/80'
                : 'border-border-subtle bg-bg hover:border-border-strong'
            }`}
          >
            <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
              <FileText
                className={`h-3.5 w-3.5 shrink-0 ${config.density === 'documented' ? 'text-action' : 'text-ink-muted'}`}
                aria-hidden="true"
              />
              Documenté (Équipe / Lisible)
            </div>
            <p className="mt-1 text-[13px] text-ink-muted">
              Prose structurée, rationales explicites et section dédiée d’adaptation {orchestrator.shortName}.
            </p>
          </button>
        </div>
      </div>

      {/* Garde-fous et options avancées, repliés : l'état reste résumé sur le bouton. */}
      <button
        type="button"
        onClick={onToggleAdvanced}
        aria-expanded={advancedOpen}
        aria-controls={ids.advanced}
        className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-active px-3 py-2.5 text-left transition hover:border-border-strong"
      >
        <span>
          <span className="block text-sm font-semibold text-ink">Options avancées</span>
          <span className="block text-[13px] text-ink-muted">
            Isolation, retry, {tool ? 'relecture' : 'revue croisée'}, commande de preuves
          </span>
        </span>
        <span className="flex items-center gap-2 text-[13px] tabular-nums text-ink-secondary">
          {doneCmdCheck.warnings.length > 0 && (
            <span className="inline-flex items-center gap-1 text-warning-text">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Commande à vérifier
            </span>
          )}
          {activeOptionCount}/{optionCount} actives
          {advancedOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
      </button>

      <div id={ids.advanced} hidden={!advancedOpen} className="mt-3">
      <div className="space-y-2">
        {[
          {
            key: 'includeWorktreeIsolation' as const,
            title: tool ? 'Isolation des écritures parallèles' : 'Isolation worktree stricte (1:1:1:1)',
            desc: tool
              ? asUiText(tool.isolation)
              : '1 worker = 1 worktree = 1 modèle = 1 effort (0 swap en vol) + merge séquentiel.',
          },
          {
            key: 'includeRetryLadder' as const,
            title: 'Échelle de retry (1→même · 2→escalade · 3→humain)',
            desc: `Stoppe les boucles de sur-consommation et force ${tool && isLarge ? 'STATE.md' : 'HANDOFF.md'} au 3e échec.`,
          },
          {
            key: 'includeCrossReview' as const,
            title: tool
              ? 'Relecture par une session neuve'
              : 'Revue croisée multi-harnais (harnais_auditeur ≠ harnais_worker)',
            desc: tool
              ? `${asUiText(tool.review)}, en lecture seule. Même fournisseur que l’auteur : moins indépendante.`
              : `Agent vierge en lecture seule sur Existing worktree (${orchestrator.nativeReview.command}), 0 résumé worker.`,
          },
          {
            key: 'selectiveLimitsOnly' as const,
            title: 'Injection sélective des pièges & limites',
            desc: 'N’inclut que les contraintes des modèles cochés (zéro distracteur sémantique).',
          },
          {
            key: 'includeAutoModelsBlock' as const,
            title: 'Bloc marqueur auto-généré en queue de fichier',
            desc: '<!-- AUTO-MODELS-START --> ... <!-- AUTO-MODELS-END --> isolé en fin de fichier (préserve le cache préfixe).',
          },
        ].map((item) => (
          <Fragment key={item.key}>
          <label
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-border-subtle bg-bg px-3 py-2.5 transition hover:border-border-strong"
          >
            <input
              type="checkbox"
              checked={config[item.key]}
              onChange={(e) => update({ [item.key]: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-border-strong bg-bg accent-action"
            />
            <div>
              <div className="text-sm font-medium text-ink">{item.title}</div>
              <div className="text-[13px] text-ink-muted">{item.desc}</div>
            </div>
          </label>
          {/* Sous-option de la revue croisée, affichée juste sous son parent. */}
        {item.key === 'includeCrossReview' && config.includeCrossReview && (
          <label className="ml-6 flex cursor-pointer items-start gap-3 rounded-lg border border-warning/30 bg-warning/[0.07] px-3 py-2">
            <input
              type="checkbox"
              checked={tool !== null || config.requireExplicitReviewApproval}
              disabled={tool !== null}
              onChange={(e) => update({ requireExplicitReviewApproval: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-border-strong bg-bg accent-warning"
            />
            <div>
              <div className="text-sm font-semibold text-warning-text">
                Accord explicite utilisateur obligatoire avant tout lancement
              </div>
              <div className="text-[13px] text-warning-text/80">
                {tool
                  ? 'Toujours exigé avec un outil seul : aucune relecture ne se lance sans votre accord.'
                  : 'Interdit tout lancement automatique d’agent auditeur coûteux sans validation humaine.'}
              </div>
            </div>
          </label>
        )}
          </Fragment>
        ))}

      </div>

      {/* Done Checks Command */}
      <div className="mt-4">
        <label htmlFor={ids.doneCmd} className="mb-1 block text-[13px] font-medium text-ink-secondary">
          Commande de preuves déterministes (Done Checks)
        </label>
        <input
          id={ids.doneCmd}
          type="text"
          value={config.customDoneChecksCmd}
          onChange={(e) => update({ customDoneChecksCmd: e.target.value })}
          aria-describedby={ids.doneCmdHint}
          aria-invalid={doneCmdCheck.warnings.length > 0 && config.customDoneChecksCmd.trim() !== ''}
          spellCheck={false}
          autoComplete="off"
          className={`w-full rounded-lg border bg-bg px-3 py-2 font-mono text-sm text-ink-strong focus:border-action ${
            doneCmdCheck.warnings.length > 0 ? 'border-warning/50' : 'border-border'
          }`}
          placeholder={doneCmdCheck.warnings.length > 0 ? doneCmdCheck.value : undefined}
        />
        <p
          id={ids.doneCmdHint}
          className={`mt-1 text-[13px] ${
            doneCmdCheck.warnings.length > 0 ? 'text-warning-text' : 'text-ink-muted'
          }`}
        >
          {doneCmdCheck.warnings.length > 0
            ? `${doneCmdCheck.warnings.join(' ')} Elle s’applique tant que le champ est vide ou refusé.`
            : `Une seule ligne, ≤ ${MAX_DONE_CHECKS_CMD_LENGTH} caractères. Videz le champ pour revenir à la commande par défaut.`}
        </p>
      </div>
      </div>
    </section>
  );
}
