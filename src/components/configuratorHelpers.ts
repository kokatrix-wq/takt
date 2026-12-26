import { MODELS } from '../data/ssot';
import type { BlindSpotAlert, DocumentMetrics } from '../engine/analyzer';
import { isStandalone } from '../engine/chantierGuide';
import type { CompiledGuideResult } from '../engine/compiler';
import type { CompanionDocument, CompanionDocumentId } from '../engine/companion';
import { REFERENCE_TRAYCER_MODEL_IDS } from '../engine/presets';
import { getEffectiveHarness, rankLeadCandidates } from '../engine/ranking';
import type { GeneratorConfig, ModelSpec, Orchestrator, ProjectScale } from '../types/schema';

export type OutputTab = 'summary' | 'guide' | 'sop' | 'handoff' | 'snippets';

/** Codes d'alertes pour lesquels Takt propose le bouton « Sélectionner le meilleur Lead actif ». */
export const LEAD_FIX_CODES: ReadonlySet<string> = new Set([
  'LEAD_DISABLED',
  'LEAD_INCOMPATIBLE',
  'HARNESS_UNSUPPORTED',
]);

export function resolveProjectScale(config: Pick<GeneratorConfig, 'projectScale'>): ProjectScale {
  return config.projectScale ?? 'simple';
}

export interface ToolFix {
  lead: ModelSpec;
  /** `false` : le Lead actuel tourne dans l'outil, seuls des modèles sont à cocher. */
  leadChanged: boolean;
  addedModelIds: string[];
  patch: Pick<GeneratorConfig, 'leadModelId' | 'enabledModelIds' | 'enabledHarnesses'>;
}

/**
 * Correction proposée pour un outil seul quand le Lead, ou tous les modèles cochés, n'y tournent
 * pas. Les réglages existants sont conservés : on ne fait qu'ajouter.
 */
export function proposeToolFix(config: GeneratorConfig, target: Orchestrator): ToolFix | null {
  if (!isStandalone(target)) return null;
  const runs = (m: ModelSpec) => getEffectiveHarness(m, target) !== null;
  const current = MODELS.find((m) => m.id === config.leadModelId);
  const currentRuns = current !== undefined && runs(current);
  const checked = MODELS.filter(
    (m) => runs(m) && config.enabledModelIds.includes(m.id) && config.enabledHarnesses.includes(m.harness),
  );
  if (currentRuns && checked.length > 0) return null;
  const added =
    checked.length > 0
      ? []
      : MODELS.filter((m) => runs(m) && (REFERENCE_TRAYCER_MODEL_IDS.includes(m.id) || m === current));
  const lead = currentRuns ? current : rankLeadCandidates([...checked, ...added], target)[0];
  if (!lead) return null;
  return {
    lead,
    leadChanged: !currentRuns,
    addedModelIds: added.map((m) => m.id).filter((id) => !config.enabledModelIds.includes(id)),
    patch: {
      leadModelId: lead.id,
      enabledModelIds: [...new Set([...config.enabledModelIds, ...added.map((m) => m.id)])],
      enabledHarnesses: [...new Set([...config.enabledHarnesses, lead.harness])],
    },
  };
}

export interface CompanionStudioSplit {
  sopDoc: CompanionDocument | null;
  handoffDoc: CompanionDocument | null;
  chantierDocs: CompanionDocument[];
  /** Document effectivement affiché dans l'onglet « Chantier » (mode `large`). */
  activeChantierDoc: CompanionDocument | null;
}

/**
 * Découpe les documents renvoyés par `compileCompanionDocuments` par `id`, sans rien supposer
 * si un `id` manque (y compris tant que le moteur renvoie `sop` + `handoff`).
 */
export function resolveCompanionStudioDocs(
  companionDocs: readonly CompanionDocument[],
  selectedChantierDocId: CompanionDocumentId,
): CompanionStudioSplit {
  const sopDoc = companionDocs.find((d) => d.id === 'sop') ?? null;
  const handoffDoc = companionDocs.find((d) => d.id === 'handoff') ?? null;
  const chantierDocs = companionDocs.filter(
    (d) => d.id === 'chantier' || d.id === 'spec' || d.id === 'state',
  );
  const activeChantierDoc =
    chantierDocs.find((d) => d.id === selectedChantierDocId) ?? chantierDocs[0] ?? null;
  return { sopDoc, handoffDoc, chantierDocs, activeChantierDoc };
}

export interface ActiveStudioDoc {
  id: string;
  fileName: string;
  pathHint: string;
  badge: string;
  role?: string;
  markdown: string;
  metrics: DocumentMetrics;
}

const COMPANION_BADGES: Record<CompanionDocumentId, string> = {
  sop: 'SOP Workers',
  handoff: 'Passation',
  chantier: 'Gros chantier',
  spec: 'Cadrage',
  state: 'Mémoire projet',
};

