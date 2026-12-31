import React, { Suspense, lazy, useEffect, useId, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ShieldAlert, Sparkles } from 'lucide-react';
import {
  compileGuide,
  parseConfigJsonWithWarnings,
  serializeConfig,
} from '../engine/compiler';
import {
  compileCompanionDocuments,
  generateHarnessSnippets,
  type CompanionDocumentId,
  type ProjectContextInput,
} from '../engine/companion';
import type { ConfigPreset } from '../engine/presets';
import { buildShareableUrl } from '../engine/urlState';
import type { EffortLevel, GeneratorConfig } from '../types/schema';
import { ChunkErrorBoundary } from './ChunkErrorBoundary';
import { AlertsPanel } from './configurator/AlertsPanel';
import {
  MAX_IMPORT_BYTES,
  describeConfigError,
  pickLeadEffort,
  suggestBestActiveLead,
  truncate,
  type Notice,
  type PendingConfirm,
  type ShareFallback,
} from './configurator/configuratorLogic';
import { CriticalConfirmDialog } from './configurator/CriticalConfirmDialog';
import { ExportBar } from './configurator/ExportBar';
import { GovernanceSection } from './configurator/GovernanceSection';
import { LeadSection } from './configurator/LeadSection';
import { ModelsSection } from './configurator/ModelsSection';
import { OutputStudio } from './configurator/OutputStudio';
import { PresetsSection } from './configurator/PresetsSection';
import { NoticeBanner, ZipButton } from './configurator/shared';
import { TargetSection } from './configurator/TargetSection';
import {
  proposeToolFix,
  resolveCompanionStudioDocs,
  resolveProjectScale,
  type ManualAlertGroupState,
  type OutputTab,
} from './configuratorHelpers';

