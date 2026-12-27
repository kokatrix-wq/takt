import React, { Fragment, Suspense, lazy, useEffect, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileJson,
  FileText,
  GitBranch,
  Info,
  Layers,
  Link2,
  ListChecks,
  Loader2,
  Package,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Undo2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { MODELS, ORCHESTRATORS, STANDALONE_TARGETS, governanceData } from '../data/ssot';
import type { BlindSpotAlert } from '../engine/analyzer';
import { hasChantierLeads, toolTexts } from '../engine/chantierGuide';
import {
  MAX_DONE_CHECKS_CMD_LENGTH,
  compileGuide,
  parseConfigJsonWithWarnings,
  sanitizeDoneChecksCmd,
  serializeConfig,
} from '../engine/compiler';
import {
  compileCompanionDocuments,
  generateHarnessSnippets,
  type CompanionDocumentId,
  type HarnessSnippet,
  type ProjectContextInput,
  type SopTargetFile,
} from '../engine/companion';
import { CONFIG_PRESETS, type ConfigPreset } from '../engine/presets';
import {
  formatScore,
  getBlockedLeadHarnesses,
  getDiscouragedLeadHarnesses,
  getEffectiveHarness,
  rankLeadCandidates,
} from '../engine/ranking';
import { buildShareableUrl } from '../engine/urlState';
import {
  PROJECT_CONTEXT_LIMITS,
  type EffortLevel,
  type GeneratorConfig,
  type HarnessId,
  type ModelSpec,
  type Orchestrator,
  type ProjectScale,
} from '../types/schema';
import { ChunkErrorBoundary } from './ChunkErrorBoundary';
import {
  LEAD_FIX_CODES,
  groupAlertsBySeverity,
  isAlertGroupExpanded,
  proposeToolFix,
  resolveActiveStudioDoc,
  resolveCompanionStudioDocs,
  resolveProjectScale,
  type AlertGroup,
  type CollapsibleAlertSeverity,
  type ManualAlertGroupState,
  type OutputTab,
} from './configuratorHelpers';
import { HARNESS_STYLES } from './harnessStyles';
import { RoutingSummary } from './RoutingSummary';

// Le rendu Markdown (react-markdown + remark-gfm) n'est chargé qu'à l'ouverture de l'aperçu rendu.
// MarkdownView dépend aussi du chargeur de rapports : un import statique le remettrait au démarrage.
const MarkdownView = lazy(() =>
  import('./MarkdownView').then((m) => ({ default: m.MarkdownView })),
);

interface ConfiguratorTabProps {
  config: GeneratorConfig;
  onChange: (next: GeneratorConfig, markCustom?: boolean) => void;
  projectContext: ProjectContextInput;
  onProjectContextChange: (next: ProjectContextInput) => void;
  activePresetId: string | null;
  onApplyPreset: (preset: ConfigPreset) => void;
  /** Rétablit la configuration d'avant le dernier profil appliqué ; `null` s'il n'y a rien à annuler. */
  onUndoPreset: (() => void) | null;
  /** Applique une config importée ; renvoie `true` si elle contenait un contexte projet. */
  onImportConfig: (imported: GeneratorConfig) => boolean;
  /** Onglet ouvert par défaut dans le studio de sorties (utile en test SSR). */
  initialOutputTab?: OutputTab;
  /** Fichier sélectionné par défaut dans l'onglet « Chantier » en mode `large`. */
  initialChantierDocId?: CompanionDocumentId;
}

const ALL_EFFORTS: EffortLevel[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

/** Taille maximale acceptée pour un fichier de configuration importé. */
const MAX_IMPORT_BYTES = 1_000_000;

// ---------------------------------------------------------------------------
// Choix du meilleur Lead actif (M-07)
// ---------------------------------------------------------------------------
const EFFORT_PREFIX_RE = /^(none|minimal|low|medium|high|xhigh|max)\b/;

/** Phrase du moteur (Markdown, minuscule initiale) affichée en texte d'interface. */
function asUiText(text: string): string {
  const plain = text.replace(/`/g, '');
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/** Effort Lead supporté (et non déconseillé si possible) : recommandé Lead, sinon défaut du modèle. */
function pickLeadEffort(model: ModelSpec): EffortLevel {
  const avoided = new Set(model.avoidEfforts.map((a) => a.effort));
  const usable = (e: EffortLevel) => model.supportedEfforts.includes(e) && !avoided.has(e);
  const recommended = model.recommendedEfforts.lead?.trim().match(EFFORT_PREFIX_RE)?.[1] as
    | EffortLevel
    | undefined;
  if (recommended && usable(recommended)) return recommended;
  if (usable(model.defaultEffort)) return model.defaultEffort;
  return (
    model.supportedEfforts.find(usable) ??
    (model.supportedEfforts.includes(model.defaultEffort)
      ? model.defaultEffort
      : (model.supportedEfforts[0] ?? model.defaultEffort))
  );
}

type LeadSuggestion =
  | {
      kind: 'ok';
      model: ModelSpec;
      effort: EffortLevel;
      /** Le modèle retenu est sur un harnais effectif déconseillé en Lead. */
      onDiscouragedHarness: boolean;
      /** Premier candidat sur un harnais autorisé, s'il diffère du modèle retenu (forcément sous-dimensionné). */
      firstAllowed: ModelSpec | null;
    }
  | { kind: 'none'; reason: string };

/**
 * Meilleur Lead parmi les modèles cochés : premier de `rankLeadCandidates` (moteur, seule source du
 * classement : harnais bloqués exclus, Leads faibles et harnais déconseillés rétrogradés).
 */
function suggestBestActiveLead(
  routableModels: readonly ModelSpec[],
  orchestrator: Orchestrator,
): LeadSuggestion {
  const ranked = rankLeadCandidates(routableModels, orchestrator);
  const best = ranked[0];
  if (!best) {
    return {
      kind: 'none',
      reason: `Aucun modèle coché n’est utilisable en Lead sur ${orchestrator.shortName} (exécutable et hors harnais bloqué) : cochez-en un dans la section 02.`,
    };
  }
  const discouraged = getDiscouragedLeadHarnesses(orchestrator);
  const isDiscouraged = (m: ModelSpec) => {
    const h = getEffectiveHarness(m, orchestrator);
    return h !== null && discouraged.has(h);
  };
  const onDiscouragedHarness = isDiscouraged(best);
  return {
    kind: 'ok',
    model: best,
    effort: pickLeadEffort(best),
    onDiscouragedHarness,
    firstAllowed: onDiscouragedHarness ? (ranked.find((m) => !isDiscouraged(m)) ?? null) : null,
  };
}

// ---------------------------------------------------------------------------
// Messages d'erreur lisibles (pas de dump Zod)
// ---------------------------------------------------------------------------

function isSchemaError(err: unknown): err is { issues: { path: PropertyKey[]; message: string }[] } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'issues' in err &&
    Array.isArray((err as { issues: unknown }).issues)
  );
}

function describeConfigError(err: unknown): string {
  if (err instanceof SyntaxError) {
    return 'le fichier n’est pas un JSON valide (vérifiez virgules, guillemets et accolades).';
  }
  if (isSchemaError(err)) {
    const path = (err.issues[0]?.path ?? []).map(String).join('.').slice(0, 60);
    return path
      ? `ce n’est pas une configuration Takt valide (champ « ${path} » absent ou incorrect).`
      : 'ce n’est pas une configuration Takt valide.';
  }
  return 'format de configuration non reconnu.';
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// ---------------------------------------------------------------------------
// Petits composants
// ---------------------------------------------------------------------------

/** Référence d'issue cliquable via `governanceData.issueUrls` ; texte simple si elle est inconnue. */
function IssueRefLinks({ issueRef, className }: { issueRef: string; className: string }) {
  const links = Object.prototype.hasOwnProperty.call(governanceData.issueUrls, issueRef)
    ? governanceData.issueUrls[issueRef]
    : undefined;
  if (!links || links.length === 0) {
    return <span className={className}>{issueRef}</span>;
  }
  return (
    <>
      {links.map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className={`${className} inline-flex items-center gap-0.5 underline-offset-2 hover:underline`}
          title={`${link.label} (GitHub, nouvel onglet)`}
        >
          {link.label}
          <ExternalLink className="h-2.5 w-2.5 opacity-75" aria-hidden="true" />
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
      ))}
    </>
  );
}

interface PendingConfirm {
  actionLabel: string;
  confirmLabel: string;
  run: () => void;
  returnFocus: HTMLElement | null;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Dialogue modal accessible : focus piégé, Échap annule, focus rendu par l'appelant. */
function CriticalConfirmDialog({
  alerts,
  actionLabel,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  alerts: readonly BlindSpotAlert[];
  actionLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusables = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    );
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialogRef.current.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialogRef.current.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onKeyDown={handleKeyDown}
        className="w-full max-w-lg rounded-xl border border-danger/40 bg-surface p-5 shadow-2xl shadow-black/75"
      >
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold text-ink">
              {alerts.length} alerte{alerts.length > 1 ? 's' : ''} critique{alerts.length > 1 ? 's' : ''} active{alerts.length > 1 ? 's' : ''}
            </h2>
            <p id={descId} className="mt-1 text-sm text-ink-secondary">
              Le fichier généré risque d’être inutilisable ou trompeur en l’état. Voulez-vous vraiment{' '}
              {actionLabel} ?
            </p>
          </div>
        </div>

        <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {alerts.map((alert) => (
            <li
              key={alert.id}
              className="rounded-lg border border-danger/35 bg-danger/[0.08] px-3 py-2 text-[13px] text-danger-text"
            >
              <div className="font-semibold">{alert.title}</div>
              <div className="mt-0.5 opacity-90">→ {alert.remediation}</div>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border bg-surface-active px-3 py-1.5 text-sm font-medium text-ink transition hover:border-border-strong"
          >
            Annuler et corriger
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg border border-danger/50 bg-danger/15 px-3 py-1.5 text-sm font-semibold text-danger-text transition hover:border-danger hover:bg-danger/25"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * `origin: 'zip'` : notice du pack ZIP, affichée près du bouton cliqué (en haut de page sous `lg`,
 * dans le studio à partir de `lg`). L'autre emplacement est en `display:none` : hors de l'arbre
 * d'accessibilité, la notice n'est donc annoncée qu'une fois.
 */
type Notice = { type: 'ok' | 'err'; text: string; origin?: 'zip' };

// ---------------------------------------------------------------------------
// Composant principal
// ---------------------------------------------------------------------------

export function ConfiguratorTab({
  config,
  onChange,
  projectContext,
  onProjectContextChange,
  activePresetId,
  onApplyPreset,
  onUndoPreset,
  onImportConfig,
  initialOutputTab = 'summary',
  initialChantierDocId = 'chantier',
}: ConfiguratorTabProps) {
  const [outputTab, setOutputTab] = useState<OutputTab>(initialOutputTab);
  const [selectedChantierDocId, setSelectedChantierDocId] =
    useState<CompanionDocumentId>(initialChantierDocId);
  const [previewMode, setPreviewMode] = useState<'raw' | 'rendered'>('raw');
  const [showSecondaryHarnesses, setShowSecondaryHarnesses] = useState(false);
  const [manualAlertGroups, setManualAlertGroups] = useState<ManualAlertGroupState>({});
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [projectDrawerOpen, setProjectDrawerOpen] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<string | null>(null);
  const [sharedLink, setSharedLink] = useState(false);
  const [ioNotice, setIoNotice] = useState<Notice | null>(null);
  const [ioWarnings, setIoWarnings] = useState<{ title: string; items: string[] } | null>(null);
  const [zipLoading, setZipLoading] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  // Correction appliquée pour un outil seul ; annulable tant que rien d'autre n'a changé.
  const [toolFixUndo, setToolFixUndo] = useState<{
    previous: GeneratorConfig;
    applied: GeneratorConfig;
  } | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [includeContextInLink, setIncludeContextInLink] = useState(false);
  const [shareFallback, setShareFallback] = useState<{
    url: string;
    config: GeneratorConfig;
    projectContext: ProjectContextInput;
    includeContext: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const shareToggleRef = useRef<HTMLButtonElement>(null);
  const effortSelectRef = useRef<HTMLSelectElement>(null);
  const shareFallbackInputRef = useRef<HTMLInputElement>(null);
  const projectToggleRef = useRef<HTMLButtonElement>(null);
  const outputTabRefs = useRef<Partial<Record<OutputTab, HTMLButtonElement | null>>>({});
  const alertGroupButtonRefs = useRef<
    Partial<Record<CollapsibleAlertSeverity, HTMLButtonElement | null>>
  >({});

  const idBase = useId();
  const ids = {
    lead: `${idBase}-lead`,
    effort: `${idBase}-effort`,
    doneCmd: `${idBase}-done-cmd`,
    doneCmdHint: `${idBase}-done-cmd-hint`,
    harnessList: `${idBase}-harness-list`,
    alertsList: `${idBase}-alerts`,
    scaleTitle: `${idBase}-scale-title`,
    densityTitle: `${idBase}-density-title`,
    sharePanel: `${idBase}-share`,
    shareHint: `${idBase}-share-hint`,
    shareCheckbox: `${idBase}-share-ctx`,
    shareFallback: `${idBase}-share-fallback`,
    projectDrawer: `${idBase}-project`,
    advanced: `${idBase}-advanced`,
    studioPanel: `${idBase}-studio-panel`,
    presetsTitle: `${idBase}-presets-title`,
  };

  useEffect(
    () => () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    },
    [],
  );

  // Copie refusée : le lien s'affiche dans un champ, sélectionné pour une copie manuelle immédiate.
  useEffect(() => {
    if (shareFallback && shareFallbackInputRef.current) {
      shareFallbackInputRef.current.focus();
      shareFallbackInputRef.current.select();
    }
  }, [shareFallback]);

  const projectScale = resolveProjectScale(config);
  const isLarge = projectScale === 'large';

  const compiled = useMemo(() => compileGuide(config), [config]);
  const companionDocs = useMemo(
    () => compileCompanionDocuments(config, compiled, projectContext),
    [config, compiled, projectContext],
  );
  const companionSplit = useMemo(
    () => resolveCompanionStudioDocs(companionDocs, selectedChantierDocId),
    [companionDocs, selectedChantierDocId],
  );
  // Mêmes snippets que ceux du pack ZIP (le contexte projet alimente le bloc SOP/Antigravity).
  const harnessSnippets = useMemo(
    () => generateHarnessSnippets(config, compiled, projectContext),
    [config, compiled, projectContext],
  );

  const { orchestrator, activeModels, leadModel, crossReview, alerts } = compiled;
  const leadSuggestion = useMemo(
    () => suggestBestActiveLead(compiled.routableModels, orchestrator),
    [compiled.routableModels, orchestrator],
  );
  const blockedLeadHarnesses = useMemo(() => getBlockedLeadHarnesses(orchestrator), [orchestrator]);
  /** `null` pour les orchestrateurs : seuls les outils utilisés seuls ont leurs propres textes. */
  const tool = toolTexts(orchestrator);
  const toolName = orchestrator.shortName;
  const unusableCheckedCount = tool
    ? MODELS.filter(
        (m) => config.enabledModelIds.includes(m.id) && getEffectiveHarness(m, orchestrator) === null,
      ).length
    : 0;
  const toolFix = useMemo(() => proposeToolFix(config, orchestrator), [config, orchestrator]);
  const doneCmdCheck = sanitizeDoneChecksCmd(config.customDoneChecksCmd);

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

  const primaryHarnesses = governanceData.harnesses.filter((h) => h.tier === 'primary');
  const secondaryHarnesses = governanceData.harnesses.filter((h) => h.tier === 'secondary');
  const visibleHarnesses = showSecondaryHarnesses
    ? governanceData.harnesses
    : [
        ...primaryHarnesses,
        ...secondaryHarnesses.filter((h) => config.enabledHarnesses.includes(h.id)),
      ];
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

  const update = (patch: Partial<GeneratorConfig>) => {
    onChange({ ...config, ...patch }, true);
  };

  const selectProjectScale = (next: ProjectScale) => {
    if (next === projectScale) return;
    update({ projectScale: next });
  };

  const updateProject = (patch: Partial<ProjectContextInput>) => {
    onProjectContextChange({ ...projectContext, ...patch });
  };

  const toggleHarness = (harnessId: HarnessId) => {
    const isCurrentlyEnabled = config.enabledHarnesses.includes(harnessId);
    const harnessModels = MODELS.filter((m) => m.harness === harnessId);

    if (isCurrentlyEnabled) {
      const nextHarnesses = config.enabledHarnesses.filter((h) => h !== harnessId);
      const harnessModelIds = new Set(harnessModels.map((m) => m.id));
      const nextModels = config.enabledModelIds.filter((id) => !harnessModelIds.has(id));
      update({
        enabledHarnesses: nextHarnesses,
        enabledModelIds: nextModels,
      });
    } else {
      const nextHarnesses = [...config.enabledHarnesses, harnessId];
      const preferred = harnessModels.filter((m) => m.inReferencePreset || m.status === 'recommended');
      const toAdd = (preferred.length > 0 ? preferred : harnessModels).map((m) => m.id);
      const nextModels = Array.from(new Set([...config.enabledModelIds, ...toAdd]));
      update({
        enabledHarnesses: nextHarnesses,
        enabledModelIds: nextModels,
      });
    }
  };

  const toggleModel = (modelId: string, modelHarness: HarnessId) => {
    const exists = config.enabledModelIds.includes(modelId);
    if (exists) {
      const nextModels = config.enabledModelIds.filter((id) => id !== modelId);
      const remainingOnHarness = MODELS.some(
        (m) => m.harness === modelHarness && nextModels.includes(m.id),
      );
      const nextHarnesses = remainingOnHarness
        ? config.enabledHarnesses
        : config.enabledHarnesses.filter((h) => h !== modelHarness);
      update({ enabledModelIds: nextModels, enabledHarnesses: nextHarnesses });
    } else {
      const nextModels = [...config.enabledModelIds, modelId];
      const nextHarnesses = config.enabledHarnesses.includes(modelHarness)
        ? config.enabledHarnesses
        : [...config.enabledHarnesses, modelHarness];
      update({ enabledModelIds: nextModels, enabledHarnesses: nextHarnesses });
    }
  };

  const applyToolFix = () => {
    if (!toolFix) return;
    const next = {
      ...config,
      ...toolFix.patch,
      leadEffort: toolFix.leadChanged ? pickLeadEffort(toolFix.lead) : config.leadEffort,
    };
    setToolFixUndo({ previous: config, applied: next });
    onChange(next, true);
  };

  const applySuggestedLead = () => {
    if (leadSuggestion.kind !== 'ok') return;
    update({ leadModelId: leadSuggestion.model.id, leadEffort: leadSuggestion.effort });
  };

  const applyFallbackEffort = (effort: EffortLevel) => {
    flushSync(() => update({ leadEffort: effort }));
    // Le bouton disparaît avec l'alerte : le focus va sur le réglage qui vient de changer.
    effortSelectRef.current?.focus();
  };

  // ---------------------------------------------------------------------------
  // Notifications, copies et téléchargements
  // ---------------------------------------------------------------------------

  const showNotice = (notice: Notice) => {
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = null;
    setIoNotice(notice);
    // Les succès s'effacent seuls ; les erreurs restent jusqu'à fermeture ou au message suivant.
    if (notice.type === 'ok') {
      noticeTimerRef.current = window.setTimeout(() => setIoNotice(null), 3500);
    }
  };

  const flashKey = (setter: React.Dispatch<React.SetStateAction<string | null>>, key: string) => {
    setter(key);
    window.setTimeout(() => setter((curr) => (curr === key ? null : curr)), 1800);
  };

  /**
   * Copie dans le presse-papiers. `writeText` est appelé de façon synchrone (avant tout `await`) :
   * appelé depuis un clic, il bénéficie du geste utilisateur exigé par les navigateurs.
   */
  const copyText = async (text: string, key: string, what: string): Promise<boolean> => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API indisponible');
      await navigator.clipboard.writeText(text);
      flashKey(setCopiedKey, key);
      return true;
    } catch {
      setCopiedKey((curr) => (curr === key ? null : curr));
      showNotice({
        type: 'err',
        text: `Copie de ${what} refusée par le navigateur. Utilisez le téléchargement, ou sélectionnez le texte de l’aperçu puis Ctrl+C.`,
      });
      return false;
    }
  };

  /** Télécharge un Blob ; l'URL d'objet est toujours révoquée. Renvoie `false` en cas d'échec. */
  const downloadBlob = (
    blob: Blob,
    fileName: string,
    key: string,
    origin?: Notice['origin'],
  ): boolean => {
    let url: string | null = null;
    try {
      url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      flashKey(setDownloadedKey, key);
      return true;
    } catch {
      setDownloadedKey((curr) => (curr === key ? null : curr));
      showNotice({ type: 'err', text: `Téléchargement de ${fileName} impossible dans ce navigateur.`, origin });
      return false;
    } finally {
      if (url) {
        const toRevoke = url;
        // Révocation différée : certains navigateurs lisent l'URL après le clic synthétique.
        window.setTimeout(() => URL.revokeObjectURL(toRevoke), 1000);
      }
    }
  };

  const downloadText = (content: string, fileName: string, mime: string, key: string): boolean =>
    downloadBlob(new Blob([content], { type: mime }), fileName, key);

  const criticalAlerts = alerts.filter((a) => a.severity === 'critical');

  /** Demande confirmation si une alerte critique est active ; l'action s'exécute dans le clic de confirmation. */
  const guarded = (
    event: React.MouseEvent<HTMLElement>,
    actionLabel: string,
    confirmLabel: string,
    run: () => void,
  ) => {
    if (criticalAlerts.length === 0) {
      run();
      return;
    }
    setPendingConfirm({ actionLabel, confirmLabel, run, returnFocus: event.currentTarget });
  };

  const closeConfirm = (confirmed: boolean) => {
    const pending = pendingConfirm;
    if (!pending) return;
    setPendingConfirm(null);
    // Exécution synchrone dans le gestionnaire du clic : le presse-papiers reçoit le geste utilisateur.
    if (confirmed) pending.run();
    pending.returnFocus?.focus();
  };

  const handleDownloadZip = async () => {
    setZipLoading(true);
    try {
      const { buildInstallPack, zipInstallPack } = await import('../engine/bundle');
      const pack = buildInstallPack(config, compiled, projectContext);
      const bytes = zipInstallPack(pack);
      const ok = downloadBlob(
        new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' }),
        pack.fileName,
        'zip',
        'zip',
      );
      if (ok) {
        showNotice({
          type: 'ok',
          text: `Pack ${pack.fileName} téléchargé (${pack.files.length} fichiers, dont INSTALL.md).`,
          origin: 'zip',
        });
      }
    } catch (err) {
      const detail = err instanceof Error && err.message ? ` : ${truncate(err.message, 160)}` : '';
      showNotice({
        type: 'err',
        text: `Échec de la génération du pack ZIP${detail}. Réessayez ou téléchargez les fichiers un par un.`,
        origin: 'zip',
      });
    } finally {
      setZipLoading(false);
    }
  };

  const handleZipClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    // aria-disabled plutôt que disabled : le focus rendu après confirmation reste sur le bouton.
    if (zipLoading) return;
    guarded(event, 'télécharger le pack ZIP', 'Télécharger quand même', () => void handleDownloadZip());
  };

  /**
   * Bouton du pack ZIP, rendu à deux endroits (haut de page sous `lg`, studio à partir de `lg`) :
   * `visibilityClass` en masque toujours un en `display:none`, un seul est visible et accessible.
   */
  const renderZipButton = (visibilityClass: string) => (
    <button
      type="button"
      onClick={handleZipClick}
      aria-disabled={zipLoading}
      aria-busy={zipLoading}
      className={`${visibilityClass} items-center gap-1.5 rounded-lg bg-action font-bold text-action-ink shadow-md shadow-action/20 transition hover:bg-action-hover aria-disabled:cursor-wait aria-disabled:opacity-75`}
      title={
        isLarge
          ? 'Guide du Lead, SOP, fichiers de chantier (CHANTIER.md, SPEC.md, STATE.md), snippets natifs et INSTALL.md dans une seule archive'
          : 'Guide du Lead, SOP, HANDOFF.md, snippets natifs et INSTALL.md dans une seule archive'
      }
    >
      {zipLoading ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : downloadedKey === 'zip' ? (
        <Check className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Package className="h-4 w-4" aria-hidden="true" />
      )}
      {zipLoading ? 'Génération du pack…' : 'Télécharger le pack ZIP (+ INSTALL.md)'}
    </button>
  );

  /** Notice (succès ou erreur) ; `visibilityClass` porte le `display` selon l'emplacement. */
  const renderNotice = (notice: Notice, visibilityClass: string, extraClass: string) => (
    <div
      role={notice.type === 'err' ? 'alert' : 'status'}
      className={`${visibilityClass} items-start justify-between gap-2 px-4 py-2 text-sm ${extraClass} ${
        notice.type === 'ok' ? 'bg-surface-active text-ink-strong' : 'bg-danger/15 text-danger-text'
      }`}
    >
      <span className="inline-flex min-w-0 items-start gap-2">
        {notice.type === 'ok' ? (
          <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
        ) : (
          <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="min-w-0 break-words">{notice.text}</span>
      </span>
      <button
        type="button"
        onClick={() => setIoNotice(null)}
        className="shrink-0 rounded p-0.5 opacity-75 hover:bg-white/10 hover:opacity-100"
        aria-label="Fermer le message"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  const handleCopyShareLink = async () => {
    let url: string;
    try {
      url = buildShareableUrl({ ...config, projectContext }, window.location.href, includeContextInLink);
    } catch (err) {
      showNotice({ type: 'err', text: `Lien de partage impossible à générer : ${describeConfigError(err)}` });
      return;
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API indisponible');
      await navigator.clipboard.writeText(url);
      setShareFallback(null);
      setSharedLink(true);
      window.setTimeout(() => setSharedLink(false), 2000);
      showNotice({
        type: 'ok',
        text: includeContextInLink
          ? 'Lien copié, contexte projet inclus. Toute la config est dans l’URL (zéro stockage local).'
          : 'Lien copié, sans contexte projet. Toute la config est dans l’URL (zéro stockage local).',
      });
    } catch {
      setSharedLink(false);
      setShareFallback({ url, config, projectContext, includeContext: includeContextInLink });
      showNotice({
        type: 'err',
        text: 'Le navigateur a refusé l’accès au presse-papiers : copiez le lien affiché ci-dessous (Ctrl+C).',
      });
    }
  };

  const handleExportJson = () => {
    let json: string;
    try {
      json = serializeConfig({ ...config, version: '1.1', projectContext });
    } catch (err) {
      showNotice({ type: 'err', text: `Export impossible : ${describeConfigError(err)}` });
      return;
    }
    const fileName = `takt-config-${orchestrator.id}.json`;
    if (downloadText(json, fileName, 'application/json;charset=utf-8', 'json')) {
      showNotice({ type: 'ok', text: `Config exportée avec le contexte projet (${fileName}).` });
    }
  };

  const handleImportJson = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Réinitialisé tout de suite : le même fichier peut être réimporté.
    event.target.value = '';
    if (!file) return;
    const name = truncate(file.name, 80);
    if (file.size > MAX_IMPORT_BYTES) {
      setIoWarnings(null);
      showNotice({ type: 'err', text: `Import refusé (${name}) : fichier trop volumineux pour une configuration Takt.` });
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      setIoWarnings(null);
      showNotice({ type: 'err', text: `Import refusé (${name}) : lecture du fichier impossible.` });
    };
    reader.onload = () => {
      try {
        const { config: imported, warnings } = parseConfigJsonWithWarnings(String(reader.result ?? ''));
        const hadContext = onImportConfig(imported);
        showNotice({
          type: 'ok',
          text: `Config importée : ${name}${hadContext ? ' (contexte projet restauré)' : ' (contexte projet courant conservé)'}.`,
        });
        setIoWarnings(
          warnings.length > 0
            ? {
                title: `Import corrigé (${warnings.length} avertissement${warnings.length > 1 ? 's' : ''})`,
                items: warnings,
              }
            : null,
        );
      } catch (err) {
        setIoWarnings(null);
        showNotice({ type: 'err', text: `Import refusé (${name}) : ${describeConfigError(err)}` });
      }
    };
    reader.readAsText(file);
  };

  const closeSharePanel = () => {
    setShareOpen(false);
    shareToggleRef.current?.focus();
  };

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

  const alertGroups = useMemo(() => groupAlertsBySeverity(alerts), [alerts]);
  const criticalCount = criticalAlerts.length;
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

  const activePreset = CONFIG_PRESETS.find((p) => p.id === activePresetId);
  const showShareFallback =
    shareFallback !== null &&
    shareFallback.config === config &&
    shareFallback.projectContext === projectContext &&
    shareFallback.includeContext === includeContextInLink;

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
          onClick={applySuggestedLead}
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
          onClick={() => applyFallbackEffort(effort)}
          aria-describedby={`${idBase}-${alert.id}-title`}
          className="inline-flex min-h-8 items-center gap-1 rounded-md border border-current/40 bg-black/30 px-2 py-1 text-[13px] font-semibold transition hover:bg-black/50"
        >
          Passer à {effort}
        </button>
      </div>
    );
  };

  const renderTargetCard = (target: Orchestrator) => {
    const selected = target.id === orchestrator.id;
    return (
      <button
        key={target.id}
        type="button"
        aria-pressed={selected}
        onClick={() => update({ orchestratorId: target.id })}
        className={`flex h-full flex-col justify-start rounded-lg border px-3 py-2.5 text-left transition ${
          selected
            ? 'border-action/60 bg-action-surface text-ink shadow-xs'
            : 'border-border-subtle bg-bg text-ink-secondary hover:border-border-strong hover:text-ink'
        }`}
      >
        <div className="text-sm font-semibold">{target.shortName}</div>
        <div
          className={`mt-0.5 font-mono text-xs [overflow-wrap:anywhere] ${
            selected ? 'text-action-text' : 'text-ink-muted'
          }`}
        >
          {target.targetFile.fileName}
        </div>
      </button>
    );
  };

  const renderToolNotice = () => {
    const undo = toolFixUndo && toolFixUndo.applied === config ? toolFixUndo : null;
    const showWarning = tool !== null && (unusableCheckedCount > 0 || toolFix !== null);
    return (
      <div role="status">
        {showWarning && (
          <div className="mt-3 space-y-1.5 rounded-lg border border-warning/40 bg-warning/[0.07] px-3 py-2 text-[13px] text-warning-text">
            {unusableCheckedCount > 0 && (
              <p>
                {unusableCheckedCount > 1
                  ? `${unusableCheckedCount} modèles cochés ne tournent pas dans ${toolName} : le guide les ignore.`
                  : `1 modèle coché ne tourne pas dans ${toolName} : le guide l’ignore.`}{' '}
                Vos réglages sont conservés.
              </p>
            )}
            {toolFix && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span>
                  {toolFix.leadChanged
                    ? `Le Lead ${config.leadModelId} ne tourne pas dans ${toolName}.`
                    : `Aucun modèle de ${toolName} n’est coché.`}
                </span>
                <button
                  type="button"
                  onClick={applyToolFix}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-action/50 bg-action-surface px-3 py-1 text-left font-semibold text-action-text-strong transition hover:border-action"
                >
                  <Crown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {toolFix.leadChanged ? `Prendre ${toolFix.lead.id} comme Lead` : 'Cocher ses modèles'}
                  {toolFix.leadChanged && toolFix.addedModelIds.length > 0 ? ' et cocher ses modèles' : ''}
                </button>
              </div>
            )}
          </div>
        )}
        {undo && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border-strong bg-surface-active px-3 py-1.5 text-[13px] text-ink-strong">
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
              Lead : {undo.applied.leadModelId}, effort {undo.applied.leadEffort}.
            </span>
            <button
              type="button"
              onClick={() => {
                setToolFixUndo(null);
                onChange(undo.previous, true);
              }}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-action/50 bg-action-surface px-3 py-1 font-semibold text-action-text-strong transition hover:border-action"
            >
              <Undo2 className="h-4 w-4" aria-hidden="true" />
              Annuler
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6">
      {/* Démarrage rapide : les presets en 1 clic */}
      <section
        aria-labelledby={ids.presetsTitle}
        className="mb-5 rounded-xl border border-border bg-surface/60 px-4 py-3"
      >
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2
            id={ids.presetsTitle}
            className="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-ink"
          >
            <Sparkles className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
            Démarrage rapide
          </h2>
          <span className="text-[13px] text-ink-muted">
            {activePreset ? (
              <>
                Profil actif : <strong className="text-ink">{activePreset.shortLabel}</strong>
              </>
            ) : (
              'Configuration personnalisée'
            )}{' '}
            · 1 clic pour partir d’un profil, tout reste modifiable ci-dessous.
          </span>
        </div>
        <div role="status">
          {onUndoPreset && activePreset && (
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border-strong bg-surface-active px-3 py-1.5 text-sm text-ink-strong">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 shrink-0 text-ink-secondary" aria-hidden="true" />
                Profil « {activePreset.shortLabel} » appliqué. Vos réglages précédents ont été remplacés.
              </span>
              <button
                type="button"
                onClick={onUndoPreset}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-md border border-action/50 bg-action-surface px-3 py-1 font-semibold text-action-text-strong transition hover:border-action"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                Annuler
              </button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {CONFIG_PRESETS.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onApplyPreset(preset)}
                className={`flex flex-col justify-start rounded-lg border px-3 py-2 text-left transition ${
                  isActive
                    ? 'border-action/60 bg-action-surface shadow-xs'
                    : 'border-border-subtle bg-bg hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">{preset.name}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {preset.id === 'traycer-reference' && (
                      <span className="rounded bg-surface-active px-1.5 py-0.5 text-xs font-medium text-ink-secondary">
                        Réf.
                      </span>
                    )}
                    {isActive && <Check className="h-3.5 w-3.5 text-action" aria-hidden="true" />}
                  </span>
                </div>
                <p className="mt-0.5 text-[13px] leading-snug text-ink-muted">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Pack ZIP en haut de page sous `lg` (colonnes empilées) ; `display:none` à partir de `lg`. */}
      <div className="mb-5 space-y-2 lg:hidden">
        {renderZipButton('flex w-full min-h-11 justify-center px-4 py-2.5 text-base')}
        {criticalCount > 0 && (
          <p className="inline-flex items-start gap-1.5 text-[13px] text-danger-text">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {criticalCount} alerte{criticalCount > 1 ? 's' : ''} critique{criticalCount > 1 ? 's' : ''} : une
              confirmation sera demandée. Détail dans le Détecteur d’angles morts, plus bas.
            </span>
          </p>
        )}
        {ioNotice?.origin === 'zip' && renderNotice(ioNotice, 'flex', 'rounded-lg')}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN — Structured Configurator */}
        <div className="space-y-5 lg:col-span-6 xl:col-span-6">
          {/* 1. Target Orchestrator */}
          <section className="rounded-xl border border-border bg-surface/60 p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
                  01 · {tool ? 'Outil seul' : 'Outil d’orchestration'}
                </span>
                <h2 className="text-lg font-semibold text-ink">
                  {tool ? 'Outil cible' : 'Orchestrateur cible'}
                </h2>
              </div>
              <span className="rounded-md border border-border bg-bg px-2 py-1 font-mono text-[13px] text-ink-strong">
                {orchestrator.targetFile.fileName}
              </span>
            </div>

            <div className="grid grid-cols-2 auto-rows-fr gap-2 sm:grid-cols-4">
              {ORCHESTRATORS.map(renderTargetCard)}
            </div>
            <h3 className="mb-2 mt-3.5 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Sans orchestrateur
            </h3>
            <div className="grid grid-cols-2 auto-rows-fr gap-2 sm:grid-cols-4">
              {STANDALONE_TARGETS.map(renderTargetCard)}
            </div>
            {renderToolNotice()}

            {/* Selected Orchestrator Technical Strip */}
            <div className="mt-3.5 rounded-lg border border-border-subtle bg-bg p-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                  <span className="font-mono text-ink">{orchestrator.targetFile.pathHint}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                  <span>
                    {tool ? 'Relecture' : 'Revue'} :{' '}
                    <code className="font-mono text-ink-strong">
                      {tool && !orchestrator.nativeReview.supported
                        ? 'sous-agent neuf (aucune commande intégrée)'
                        : orchestrator.nativeReview.command}
                    </code>
                  </span>
                </span>
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">
                {orchestrator.targetFile.channelNote}
              </p>
            </div>
          </section>

          {/* 2. Active Harnesses & Models */}
          <section className="rounded-xl border border-border bg-surface/60 p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
                  02 · Abonnements &amp; Pile Active
                </span>
                <h2 className="text-lg font-semibold text-ink">
                  Harnais &amp; Modèles actifs ({activeModels.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSecondaryHarnesses((v) => !v)}
                aria-expanded={showSecondaryHarnesses}
                aria-controls={ids.harnessList}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-active px-2.5 py-1 text-[13px] text-ink-secondary transition hover:border-border-strong hover:text-ink"
              >
                <span>
                  {showSecondaryHarnesses
                    ? 'Masquer'
                    : `+${secondaryHarnesses.length} harnais secondaire${secondaryHarnesses.length > 1 ? 's' : ''}`}
                </span>
                {showSecondaryHarnesses ? (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            <div id={ids.harnessList}>
              {/* Harness Toggle Chips */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {visibleHarnesses.map((harness) => {
                  const enabled = config.enabledHarnesses.includes(harness.id);
                  const style = HARNESS_STYLES[harness.id];
                  const harnessModelCount = activeModels.filter((m) => m.harness === harness.id).length;
                  const totalForHarness = MODELS.filter((m) => m.harness === harness.id).length;

                  return (
                    <button
                      key={harness.id}
                      type="button"
                      aria-pressed={enabled}
                      onClick={() => toggleHarness(harness.id)}
                      className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left transition ${
                        enabled
                          ? style.activeCard
                          : 'border-border-subtle bg-bg opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
                          <span className="text-sm font-semibold text-ink">
                            {harness.name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-ink-muted">
                          {harness.subscriptionLabel}
                        </div>
                        {tool && enabled && !orchestrator.supportedHarnesses.includes(harness.id) && (
                          <div className="mt-0.5 text-xs text-warning-text">Hors {toolName}</div>
                        )}
                      </div>
                      <span className="shrink-0 rounded bg-black/40 px-1.5 py-0.5 text-xs tabular-nums text-ink-secondary">
                        {totalForHarness > 0 ? `${harnessModelCount}/${totalForHarness}` : 'multi-modèles'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Individual Model Checkboxes grouped by visible harnesses */}
              <div className="mt-4 divide-y divide-border-subtle">
                {visibleHarnesses.map((harness) => {
                  const modelsForHarness = MODELS.filter((m) => m.harness === harness.id);
                  if (modelsForHarness.length === 0) return null;
                  const style = HARNESS_STYLES[harness.id];
                  const outsideTool = tool !== null && !orchestrator.supportedHarnesses.includes(harness.id);

                  return (
                    <fieldset
                      key={harness.id}
                      className="py-3 first:pt-0 last:pb-0"
                    >
                      <legend className="sr-only">Modèles du harnais {harness.name}</legend>
                      <div className="mb-2 flex items-center justify-between">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-xs font-medium ${style.pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                          {harness.id}
                        </span>
                        {outsideTool ? (
                          <span className="text-xs text-warning-text">Ne tourne pas dans {toolName}</span>
                        ) : (
                          <span className="text-xs text-ink-muted">{harness.provider}</span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {modelsForHarness.map((model) => {
                          const checked = config.enabledModelIds.includes(model.id);
                          return (
                            <label
                              key={model.id}
                              className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-2.5 py-2 transition ${
                                checked
                                  ? outsideTool
                                    ? 'border-warning/40 bg-warning/[0.07] text-ink-secondary'
                                    : 'border-action/45 bg-action-surface/65 text-ink'
                                  : 'border-border-subtle bg-bg text-ink-muted hover:border-border hover:text-ink-secondary'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleModel(model.id, model.harness)}
                                className="mt-0.5 h-3.5 w-3.5 rounded border-border-strong bg-bg accent-action"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="truncate font-mono text-[13px] font-medium">
                                    {model.id}
                                  </span>
                                  {model.pricingCliffK && (
                                    <span
                                      className="shrink-0 rounded bg-danger/15 px-1 py-0.5 text-xs tabular-nums text-danger-text"
                                      title={`Falaise tarifaire au-delà de ${model.pricingCliffK}K tokens`}
                                    >
                                      &lt;{model.pricingCliffK}K
                                    </span>
                                  )}
                                </div>
                                {checked && outsideTool ? (
                                  <div className="mt-0.5 text-xs text-warning-text">
                                    Inutilisable dans {toolName}
                                  </div>
                                ) : (
                                  <div className="mt-0.5 truncate text-xs tabular-nums text-ink-muted">
                                    Fiable : {model.reliableContextK ? `${model.reliableContextK}K` : 'N/D'} ·{' '}
                                    {model.status === 'recommended'
                                      ? 'Recommandé'
                                      : model.status === 'specialized'
                                        ? 'Spécialisé'
                                        : 'Preview'}
                                  </div>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 3. Lead & Upstream Flow */}
          <section className="rounded-xl border border-border bg-surface/60 p-5">
            <div className="mb-3.5">
              <span className="text-xs font-semibold uppercase tracking-widest text-ink-muted">
                03 · Souveraineté Lead &amp; Amont
              </span>
              <h2 className="text-lg font-semibold text-ink">Lead &amp; Flux amont</h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label htmlFor={ids.lead} className="mb-1 block text-[13px] font-medium text-ink-secondary">
                  {tool ? 'Modèle Lead' : 'Modèle Lead / Orchestrateur'}
                </label>
                <select
                  id={ids.lead}
                  value={config.leadModelId}
                  onChange={(e) => {
                    const nextLead = MODELS.find((m) => m.id === e.target.value);
                    const nextEffort =
                      nextLead && !nextLead.supportedEfforts.includes(config.leadEffort)
                        ? nextLead.defaultEffort
                        : config.leadEffort;
                    update({ leadModelId: e.target.value, leadEffort: nextEffort });
                  }}
                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-sm text-ink focus:border-action"
                >
                  {MODELS.map((m) => {
                    const isActive = config.enabledModelIds.includes(m.id);
                    const effectiveHarness = getEffectiveHarness(m, orchestrator);
                    const isForbidden =
                      effectiveHarness !== null && blockedLeadHarnesses.has(effectiveHarness);
                    return (
                      <option key={m.id} value={m.id}>
                        {m.id} ({m.harness} · Lead {formatScore(m, 'lead')})
                        {!isActive ? ' [inactif]' : ''}
                        {isForbidden ? ` [bloqué ${orchestrator.shortName}]` : ''}
                        {tool && effectiveHarness === null ? ` [hors ${orchestrator.shortName}]` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label htmlFor={ids.effort} className="mb-1 block text-[13px] font-medium text-ink-secondary">
                  Effort du Lead
                </label>
                <select
                  ref={effortSelectRef}
                  id={ids.effort}
                  value={config.leadEffort}
                  onChange={(e) => update({ leadEffort: e.target.value as EffortLevel })}
                  className="w-full rounded-lg border border-border bg-bg px-3 py-2 font-mono text-sm text-ink focus:border-action"
                >
                  {ALL_EFFORTS.map((eff) => {
                    const supported = leadModel ? leadModel.supportedEfforts.includes(eff) : true;
                    const avoided = leadModel?.avoidEfforts.some((a) => a.effort === eff) ?? false;
                    return (
                      <option key={eff} value={eff}>
                        {eff}
                        {!supported ? ' (HTTP 400)' : avoided ? ' (déconseillé)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={config.singleLeadStrict}
                onClick={() => update({ singleLeadStrict: !config.singleLeadStrict })}
                className={`rounded-lg border p-3 text-left transition ${
                  config.singleLeadStrict
                    ? 'border-action/50 bg-action-surface/75'
                    : 'border-border-subtle bg-bg hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">
                    {config.singleLeadStrict ? 'Lead unique (jamais délégué)' : 'Repli Lead autorisé'}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                      config.singleLeadStrict
                        ? 'bg-action/20 text-action-text'
                        : 'bg-info/15 text-info-text'
                    }`}
                  >
                    {config.singleLeadStrict ? 'STRICT' : 'FALLBACK'}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-ink-muted">
                  {config.singleLeadStrict
                    ? isLarge
                      ? hasChantierLeads(orchestrator)
                        ? 'Un seul Lead global, un niveau de leads de chantier autorisé. Fige STATE.md et demande une bascule humaine si bloqué.'
                        : 'Un seul Lead, qui mène les chantiers l’un après l’autre. Fige STATE.md et demande une bascule humaine si bloqué.'
                      : tool
                        ? 'Un seul Lead : fige un HANDOFF.md et demande une bascule humaine si bloqué.'
                        : '0 second orchestrateur A2A : fige un HANDOFF.md et demande bascule humaine si bloqué.'
                    : isLarge
                      ? hasChantierLeads(orchestrator)
                        ? 'Autorise la bascule vers un Lead global de repli actif après mise à jour de STATE.md (un niveau de leads de chantier autorisé).'
                        : 'Autorise la bascule vers un Lead de repli actif après mise à jour de STATE.md.'
                      : 'Autorise la bascule propre vers un Lead de repli actif après écriture de HANDOFF.md.'}
                </p>
              </button>

              <button
                type="button"
                aria-pressed={config.includeUpstreamFlow}
                onClick={() => update({ includeUpstreamFlow: !config.includeUpstreamFlow })}
                className={`rounded-lg border p-3 text-left transition ${
                  config.includeUpstreamFlow
                    ? 'border-action/50 bg-action-surface/75'
                    : 'border-border-subtle bg-bg hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-ink">Section Flux amont</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                      config.includeUpstreamFlow
                        ? 'bg-action/20 text-action-text'
                        : 'bg-surface-active text-ink-muted'
                    }`}
                  >
                    {config.includeUpstreamFlow ? 'INCLUS' : 'OMIS'}
                  </span>
                </div>
                <p className="mt-1 text-[13px] text-ink-muted">
                  Brainstorming parallèle lecture seule, Prompt Building et découpage atomique avant écriture.
                </p>
              </button>
            </div>
          </section>

          {/* 4. Governance & Contract */}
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
              onClick={() => setAdvancedOpen((v) => !v)}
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
        </div>

        {/* RIGHT COLUMN — Viewport-Bounded Sticky Output Studio & Blind-Spot Detector */}
        <div className="space-y-3 lg:sticky lg:top-[calc(var(--takt-header-h)+6px)] lg:col-span-6 lg:flex lg:h-[calc(100vh-var(--takt-header-h)-24px)] lg:flex-col lg:space-y-0 lg:gap-3 lg:overflow-hidden xl:col-span-6">
          {/* Blind-Spot Alerts Panel */}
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
              <div id={ids.alertsList} className="mt-2.5 space-y-2 lg:max-h-[42vh] lg:overflow-y-auto lg:pr-1">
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

          {/* Output Studio Card — Fills remaining viewport height with independent internal scroll */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface/60 shadow-xl">
            {/* Export Bar — pack ZIP (action principale), partage, JSON */}
            <div
              className="shrink-0 border-b border-border-subtle px-3 py-2"
              onKeyDown={(e) => {
                if (e.key === 'Escape' && shareOpen) {
                  e.stopPropagation();
                  closeSharePanel();
                }
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Masqué sous `lg` : le bouton du haut de page prend le relais. */}
                {renderZipButton('hidden lg:inline-flex px-3.5 py-2 text-sm')}

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    ref={shareToggleRef}
                    type="button"
                    onClick={() => setShareOpen((v) => !v)}
                    aria-expanded={shareOpen}
                    aria-controls={ids.sharePanel}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[13px] font-semibold transition ${
                      sharedLink
                        ? 'border-action bg-action text-action-ink'
                        : 'border-action/40 bg-action-surface/75 text-action-text-strong hover:border-action hover:bg-action-surface'
                    }`}
                    title="Partager cette configuration par un lien (#config=..., zéro stockage local)"
                  >
                    {sharedLink ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{sharedLink ? 'Lien copié !' : 'Partager le lien'}</span>
                    {shareOpen ? (
                      <ChevronUp className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3 w-3" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-active px-2.5 py-1.5 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
                    title="Exporter la configuration Takt et le contexte projet en JSON"
                  >
                    {downloadedKey === 'json' ? (
                      <Check className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                    ) : (
                      <FileJson className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                    )}
                    .json
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-active px-2.5 py-1.5 text-[13px] font-medium text-ink-secondary transition hover:border-border-strong hover:text-ink"
                    title="Importer une configuration Takt (.json)"
                  >
                    <Upload className="h-3.5 w-3.5 text-ink-secondary" aria-hidden="true" />
                    Importer
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportJson}
                    className="hidden"
                    aria-label="Fichier de configuration Takt à importer"
                  />
                </div>
              </div>

              {shareOpen && (
                <div
                  id={ids.sharePanel}
                  className="mt-2.5 border-t border-border-subtle pt-2.5"
                >
                  <label htmlFor={ids.shareCheckbox} className="flex cursor-pointer items-start gap-2.5">
                    <input
                      id={ids.shareCheckbox}
                      type="checkbox"
                      checked={includeContextInLink}
                      onChange={(e) => setIncludeContextInLink(e.target.checked)}
                      aria-describedby={ids.shareHint}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-border-strong bg-bg accent-action"
                    />
                    <span className="text-sm font-medium text-ink">
                      Inclure le contexte projet dans le lien partagé
                    </span>
                  </label>
                  <p id={ids.shareHint} className="mt-1 pl-6 text-[13px] text-ink-muted">
                    Le nom du projet, la stack, les répertoires clés et les Non-Goals deviennent lisibles par
                    toute personne qui reçoit le lien.
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-6">
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink()}
                      className="inline-flex items-center gap-1 rounded-md border border-action/50 bg-action-surface px-2.5 py-1 text-[13px] font-semibold text-action-text-strong transition hover:border-action"
                    >
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copier le lien
                    </button>
                    <button
                      type="button"
                      onClick={closeSharePanel}
                      className="rounded-md px-2 py-1 text-[13px] text-ink-muted hover:text-ink"
                    >
                      Fermer
                    </button>
                  </div>
                  {showShareFallback && shareFallback && (
                    <div className="mt-2 pl-6">
                      <label
                        htmlFor={ids.shareFallback}
                        className="mb-0.5 block text-xs font-medium text-warning-text"
                      >
                        Lien à copier manuellement (Ctrl+C)
                      </label>
                      <input
                        ref={shareFallbackInputRef}
                        id={ids.shareFallback}
                        type="text"
                        readOnly
                        value={shareFallback.url}
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full rounded-md border border-warning/40 bg-bg px-2.5 py-1.5 font-mono text-[13px] text-ink focus:border-warning"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>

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

            {ioNotice &&
              renderNotice(
                ioNotice,
                // Notice ZIP : ici seulement à partir de `lg` (sous `lg`, elle s'affiche en haut de page).
                ioNotice.origin === 'zip' ? 'hidden lg:flex' : 'flex',
                'shrink-0 border-b border-border-subtle',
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
                  onClick={() => setIoWarnings(null)}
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
                      aria-controls={ids.projectDrawer}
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
                      id={ids.projectDrawer}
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
              )}
            </div>
          </div>
        </div>
      </div>

      {pendingConfirm && (
        <CriticalConfirmDialog
          alerts={criticalAlerts}
          actionLabel={pendingConfirm.actionLabel}
          confirmLabel={pendingConfirm.confirmLabel}
          onCancel={() => closeConfirm(false)}
          onConfirm={() => closeConfirm(true)}
        />
      )}
    </div>
  );
}