function toActiveDoc(doc: CompanionDocument): ActiveStudioDoc {
  return {
    id: doc.id,
    fileName: doc.fileName,
    pathHint: doc.pathHint,
    badge: COMPANION_BADGES[doc.id],
    role: doc.role,
    markdown: doc.markdown,
    metrics: doc.metrics,
  };
}

/**
 * Document Markdown affiché dans le studio pour l'onglet actif (`guide`, `sop`, `handoff`).
 * Renvoie `null` si le document compagnon attendu n'est pas fourni par le moteur.
 */
export function resolveActiveStudioDoc(
  outputTab: OutputTab,
  projectScale: ProjectScale,
  config: Pick<GeneratorConfig, 'density'>,
  compiled: CompiledGuideResult,
  split: CompanionStudioSplit,
): ActiveStudioDoc | null {
  if (outputTab === 'sop') {
    if (!split.sopDoc) return null;
    const doc = toActiveDoc(split.sopDoc);
    if (projectScale === 'large') return { ...doc, badge: 'Règles communes' };
    return isStandalone(compiled.orchestrator) ? { ...doc, badge: 'SOP sous-agents' } : doc;
  }
  if (outputTab === 'handoff') {
    if (projectScale === 'large') {
      const target = split.activeChantierDoc ?? split.handoffDoc;
      return target ? toActiveDoc(target) : null;
    }
    return split.handoffDoc ? toActiveDoc(split.handoffDoc) : null;
  }
  return {
    id: 'guide',
    fileName: compiled.fileName,
    pathHint: compiled.orchestrator.targetFile.pathHint,
    badge: config.density === 'token-golf' ? 'Token-Golf' : 'Documenté',
    markdown: compiled.markdown,
    metrics: compiled.metrics,
  };
}

// ---------------------------------------------------------------------------
// Alertes regroupées par gravité
// ---------------------------------------------------------------------------

export type AlertSeverity = BlindSpotAlert['severity'];
export type CollapsibleAlertSeverity = Exclude<AlertSeverity, 'critical'>;

export interface AlertGroup {
  severity: AlertSeverity;
  label: string;
  alerts: BlindSpotAlert[];
  alwaysOpen: boolean;
  /** Le groupe contient un bouton de correction (Lead ou effort). */
  hasLeadFix: boolean;
  /** Empreinte des alertes à correction Lead dans ce groupe, pour l'ouverture automatique. */
  leadFixSignature: string;
}

export type ManualAlertGroupState = Partial<
  Record<CollapsibleAlertSeverity, { open: boolean; leadFixSignature: string }>
>;

const ALERT_GROUP_DEFS: readonly {
  severity: AlertSeverity;
  label: string;
  alwaysOpen: boolean;
}[] = [
  { severity: 'critical', label: 'À corriger', alwaysOpen: true },
  { severity: 'warning', label: 'Points de vigilance', alwaysOpen: false },
  { severity: 'info', label: 'Pour information', alwaysOpen: false },
];

/**
 * Regroupe les alertes en 3 niveaux (« À corriger », « Points de vigilance », « Pour information »).
 * Les groupes vides sont omis.
 */
export function groupAlertsBySeverity(alerts: readonly BlindSpotAlert[]): AlertGroup[] {
  const groups: AlertGroup[] = [];
  for (const def of ALERT_GROUP_DEFS) {
    const groupAlerts = alerts.filter((a) => a.severity === def.severity);
    if (groupAlerts.length === 0) continue;
    const leadFixIds = groupAlerts
      .filter((a) => LEAD_FIX_CODES.has(a.code) || a.fallbackEffort)
      .map((a) => a.id);
    groups.push({
      severity: def.severity,
      label: def.label,
      alerts: groupAlerts,
      alwaysOpen: def.alwaysOpen,
      hasLeadFix: leadFixIds.length > 0,
      leadFixSignature: leadFixIds.join(','),
    });
  }
  return groups;
}

/**
 * Détermine si un groupe d'alertes doit être déplié :
 * - « À corriger » (`critical`) est toujours déplié ;
 * - « Points de vigilance » et « Pour information » sont repliés par défaut, mais s'ouvrent
 *   automatiquement s'ils contiennent une alerte avec bouton de correction (Lead ou effort) ;
 * - un clic utilisateur prévaut tant que les alertes de correction de Lead du groupe ne changent pas.
 */
export function isAlertGroupExpanded(
  group: Pick<AlertGroup, 'severity' | 'alwaysOpen' | 'hasLeadFix' | 'leadFixSignature'>,
  manualState: ManualAlertGroupState,
): boolean {
  if (group.alwaysOpen) return true;
  const key = group.severity as CollapsibleAlertSeverity;
  const override = manualState[key];
  if (override && override.leadFixSignature === group.leadFixSignature) {
    return override.open;
  }
  return group.hasLeadFix;
}