const GiveConfigDialog = lazy(() => import('./configurator/GiveConfigDialog'));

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
  const [giveOpen, setGiveOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  // Correction appliquée pour un outil seul ; annulable tant que rien d'autre n'a changé.
  const [toolFixUndo, setToolFixUndo] = useState<{
    previous: GeneratorConfig;
    applied: GeneratorConfig;
  } | null>(null);

  const [shareOpen, setShareOpen] = useState(false);
  const [includeContextInLink, setIncludeContextInLink] = useState(false);
  const [shareFallback, setShareFallback] = useState<ShareFallback | null>(null);

  const noticeTimerRef = useRef<number | null>(null);
  const effortSelectRef = useRef<HTMLSelectElement>(null);
  const shareFallbackInputRef = useRef<HTMLInputElement>(null);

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

  const { orchestrator, activeModels, leadModel, alerts } = compiled;
  const leadSuggestion = useMemo(
    () => suggestBestActiveLead(compiled.routableModels, orchestrator),
    [compiled.routableModels, orchestrator],
  );
  const toolFix = useMemo(() => proposeToolFix(config, orchestrator), [config, orchestrator]);

  const update = (patch: Partial<GeneratorConfig>) => {
    onChange({ ...config, ...patch }, true);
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

  const criticalCount = criticalAlerts.length;
  const showShareFallback =
    shareFallback !== null &&
    shareFallback.config === config &&
    shareFallback.projectContext === projectContext &&
    shareFallback.includeContext === includeContextInLink;

  const renderZipButton = (visibilityClass: string) => (
    <ZipButton
      visibilityClass={visibilityClass}
      isLarge={isLarge}
      zipLoading={zipLoading}
      downloaded={downloadedKey === 'zip'}
      onClick={handleZipClick}
    />
  );

  const renderGiveButton = (visibilityClass: string) => (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={(event) =>
        guarded(event, 'donner cette configuration à votre IA', 'Continuer quand même', () => setGiveOpen(true))
      }
      className={`${visibilityClass} items-center gap-1.5 rounded-lg border border-action/40 bg-action-surface/75 font-semibold text-action-text-strong transition hover:border-action hover:bg-action-surface`}
    >
      <Sparkles className="h-4 w-4" aria-hidden="true" />
      Donner cette config à mon IA
    </button>
  );

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6">
      <PresetsSection
        titleId={ids.presetsTitle}
        activePresetId={activePresetId}
        onApplyPreset={onApplyPreset}
        onUndoPreset={onUndoPreset}
      />

      {/* Pack ZIP et don à une IA en haut de page sous `lg` (colonnes empilées) ; `display:none` à partir de `lg`. */}
      <div className="mb-5 space-y-2 lg:hidden">
        {renderZipButton('flex w-full min-h-11 justify-center px-4 py-2.5 text-base')}
        {renderGiveButton('flex w-full min-h-11 justify-center px-4 py-2.5 text-base')}
        {criticalCount > 0 && (
          <p className="inline-flex items-start gap-1.5 text-[13px] text-danger-text">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {criticalCount} alerte{criticalCount > 1 ? 's' : ''} critique{criticalCount > 1 ? 's' : ''} : une
              confirmation sera demandée. Détail dans le Détecteur d’angles morts, plus bas.
            </span>
          </p>
        )}
        {ioNotice?.origin === 'zip' && (
          <NoticeBanner
            notice={ioNotice}
            visibilityClass="flex"
            extraClass="rounded-lg"
            onClose={() => setIoNotice(null)}
          />
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN — Structured Configurator */}
        <div className="space-y-5 lg:col-span-6 xl:col-span-6">
          <TargetSection
            config={config}
            orchestrator={orchestrator}
            update={update}
            toolFix={toolFix}
            toolFixUndo={toolFixUndo}
            onApplyToolFix={applyToolFix}
            onUndoToolFix={(previous) => {
              setToolFixUndo(null);
              onChange(previous, true);
            }}
          />
          <ModelsSection
            harnessListId={ids.harnessList}
            config={config}
            orchestrator={orchestrator}
            activeModels={activeModels}
            showSecondaryHarnesses={showSecondaryHarnesses}
            onToggleSecondaryHarnesses={() => setShowSecondaryHarnesses((v) => !v)}
            update={update}
          />
          <LeadSection
            ids={ids}
            config={config}
            orchestrator={orchestrator}
            leadModel={leadModel}
            isLarge={isLarge}
            effortSelectRef={effortSelectRef}
            update={update}
          />
          <GovernanceSection
            ids={ids}
            config={config}
            orchestrator={orchestrator}
            projectScale={projectScale}
            advancedOpen={advancedOpen}
            onToggleAdvanced={() => setAdvancedOpen((v) => !v)}
            update={update}
          />
        </div>

        {/* RIGHT COLUMN — Viewport-Bounded Sticky Output Studio & Blind-Spot Detector */}
        <div className="space-y-3 lg:sticky lg:top-[calc(var(--takt-header-h)+6px)] lg:col-span-6 lg:flex lg:h-[calc(100vh-var(--takt-header-h)-24px)] lg:flex-col lg:space-y-0 lg:gap-3 lg:overflow-hidden xl:col-span-6">
          <AlertsPanel
            idBase={idBase}
            alertsListId={ids.alertsList}
            config={config}
            compiled={compiled}
            leadSuggestion={leadSuggestion}
            manualAlertGroups={manualAlertGroups}
            setManualAlertGroups={setManualAlertGroups}
            onApplySuggestedLead={applySuggestedLead}
            onApplyFallbackEffort={applyFallbackEffort}
          />

          <OutputStudio
            idBase={idBase}
            ids={ids}
            config={config}
            compiled={compiled}
            projectScale={projectScale}
            outputTab={outputTab}
            setOutputTab={setOutputTab}
            previewMode={previewMode}
            setPreviewMode={setPreviewMode}
            companionSplit={companionSplit}
            setSelectedChantierDocId={setSelectedChantierDocId}
            harnessSnippets={harnessSnippets}
            ioNotice={ioNotice}
            onCloseNotice={() => setIoNotice(null)}
            ioWarnings={ioWarnings}
            onCloseWarnings={() => setIoWarnings(null)}
            project={{ projectContext, onProjectContextChange, projectDrawerOpen, setProjectDrawerOpen }}
            actions={{ copiedKey, downloadedKey, guarded, copyText, downloadText }}
            exportBar={
              <ExportBar
                ids={ids}
                zipButton={renderZipButton('hidden lg:inline-flex px-3.5 py-2 text-sm')}
                giveButton={renderGiveButton('hidden lg:inline-flex px-3 py-2 text-sm')}
                jsonDownloaded={downloadedKey === 'json'}
                onExportJson={handleExportJson}
                onImportJson={handleImportJson}
                share={{
                  open: shareOpen,
                  setOpen: setShareOpen,
                  linkCopied: sharedLink,
                  includeContext: includeContextInLink,
                  setIncludeContext: setIncludeContextInLink,
                  fallback: showShareFallback ? shareFallback : null,
                  fallbackInputRef: shareFallbackInputRef,
                  onCopyLink: handleCopyShareLink,
                }}
              />
            }
          />
        </div>
      </div>

      {giveOpen && (
        <ChunkErrorBoundary
          title="Impossible d’ouvrir « Donner cette config à mon IA »."
          advice="Vérifiez votre connexion. Exportez votre configuration en .json avant de recharger la page."
          wrapperClassName="mt-4"
        >
          <Suspense fallback={<p role="status" className="mt-4 text-center text-sm">Ouverture…</p>}>
            <GiveConfigDialog
              config={config}
              compiled={compiled}
              projectContext={projectContext}
              includeContext={includeContextInLink}
              setIncludeContext={setIncludeContextInLink}
              onDownload={(blob, fileName) => downloadBlob(blob, fileName, 'config-zip')}
              onClose={() => setGiveOpen(false)}
            />
          </Suspense>
        </ChunkErrorBoundary>
      )}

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
