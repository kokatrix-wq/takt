import React, { useMemo, useRef } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Info,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { BlindSpotAlert } from '../../engine/analyzer';
import type { CompiledGuideResult } from '../../engine/compiler';
import { formatScore } from '../../engine/ranking';
import type { EffortLevel, GeneratorConfig } from '../../types/schema';
import {
  LEAD_FIX_CODES,
  groupAlertsBySeverity,
  isAlertGroupExpanded,
  type AlertGroup,
  type CollapsibleAlertSeverity,
  type ManualAlertGroupState,
} from '../configuratorHelpers';
import type { LeadSuggestion } from './configuratorLogic';
import { IssueRefLinks } from './shared';

/** Détecteur d'angles morts : alertes groupées par gravité et boutons de correction. */
export function AlertsPanel({
  idBase,
  alertsListId,
  config,
  compiled,
  leadSuggestion,
  manualAlertGroups,
  setManualAlertGroups,
  onApplySuggestedLead,
  onApplyFallbackEffort,
}: {
  idBase: string;
  alertsListId: string;
  config: GeneratorConfig;
  compiled: CompiledGuideResult;
  leadSuggestion: LeadSuggestion;
  manualAlertGroups: ManualAlertGroupState;
  setManualAlertGroups: React.Dispatch<React.SetStateAction<ManualAlertGroupState>>;
  onApplySuggestedLead: () => void;
  onApplyFallbackEffort: (effort: EffortLevel) => void;
}) {
  const { orchestrator, crossReview, alerts } = compiled;
  const alertGroupButtonRefs = useRef<
    Partial<Record<CollapsibleAlertSeverity, HTMLButtonElement | null>>
  >({});

  const alertGroups = useMemo(() => groupAlertsBySeverity(alerts), [alerts]);
  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;
  const infoCount = alerts.filter((a) => a.severity === 'info').length;

  const toggleAlertGroup = (group: AlertGroup) => {
    if (group.alwaysOpen) return;
    const key = group.severity as CollapsibleAlertSeverity;
    const currentlyOpen = isAlertGroupExpanded(group, manualAlertGroups);
    setManualAlertGroups((prev) => ({
      ...prev,
      [key]: { open: !currentlyOpen, leadFixSignature: group.leadFixSignature },
    }));
  };

  const handleAlertGroupKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    severity: CollapsibleAlertSeverity,
  ) => {
    const collapsible = alertGroups
      .filter((g) => !g.alwaysOpen)
      .map((g) => g.severity as CollapsibleAlertSeverity);
    if (collapsible.length <= 1) return;
    const idx = collapsible.indexOf(severity);
    if (idx === -1) return;
    let nextIdx: number | null = null;
    if (event.key === 'ArrowDown') nextIdx = (idx + 1) % collapsible.length;
    else if (event.key === 'ArrowUp') nextIdx = (idx - 1 + collapsible.length) % collapsible.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = collapsible.length - 1;
    if (nextIdx === null) return;
    event.preventDefault();
    alertGroupButtonRefs.current[collapsible[nextIdx]!]?.focus();
  };

  /**
   * Bouton de correction du Lead, désactivé avec explication quand il ne corrigerait rien :
   * aucun candidat, candidat qui laisserait l'alerte « harnais déconseillé » en place, ou Lead actuel.
   */
  const renderLeadFix = (alert: BlindSpotAlert) => {
    if (!LEAD_FIX_CODES.has(alert.code)) return null;
    let disabledReason: string | null = null;
    if (leadSuggestion.kind === 'none') {
      disabledReason = leadSuggestion.reason;
    } else if (
      alert.code === 'LEAD_INCOMPATIBLE' &&
      alert.severity === 'warning' &&
      leadSuggestion.onDiscouragedHarness
    ) {
      const { firstAllowed } = leadSuggestion;
      disabledReason = firstAllowed
        ? `Les Leads disponibles hors harnais déconseillé sur ${orchestrator.shortName} sont sous-dimensionnés (meilleur : ${firstAllowed.id}, Lead ${formatScore(firstAllowed, 'lead')}) : cochez un modèle mieux noté d’un autre harnais.`
        : `Tous les Leads disponibles sont sur un harnais déconseillé sur ${orchestrator.shortName} : cochez un modèle d’un autre harnais.`;
    } else if (leadSuggestion.model.id === config.leadModelId) {
      disabledReason = `Le Lead actuel (${leadSuggestion.model.id}) est déjà le meilleur candidat actif sur ${orchestrator.shortName}.`;
    }
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onApplySuggestedLead}
          disabled={disabledReason !== null}
          aria-describedby={disabledReason ? `${idBase}-${alert.id}-fix` : undefined}
          className="inline-flex items-center gap-1 rounded-md border border-current/40 bg-black/30 px-2 py-1 text-[13px] font-semibold transition enabled:hover:bg-black/50 disabled:cursor-not-allowed disabled:opacity-55"
        >
          <Crown className="h-3 w-3" aria-hidden="true" />
          Sélectionner le meilleur Lead actif
        </button>
        {leadSuggestion.kind === 'ok' && disabledReason === null && (
          <span className="font-mono text-xs opacity-85">
            → {leadSuggestion.model.id} ({leadSuggestion.effort})
          </span>
        )}
        {disabledReason && (
          <span id={`${idBase}-${alert.id}-fix`} className="text-xs opacity-85">
            {disabledReason}
          </span>
        )}
      </div>
    );
  };

  const renderEffortFix = (alert: BlindSpotAlert) => {
    const effort = alert.fallbackEffort;
    if (!effort) return null;
    return (
      <div className="mt-1.5">
        <button
          type="button"
          onClick={() => onApplyFallbackEffort(effort)}
          aria-describedby={`${idBase}-${alert.id}-title`}
          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-current/40 bg-black/30 px-2 py-1 text-[13px] font-semibold transition hover:bg-black/50"
        >
          Passer à {effort}
        </button>
      </div>
    );
  };

  return (
    <div className="shrink-0 rounded-xl border border-border bg-surface/60 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {criticalCount > 0 ? (
            <ShieldAlert className="h-4 w-4 text-danger" aria-hidden="true" />
          ) : warningCount > 0 ? (
            <AlertTriangle className="h-4 w-4 text-warning" aria-hidden="true" />
          ) : infoCount > 0 ? (
            <Info className="h-4 w-4 text-info" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-4 w-4 text-ink-secondary" aria-hidden="true" />
          )}
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink">
            Détecteur d’angles morts
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
          {criticalCount > 0 && (
            <span className="rounded-full border border-danger/45 bg-danger/15 px-2 py-0.5 text-danger-text">
              {criticalCount} critique{criticalCount > 1 ? 's' : ''}
            </span>
          )}
          {warningCount > 0 && (
            <span className="rounded-full border border-warning/40 bg-warning/15 px-2 py-0.5 text-warning-text">
              {warningCount} vigilance{warningCount > 1 ? 's' : ''}
            </span>
          )}
          {infoCount > 0 && (
            <span className="rounded-full border border-info/35 bg-info/12 px-2 py-0.5 text-info-text">
              {infoCount} info{infoCount > 1 ? 's' : ''}
            </span>
          )}
          {alerts.length === 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border-strong bg-surface-active px-2 py-0.5 text-ink-strong">
              <Check className="h-3 w-3 text-ink-secondary" aria-hidden="true" />
              0 angle mort critique
            </span>
          )}
        </div>
      </div>

      {alerts.length === 0 ? (
        <p className="mt-2 flex items-start gap-2 rounded-lg border border-border bg-bg px-3 py-1.5 text-[13px] text-ink-strong">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
          <span>
            Configuration équilibrée : Lead compatible avec {orchestrator.shortName}
            {config.includeCrossReview && crossReview.possible
              ? ', revue croisée inter-harnais active'
              : ''}
            , couverture UI/Visuel et Joker &gt;250K assurée.
          </span>
        </p>
      ) : (
        <div id={alertsListId} className="mt-2.5 space-y-2 lg:max-h-[42vh] lg:overflow-y-auto lg:pr-1">
          {alertGroups.map((group) => {
            const expanded = isAlertGroupExpanded(group, manualAlertGroups);
            const groupBtnId = `${idBase}-alert-group-btn-${group.severity}`;
            const groupPanelId = `${idBase}-alert-group-panel-${group.severity}`;
            const GroupIcon =
              group.severity === 'critical'
                ? AlertOctagon
                : group.severity === 'warning'
                  ? AlertTriangle
                  : Info;
            const headerTone =
              group.severity === 'critical'
                ? 'border-danger/45 bg-danger/[0.12] text-danger-text'
                : group.severity === 'warning'
                  ? 'border-warning/35 bg-warning/[0.08] text-warning-text hover:border-warning/55'
                  : 'border-info/30 bg-info/[0.08] text-info-text hover:border-info/50';
            const countTone =
              group.severity === 'critical'
                ? 'bg-danger/20 text-danger-text'
                : group.severity === 'warning'
                  ? 'bg-warning/20 text-warning-text'
                  : 'bg-info/20 text-info-text';
            const cardTone =
              group.severity === 'critical'
                ? 'border-danger/40 bg-danger/[0.1] text-danger-text'
                : group.severity === 'warning'
                  ? 'border-warning/35 bg-warning/[0.08] text-warning-text'
                  : 'border-info/30 bg-info/[0.08] text-info-text';

            const renderAlertCards = () => (
              <div className="mt-1.5 space-y-1.5">
                {group.alerts.map((alert) => (
                  <div key={alert.id} className={`rounded-lg border px-3 py-2 text-sm ${cardTone}`}>
                    <div className="flex items-start gap-2">
                      <GroupIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1 font-semibold">
                          <span id={`${idBase}-${alert.id}-title`}>{alert.title}</span>
                          {alert.issueRef && (
                            <span className="flex flex-wrap gap-1">
                              <IssueRefLinks
                                issueRef={alert.issueRef}
                                className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-xs"
                              />
                            </span>
                          )}
                        </div>
                        {alert.code === 'HARNESS_BUG_OPEN' ? (
                          <details className="mt-0.5 text-[13px]">
                            <summary className="cursor-pointer opacity-90">
                              Symptômes et contournements
                            </summary>
                            <p className="mt-1 whitespace-pre-line break-words opacity-90">
                              {alert.detail}
                            </p>
                          </details>
                        ) : (
                          <p className="mt-0.5 text-[13px] opacity-90">{alert.detail}</p>
                        )}
                        <p className="mt-1 text-[13px] font-medium">→ {alert.remediation}</p>
                        {alert.cardLinks && (
                          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
                            {alert.cardLinks.map((link) => (
                              <a
                                key={link.modelId}
                                href={link.href}
                                className="break-all font-semibold underline underline-offset-2 hover:opacity-80"
                              >
                                Fiche {link.modelId}
                              </a>
                            ))}
                          </p>
                        )}
                        {renderLeadFix(alert)}
                        {renderEffortFix(alert)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );

            if (group.alwaysOpen) {
              return (
                <section key={group.severity} aria-labelledby={groupBtnId}>
                  <div
                    id={groupBtnId}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-[13px] font-semibold ${headerTone}`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <GroupIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{group.label}</span>
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${countTone}`}
                    >
                      {group.alerts.length}
                    </span>
                  </div>
                  {renderAlertCards()}
                </section>
              );
            }

            const collapsibleSeverity = group.severity as CollapsibleAlertSeverity;
            return (
              <div key={group.severity}>
                <button
                  ref={(el) => {
                    alertGroupButtonRefs.current[collapsibleSeverity] = el;
                  }}
                  id={groupBtnId}
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={groupPanelId}
                  onClick={() => toggleAlertGroup(group)}
                  onKeyDown={(e) => handleAlertGroupKeyDown(e, collapsibleSeverity)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-[13px] font-semibold transition ${headerTone}`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <GroupIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{group.label}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${countTone}`}
                    >
                      {group.alerts.length}
                    </span>
                    {expanded ? (
                      <ChevronUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                  </span>
                </button>
                <div
                  id={groupPanelId}
                  role="region"
                  aria-labelledby={groupBtnId}
                  hidden={!expanded}
                >
                  {expanded && renderAlertCards()}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
