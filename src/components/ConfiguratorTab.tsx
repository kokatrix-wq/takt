import React, { useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FileJson,
  FileText,
  GitBranch,
  Info,
  Link2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Upload,
  Zap,
} from 'lucide-react';
import { MODELS, ORCHESTRATORS, governanceData } from '../data/ssot';
import { compileGuide, parseConfigJson, serializeConfig } from '../engine/compiler';
import {
  DEFAULT_PROJECT_CONTEXT,
  compileHandoffTemplate,
  compileProjectSop,
  generateHarnessSnippets,
  type HarnessSnippet,
  type ProjectContextInput,
  type SopTargetFile,
} from '../engine/companion';
import { buildShareableUrl, encodeConfigToHash } from '../engine/urlState';
import type { EffortLevel, GeneratorConfig, HarnessId } from '../types/schema';
import { HARNESS_STYLES } from './harnessStyles';
import { MarkdownView } from './MarkdownView';

interface ConfiguratorTabProps {
  config: GeneratorConfig;
  onChange: (next: GeneratorConfig, markCustom?: boolean) => void;
}

type OutputTab = 'guide' | 'sop' | 'handoff' | 'snippets';

const ALL_EFFORTS: EffortLevel[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export function ConfiguratorTab({ config, onChange }: ConfiguratorTabProps) {
  const [outputTab, setOutputTab] = useState<OutputTab>('guide');
  const [previewMode, setPreviewMode] = useState<'raw' | 'rendered'>('raw');
  const [showSecondaryHarnesses, setShowSecondaryHarnesses] = useState(false);
  const [alertsExpanded, setAlertsExpanded] = useState(true);
  const [projectContext, setProjectContext] = useState<ProjectContextInput>(DEFAULT_PROJECT_CONTEXT);
  const [projectDrawerOpen, setProjectDrawerOpen] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<string | null>(null);
  const [sharedLink, setSharedLink] = useState(false);
  const [ioNotice, setIoNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const compiled = useMemo(() => compileGuide(config), [config]);
  const projectSop = useMemo(
    () => compileProjectSop(config, compiled, projectContext),
    [config, compiled, projectContext],
  );
  const handoffDoc = useMemo(
    () => compileHandoffTemplate(config, compiled, projectContext),
    [config, compiled, projectContext],
  );
  const harnessSnippets = useMemo(
    () => generateHarnessSnippets(config, compiled),
    [config, compiled],
  );

  const { orchestrator, activeModels, leadModel, routing, crossReview, alerts } = compiled;

  const activeDoc =
    outputTab === 'sop'
      ? {
          fileName: projectSop.fileName,
          pathHint: projectSop.pathHint,
          badge: 'SOP Workers',
          markdown: projectSop.markdown,
          metrics: projectSop.metrics,
        }
      : outputTab === 'handoff'
        ? {
            fileName: handoffDoc.fileName,
            pathHint: handoffDoc.pathHint,
            badge: 'Passation',
            markdown: handoffDoc.markdown,
            metrics: handoffDoc.metrics,
          }
        : {
            fileName: compiled.fileName,
            pathHint: orchestrator.targetFile.pathHint,
            badge: config.density === 'token-golf' ? 'Token-Golf' : 'Documenté',
            markdown: compiled.markdown,
            metrics: compiled.metrics,
          };

  const primaryHarnesses = governanceData.harnesses.filter((h) => h.tier === 'primary');
  const secondaryHarnesses = governanceData.harnesses.filter((h) => h.tier === 'secondary');
  const visibleHarnesses = showSecondaryHarnesses
    ? governanceData.harnesses
    : [
        ...primaryHarnesses,
        ...secondaryHarnesses.filter((h) => config.enabledHarnesses.includes(h.id)),
      ];

  const update = (patch: Partial<GeneratorConfig>) => {
    onChange({ ...config, ...patch }, true);
  };

  const updateProject = (patch: Partial<ProjectContextInput>) => {
    setProjectContext((prev) => ({ ...prev, ...patch }));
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

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      setIoNotice({ type: 'err', text: 'Impossible de copier dans le presse-papiers.' });
      setTimeout(() => setIoNotice(null), 2600);
    }
  };

  const downloadFile = (content: string, fileName: string, mime: string, key: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDownloadedKey(key);
    setTimeout(() => setDownloadedKey((curr) => (curr === key ? null : curr)), 1800);
  };

  const handleShareUrl = async () => {
    try {
      const hash = encodeConfigToHash(config);
      window.history.replaceState(null, '', hash);
      const shareUrl = buildShareableUrl(config, window.location.href);
      await navigator.clipboard.writeText(shareUrl);
      setSharedLink(true);
      setIoNotice({
        type: 'ok',
        text: 'Lien de partage copié ! Toute la config est dans l’URL (zéro stockage local).',
      });
      setTimeout(() => setSharedLink(false), 2000);
      setTimeout(() => setIoNotice(null), 3200);
    } catch {
      setIoNotice({
        type: 'ok',
        text: 'URL mise à jour dans la barre d’adresse — copiez-la directement pour partager.',
      });
      setTimeout(() => setIoNotice(null), 3200);
    }
  };

  const handleExportJson = () => {
    const json = serializeConfig(config);
    downloadFile(json, `takt-config-${orchestrator.id}.json`, 'application/json;charset=utf-8', 'json');
    setIoNotice({ type: 'ok', text: `Config exportée (takt-config-${orchestrator.id}.json)` });
    setTimeout(() => setIoNotice(null), 2600);
  };

  const handleImportJson = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = parseConfigJson(String(reader.result ?? ''));
        onChange(imported, true);
        setIoNotice({ type: 'ok', text: `Config importée : ${file.name}` });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Format JSON invalide';
        setIoNotice({ type: 'err', text: `Import refusé : ${msg.slice(0, 110)}` });
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
        setTimeout(() => setIoNotice(null), 3500);
      }
    };
    reader.readAsText(file);
  };

  const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;

  const healthColors = {
    green: {
      badge: 'border-[#00c37b]/40 bg-[#0f301f] text-[#5ee9b5]',
      bar: 'bg-[#00c37b]',
    },
    amber: {
      badge: 'border-[#fcbb00]/40 bg-[#fcbb00]/12 text-[#ffd236]',
      bar: 'bg-[#fcbb00]',
    },
    red: {
      badge: 'border-[#ff6568]/45 bg-[#ff6568]/15 text-[#ff8f91]',
      bar: 'bg-[#ff6568]',
    },
  }[activeDoc.metrics.healthLevel];

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN — Structured Configurator */}
        <div className="space-y-5 lg:col-span-6 xl:col-span-6">
          {/* 1. Target Orchestrator */}
          <section className="rounded-xl border border-white/[0.1] bg-[#121513] p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#00c37b]">
                  01 · Outil d’orchestration
                </span>
                <h2 className="text-sm font-semibold text-[#f5f5f5]">Orchestrateur cible</h2>
              </div>
              <span className="rounded-md border border-white/[0.1] bg-[#0b0e0c] px-2 py-1 font-mono text-[11px] text-[#5ee9b5]">
                {orchestrator.targetFile.fileName}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ORCHESTRATORS.map((orch) => {
                const selected = orch.id === orchestrator.id;
                return (
                  <button
                    key={orch.id}
                    type="button"
                    onClick={() => update({ orchestratorId: orch.id })}
                    className={`rounded-lg border px-3 py-2.5 text-left transition ${
                      selected
                        ? 'border-[#00c37b]/60 bg-[#0f301f] text-[#f5f5f5] shadow-xs'
                        : 'border-white/[0.08] bg-[#0b0e0c] text-[#d6dbd7] hover:border-white/[0.18] hover:text-[#f5f5f5]'
                    }`}
                  >
                    <div className="truncate text-xs font-semibold">{orch.shortName}</div>
                    <div
                      className={`mt-0.5 truncate font-mono text-[10px] ${
                        selected ? 'text-[#5ee9b5]' : 'text-[#a0a7a2]'
                      }`}
                    >
                      {orch.targetFile.fileName}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Orchestrator Technical Strip */}
            <div className="mt-3.5 rounded-lg border border-white/[0.08] bg-[#0b0e0c] p-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#d6dbd7]">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-[#00c37b]" />
                  <span className="font-mono text-[#f5f5f5]">{orchestrator.targetFile.pathHint}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-[#5ee9b5]" />
                  <span>
                    Revue : <code className="text-[#ffd236]">{orchestrator.nativeReview.command}</code>
                  </span>
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-[#a0a7a2]">
                {orchestrator.targetFile.channelNote}
              </p>
            </div>
          </section>

          {/* 2. Active Harnesses & Models */}
          <section className="rounded-xl border border-white/[0.1] bg-[#121513] p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#00c37b]">
                  02 · Abonnements &amp; Pile Active
                </span>
                <h2 className="text-sm font-semibold text-[#f5f5f5]">
                  Harnais &amp; Modèles actifs ({activeModels.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSecondaryHarnesses((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-[#1d201e] px-2.5 py-1 text-[11px] text-[#d6dbd7] transition hover:border-white/25 hover:text-[#f5f5f5]"
              >
                <span>{showSecondaryHarnesses ? 'Masquer' : '+7 harnais secondaires'}</span>
                {showSecondaryHarnesses ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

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
                    onClick={() => toggleHarness(harness.id)}
                    className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 text-left transition ${
                      enabled
                        ? style.activeCard
                        : 'border-white/[0.08] bg-[#0b0e0c] opacity-70 hover:opacity-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
                        <span className="truncate text-xs font-semibold text-[#f5f5f5]">
                          {harness.name}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-[#a0a7a2]">
                        {harness.subscriptionLabel}
                      </div>
                    </div>
                    <span className="shrink-0 rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-[#d6dbd7]">
                      {harnessModelCount}/{totalForHarness}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Individual Model Checkboxes grouped by visible harnesses */}
            <div className="mt-4 space-y-3">
              {visibleHarnesses.map((harness) => {
                const modelsForHarness = MODELS.filter((m) => m.harness === harness.id);
                if (modelsForHarness.length === 0) return null;
                const style = HARNESS_STYLES[harness.id];

                return (
                  <div
                    key={harness.id}
                    className="rounded-lg border border-white/[0.07] bg-[#0b0e0c] p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${style.pill}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                        {harness.id}
                      </span>
                      <span className="text-[10px] text-[#717873]">{harness.provider}</span>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {modelsForHarness.map((model) => {
                        const checked = config.enabledModelIds.includes(model.id);
                        return (
                          <label
                            key={model.id}
                            className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-2.5 py-2 transition ${
                              checked
                                ? 'border-[#00c37b]/35 bg-[#121513] text-[#f5f5f5]'
                                : 'border-transparent bg-white/[0.02] text-[#a0a7a2] hover:bg-white/[0.04]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleModel(model.id, model.harness)}
                              className="mt-0.5 h-3.5 w-3.5 rounded border-white/20 bg-[#0b0e0c] accent-[#00c37b]"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate font-mono text-[11px] font-medium">
                                  {model.id}
                                </span>
                                {model.pricingCliffK && (
                                  <span
                                    className="shrink-0 rounded bg-[#ff6568]/15 px-1 py-0.2 font-mono text-[9px] text-[#ff8f91]"
                                    title={`Falaise tarifaire au-delà de ${model.pricingCliffK}K tokens`}
                                  >
                                    &lt;{model.pricingCliffK}K
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 truncate text-[10px] text-[#a0a7a2]">
                                Fiable : {model.reliableContextK ? `${model.reliableContextK}K` : 'N/D'} ·{' '}
                                {model.status === 'recommended'
                                  ? 'Recommandé'
                                  : model.status === 'specialized'
                                    ? 'Spécialisé'
                                    : 'Preview'}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Lead & Upstream Flow */}
          <section className="rounded-xl border border-white/[0.1] bg-[#121513] p-5">
            <div className="mb-3.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#00c37b]">
                03 · Souveraineté Lead &amp; Amont
              </span>
              <h2 className="text-sm font-semibold text-[#f5f5f5]">Lead &amp; Flux amont</h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-[#d6dbd7]">
                  Modèle Lead / Orchestrateur
                </label>
                <select
                  value={config.leadModelId}
                  onChange={(e) => {
                    const nextLead = MODELS.find((m) => m.id === e.target.value);
                    const nextEffort =
                      nextLead && !nextLead.supportedEfforts.includes(config.leadEffort)
                        ? nextLead.defaultEffort
                        : config.leadEffort;
                    update({ leadModelId: e.target.value, leadEffort: nextEffort });
                  }}
                  className="w-full rounded-lg border border-white/[0.14] bg-[#0b0e0c] px-3 py-2 font-mono text-xs text-[#f5f5f5] outline-none focus:border-[#00c37b]"
                >
                  {MODELS.map((m) => {
                    const isActive = config.enabledModelIds.includes(m.id);
                    const isForbidden = orchestrator.forbiddenLeadHarnesses.some(
                      (f) => f.harness === m.harness && f.severity === 'block',
                    );
                    return (
                      <option key={m.id} value={m.id}>
                        {m.id} ({m.harness} · Lead {m.scores.lead}/5)
                        {!isActive ? ' [inactif]' : ''}
                        {isForbidden ? ` [bloqué ${orchestrator.shortName}]` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[#d6dbd7]">
                  Effort du Lead
                </label>
                <select
                  value={config.leadEffort}
                  onChange={(e) => update({ leadEffort: e.target.value as EffortLevel })}
                  className="w-full rounded-lg border border-white/[0.14] bg-[#0b0e0c] px-3 py-2 font-mono text-xs text-[#f5f5f5] outline-none focus:border-[#00c37b]"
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
                onClick={() => update({ singleLeadStrict: !config.singleLeadStrict })}
                className={`rounded-lg border p-3 text-left transition ${
                  config.singleLeadStrict
                    ? 'border-[#00c37b]/50 bg-[#0f301f]/75'
                    : 'border-white/[0.1] bg-[#0b0e0c] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#f5f5f5]">
                    {config.singleLeadStrict ? 'Lead unique (jamais délégué)' : 'Repli Lead autorisé'}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      config.singleLeadStrict
                        ? 'bg-[#00c37b]/20 text-[#5ee9b5]'
                        : 'bg-[#00bcfe]/15 text-[#7dd3fc]'
                    }`}
                  >
                    {config.singleLeadStrict ? 'STRICT' : 'FALLBACK'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#a0a7a2]">
                  {config.singleLeadStrict
                    ? '0 second orchestrateur A2A : fige un HANDOFF.md et demande bascule humaine si bloqué.'
                    : 'Autorise la bascule propre vers un Lead de repli actif après écriture de HANDOFF.md.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => update({ includeUpstreamFlow: !config.includeUpstreamFlow })}
                className={`rounded-lg border p-3 text-left transition ${
                  config.includeUpstreamFlow
                    ? 'border-[#00c37b]/50 bg-[#0f301f]/75'
                    : 'border-white/[0.1] bg-[#0b0e0c] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#f5f5f5]">Section Flux amont</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      config.includeUpstreamFlow
                        ? 'bg-[#00c37b]/20 text-[#5ee9b5]'
                        : 'bg-white/10 text-[#a0a7a2]'
                    }`}
                  >
                    {config.includeUpstreamFlow ? 'INCLUS' : 'OMIS'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#a0a7a2]">
                  Brainstorming parallèle lecture seule, Prompt Building et découpage atomique avant écriture.
                </p>
              </button>
            </div>
          </section>

          {/* 4. Governance & Contract */}
          <section className="rounded-xl border border-white/[0.1] bg-[#121513] p-5">
            <div className="mb-3.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#00c37b]">
                04 · Gouvernance &amp; Contrat
              </span>
              <h2 className="text-sm font-semibold text-[#f5f5f5]">Densité, Isolation &amp; Garde-fous</h2>
            </div>

            {/* Density Selector */}
            <div className="mb-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => update({ density: 'token-golf' })}
                className={`rounded-lg border p-3 text-left transition ${
                  config.density === 'token-golf'
                    ? 'border-[#00c37b]/60 bg-[#0f301f]/80'
                    : 'border-white/[0.1] bg-[#0b0e0c] hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f5f5f5]">
                  <Zap className="h-3.5 w-3.5 text-[#00c37b]" />
                  Token-Golf (Ultra-compact)
                </div>
                <p className="mt-1 text-[11px] text-[#a0a7a2]">
                  ~30–55 lignes, fidèle au guide de référence, préserve le budget attentionnel du Lead.
                </p>
              </button>

              <button
                type="button"
                onClick={() => update({ density: 'documented' })}
                className={`rounded-lg border p-3 text-left transition ${
                  config.density === 'documented'
                    ? 'border-[#00c37b]/60 bg-[#0f301f]/80'
                    : 'border-white/[0.1] bg-[#0b0e0c] hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#f5f5f5]">
                  <FileText className="h-3.5 w-3.5 text-[#5ee9b5]" />
                  Documenté (Équipe / Lisible)
                </div>
                <p className="mt-1 text-[11px] text-[#a0a7a2]">
                  Prose structurée, rationales explicites et section dédiée d’adaptation {orchestrator.shortName}.
                </p>
              </button>
            </div>

            {/* Contract Toggles */}
            <div className="space-y-2">
              {[
                {
                  key: 'includeWorktreeIsolation' as const,
                  title: 'Isolation worktree stricte (1:1:1:1)',
                  desc: '1 worker = 1 worktree = 1 modèle = 1 effort (0 swap en vol) + merge séquentiel.',
                },
                {
                  key: 'includeRetryLadder' as const,
                  title: 'Échelle de retry (1→même · 2→escalade · 3→humain)',
                  desc: 'Stoppe les boucles de sur-consommation et force HANDOFF.md au 3e échec.',
                },
                {
                  key: 'includeCrossReview' as const,
                  title: 'Revue croisée multi-harnais (harnais_auditeur ≠ harnais_worker)',
                  desc: `Agent vierge en lecture seule sur Existing worktree (${orchestrator.nativeReview.command}), 0 résumé worker.`,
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
                <label
                  key={item.key}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/[0.07] bg-[#0b0e0c] px-3 py-2.5 transition hover:border-white/[0.16]"
                >
                  <input
                    type="checkbox"
                    checked={config[item.key]}
                    onChange={(e) => update({ [item.key]: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#0b0e0c] accent-[#00c37b]"
                  />
                  <div>
                    <div className="text-xs font-medium text-[#f5f5f5]">{item.title}</div>
                    <div className="text-[11px] text-[#a0a7a2]">{item.desc}</div>
                  </div>
                </label>
              ))}

              {/* Nested option for Cross-Review Explicit Approval */}
              {config.includeCrossReview && (
                <label className="ml-6 flex cursor-pointer items-start gap-3 rounded-lg border border-[#fcbb00]/30 bg-[#fcbb00]/[0.07] px-3 py-2">
                  <input
                    type="checkbox"
                    checked={config.requireExplicitReviewApproval}
                    onChange={(e) => update({ requireExplicitReviewApproval: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#0b0e0c] accent-[#fcbb00]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-[#ffd236]">
                      Accord explicite utilisateur obligatoire avant tout lancement
                    </div>
                    <div className="text-[11px] text-[#ffd236]/75">
                      Interdit tout lancement automatique d’agent auditeur coûteux sans validation humaine.
                    </div>
                  </div>
                </label>
              )}
            </div>

            {/* Done Checks Command */}
            <div className="mt-4">
              <label className="mb-1 block text-[11px] font-medium text-[#d6dbd7]">
                Commande de preuves déterministes (Done Checks)
              </label>
              <input
                type="text"
                value={config.customDoneChecksCmd}
                onChange={(e) => update({ customDoneChecksCmd: e.target.value })}
                className="w-full rounded-lg border border-white/[0.14] bg-[#0b0e0c] px-3 py-2 font-mono text-xs text-[#5ee9b5] outline-none focus:border-[#00c37b]"
                placeholder="npm run lint && npm run typecheck && npm run test && npm run build"
              />
            </div>
          </section>

          {/* Dynamic Routing Summary Table */}
          <section className="rounded-xl border border-white/[0.1] bg-[#121513] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#a0a7a2]">
                  Compilation temps réel
                </span>
                <h2 className="text-sm font-semibold text-[#f5f5f5]">
                  Répartition calculée (5 familles pérennes + Auditeurs)
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#5ee9b5]">
                {crossReview.possible ? `${crossReview.pairs.length} paires inter-harnais` : 'Mono-harnais'}
              </span>
            </div>

            <div className="space-y-1.5">
              {routing.map((row) => {
                const hStyle = row.primary ? HARNESS_STYLES[row.primary.harness] : null;
                return (
                  <div
                    key={row.familyId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-[#0b0e0c] px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-[#e8ece9]">{row.familyLabel}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {row.primary && hStyle ? (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] ${hStyle.pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${hStyle.dot}`} />
                          {row.primary.id} ({row.primaryEffort})
                        </span>
                      ) : (
                        <span className="rounded bg-[#ff6568]/15 px-2 py-0.5 font-mono text-[11px] text-[#ff8f91]">
                          Aucun modèle
                        </span>
                      )}
                      {row.degraded && (
                        <span className="rounded border border-[#fcbb00]/35 bg-[#fcbb00]/15 px-1.5 py-0.5 text-[10px] text-[#ffd236]">
                          {row.degradationNote}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN — Viewport-Bounded Sticky Output Studio & Blind-Spot Detector */}
        <div className="space-y-3 lg:sticky lg:top-[70px] lg:col-span-6 lg:flex lg:h-[calc(100vh-88px)] lg:flex-col lg:space-y-0 lg:gap-3 lg:overflow-hidden xl:col-span-6">
          {/* Blind-Spot Alerts Panel */}
          <div className="shrink-0 rounded-xl border border-white/[0.1] bg-[#121513] px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {criticalCount > 0 ? (
                  <ShieldAlert className="h-4 w-4 text-[#ff6568]" />
                ) : warningCount > 0 ? (
                  <AlertTriangle className="h-4 w-4 text-[#fcbb00]" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-[#00c37b]" />
                )}
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#f5f5f5]">
                  Détecteur d’angles morts
                </h2>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[10px]">
                {criticalCount > 0 && (
                  <span className="rounded-full border border-[#ff6568]/45 bg-[#ff6568]/15 px-2 py-0.5 text-[#ff8f91]">
                    {criticalCount} critique{criticalCount > 1 ? 's' : ''}
                  </span>
                )}
                {warningCount > 0 && (
                  <span className="rounded-full border border-[#fcbb00]/40 bg-[#fcbb00]/15 px-2 py-0.5 text-[#ffd236]">
                    {warningCount} alerte{warningCount > 1 ? 's' : ''}
                  </span>
                )}
                {criticalCount === 0 && warningCount === 0 && (
                  <span className="rounded-full border border-[#00c37b]/40 bg-[#0f301f] px-2 py-0.5 text-[#5ee9b5]">
                    0 angle mort critique
                  </span>
                )}
                {alerts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAlertsExpanded((v) => !v)}
                    className="ml-1 inline-flex items-center gap-0.5 rounded border border-white/[0.12] bg-[#1d201e] px-1.5 py-0.5 font-sans text-[10px] text-[#d6dbd7] hover:border-white/25 hover:text-[#f5f5f5]"
                    aria-label={alertsExpanded ? 'Réduire les alertes' : 'Afficher les alertes'}
                  >
                    {alertsExpanded ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {alerts.length === 0 ? (
              <p className="mt-2 rounded-lg border border-[#00c37b]/25 bg-[#0f301f]/55 px-3 py-1.5 text-[11px] text-[#a4f4cf]">
                Configuration équilibrée : Lead compatible avec {orchestrator.shortName}, revue croisée inter-harnais active, couverture UI/Visuel et Joker &gt;250K assurée.
              </p>
            ) : (
              alertsExpanded && (
                <div className="mt-2 max-h-32 space-y-2 overflow-y-auto pr-1">
                  {alerts.map((alert) => {
                    const tone =
                      alert.severity === 'critical'
                        ? 'border-[#ff6568]/40 bg-[#ff6568]/[0.1] text-[#ff8f91]'
                        : alert.severity === 'warning'
                          ? 'border-[#fcbb00]/35 bg-[#fcbb00]/[0.08] text-[#ffd236]'
                          : 'border-[#00bcfe]/30 bg-[#00bcfe]/[0.08] text-[#7dd3fc]';
                    const Icon =
                      alert.severity === 'critical'
                        ? AlertOctagon
                        : alert.severity === 'warning'
                          ? AlertTriangle
                          : Info;
                    return (
                      <div key={alert.id} className={`rounded-lg border px-3 py-2 text-xs ${tone}`}>
                        <div className="flex items-start gap-2">
                          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1 font-semibold">
                              <span>{alert.title}</span>
                              {alert.issueRef && (
                                <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[10px]">
                                  {alert.issueRef}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] opacity-90">{alert.detail}</p>
                            <p className="mt-1 text-[11px] font-medium">→ {alert.remediation}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>

          {/* Output Studio Card — Fills remaining viewport height with independent internal scroll */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.1] bg-[#121513] shadow-xl">
            {/* 4-Tab Output Switcher + Share Link Button */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#1d201e] px-3 py-2">
              <div
                className="flex flex-wrap items-center gap-1"
                role="tablist"
                aria-label="Fichiers générés par Takt"
              >
                {[
                  { id: 'guide' as const, label: 'Guide Lead', icon: FileText },
                  { id: 'sop' as const, label: 'SOP Projet', icon: FileCode2 },
                  { id: 'handoff' as const, label: 'HANDOFF.md', icon: ArrowRightLeft },
                  {
                    id: 'snippets' as const,
                    label: 'Snippets',
                    icon: Terminal,
                    count: harnessSnippets.length,
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = outputTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setOutputTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        active
                          ? 'bg-[#0f301f] text-[#f5f5f5] ring-1 ring-[#00c37b]/50'
                          : 'text-[#a0a7a2] hover:bg-white/[0.05] hover:text-[#f5f5f5]'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#00c37b]' : 'text-[#a0a7a2]'}`} />
                      <span>{tab.label}</span>
                      {'count' in tab && typeof tab.count === 'number' && (
                        <span
                          className={`rounded-full px-1.5 py-0.2 font-mono text-[9px] ${
                            active
                              ? 'bg-[#00c37b]/25 text-[#a4f4cf]'
                              : 'bg-white/10 text-[#d6dbd7]'
                          }`}
                        >
                          {tab.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleShareUrl}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  sharedLink
                    ? 'border-[#00c37b] bg-[#00c37b] text-[#010f07]'
                    : 'border-[#00c37b]/40 bg-[#0f301f]/75 text-[#a4f4cf] hover:border-[#00c37b] hover:bg-[#0f301f]'
                }`}
                title="Copier un lien contenant cette configuration complète dans l'URL (#config=..., zéro stockage local)"
              >
                {sharedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>{sharedLink ? 'Lien copié !' : 'Partager le lien'}</span>
              </button>
            </div>

            {/* Collapsible Project Context Bar (only on SOP Projet & HANDOFF.md) */}
            {(outputTab === 'sop' || outputTab === 'handoff') && (
              <div className="shrink-0 border-b border-white/[0.08] bg-[#0b0e0c] px-4 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-[#a0a7a2]">
                      Projet : <strong className="text-[#f5f5f5]">{projectContext.projectName}</strong>
                    </span>
                    {outputTab === 'sop' && (
                      <div className="inline-flex items-center rounded-md border border-white/[0.12] bg-[#121513] p-0.5 font-mono text-[10px]">
                        {(['AGENTS.md', 'CLAUDE.md'] as SopTargetFile[]).map((target) => (
                          <button
                            key={target}
                            type="button"
                            onClick={() => updateProject({ sopTarget: target })}
                            className={`rounded px-2 py-0.5 transition ${
                              projectContext.sopTarget === target
                                ? 'bg-[#00c37b] font-semibold text-[#010f07]'
                                : 'text-[#a0a7a2] hover:text-[#f5f5f5]'
                            }`}
                          >
                            {target}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setProjectDrawerOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-[#121513] px-2 py-1 text-[11px] font-medium text-[#d6dbd7] transition hover:border-[#00c37b]/50 hover:text-[#f5f5f5]"
                  >
                    <SlidersHorizontal className="h-3 w-3 text-[#00c37b]" />
                    <span>{projectDrawerOpen ? 'Masquer le contexte' : 'Personnaliser'}</span>
                    {projectDrawerOpen ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                </div>

                {projectDrawerOpen && (
                  <div className="mt-2.5 grid grid-cols-1 gap-2 border-t border-white/[0.07] pt-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-0.5 block text-[10px] font-medium text-[#a0a7a2]">
                        Nom du projet
                      </label>
                      <input
                        type="text"
                        value={projectContext.projectName}
                        onChange={(e) => updateProject({ projectName: e.target.value })}
                        className="w-full rounded-md border border-white/[0.12] bg-[#121513] px-2.5 py-1.5 text-xs text-[#f5f5f5] outline-none focus:border-[#00c37b]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10px] font-medium text-[#a0a7a2]">
                        Stack technique
                      </label>
                      <input
                        type="text"
                        value={projectContext.stackSummary}
                        onChange={(e) => updateProject({ stackSummary: e.target.value })}
                        className="w-full rounded-md border border-white/[0.12] bg-[#121513] px-2.5 py-1.5 text-xs text-[#f5f5f5] outline-none focus:border-[#00c37b]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10px] font-medium text-[#a0a7a2]">
                        Répertoires clés
                      </label>
                      <input
                        type="text"
                        value={projectContext.keyPaths}
                        onChange={(e) => updateProject({ keyPaths: e.target.value })}
                        className="w-full rounded-md border border-white/[0.12] bg-[#121513] px-2.5 py-1.5 text-xs text-[#f5f5f5] outline-none focus:border-[#00c37b]"
                      />
                    </div>
                    <div>
                      <label className="mb-0.5 block text-[10px] font-medium text-[#a0a7a2]">
                        Interdits / Non-Goals
                      </label>
                      <input
                        type="text"
                        value={projectContext.nonGoals}
                        onChange={(e) => updateProject({ nonGoals: e.target.value })}
                        className="w-full rounded-md border border-white/[0.12] bg-[#121513] px-2.5 py-1.5 text-xs text-[#f5f5f5] outline-none focus:border-[#00c37b]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* MARKDOWN OUTPUT MODE (Guide Lead, SOP Projet, HANDOFF.md) */}
            {outputTab !== 'snippets' ? (
              <>
                {/* File Header + Raw/Rendered Toggle */}
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#121513] px-4 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-mono text-xs font-semibold text-[#f5f5f5]">
                      {activeDoc.fileName}
                    </span>
                    <span className="rounded border border-white/[0.1] bg-[#1d201e] px-1.5 py-0.5 font-mono text-[10px] text-[#5ee9b5]">
                      {activeDoc.badge}
                    </span>
                  </div>

                  <div className="flex items-center rounded-lg border border-white/[0.1] bg-[#0b0e0c] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('raw')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                        previewMode === 'raw'
                          ? 'bg-[#1d201e] text-[#f5f5f5]'
                          : 'text-[#a0a7a2] hover:text-[#f5f5f5]'
                      }`}
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      Markdown brut
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('rendered')}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                        previewMode === 'rendered'
                          ? 'bg-[#1d201e] text-[#f5f5f5]'
                          : 'text-[#a0a7a2] hover:text-[#f5f5f5]'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Aperçu rendu
                    </button>
                  </div>
                </div>

                {/* Live Counters & Anti-Context-Rot Health Gauge */}
                <div className="shrink-0 border-b border-white/[0.07] bg-[#0b0e0c] px-4 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
                      <span className="text-[#d6dbd7]">
                        <strong className="text-[#f5f5f5]">{activeDoc.metrics.lineCount}</strong> lignes
                      </span>
                      <span className="text-[#717873]">·</span>
                      <span className="text-[#d6dbd7]">
                        ~<strong className="text-[#5ee9b5]">{activeDoc.metrics.estimatedTokensO200k}</strong> tok{' '}
                        <span className="text-[#717873]">(o200k)</span>
                      </span>
                      <span className="text-[#717873]">·</span>
                      <span className="text-[#d6dbd7]">
                        ~<strong className="text-[#ffd236]">{activeDoc.metrics.estimatedTokensClaude}</strong> tok{' '}
                        <span className="text-[#717873]">(Claude +35%)</span>
                      </span>
                      <span className="text-[#717873]">·</span>
                      <span className="text-[#a0a7a2]">
                        {(activeDoc.metrics.byteSize / 1024).toFixed(2)} Ko
                      </span>
                    </div>

                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${healthColors.badge}`}
                    >
                      {activeDoc.metrics.healthLabel}
                    </span>
                  </div>

                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${healthColors.bar}`}
                      style={{ width: `${Math.max(8, activeDoc.metrics.healthPercent)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#a0a7a2]">{activeDoc.metrics.healthReason}</p>
                </div>

                {/* Action Toolbar */}
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#121513] px-4 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(activeDoc.markdown, `doc-${outputTab}`)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#00c37b] px-3 py-1.5 text-xs font-semibold text-[#010f07] transition hover:bg-[#00d294]"
                    >
                      {copiedKey === `doc-${outputTab}` ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedKey === `doc-${outputTab}` ? 'Copié !' : 'Copier le .md'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadFile(
                          activeDoc.markdown,
                          activeDoc.fileName,
                          'text/markdown;charset=utf-8',
                          `doc-${outputTab}`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#00c37b]/40 bg-[#0f301f]/70 px-3 py-1.5 text-xs font-medium text-[#a4f4cf] transition hover:border-[#00c37b] hover:bg-[#0f301f]"
                    >
                      {downloadedKey === `doc-${outputTab}` ? (
                        <Check className="h-3.5 w-3.5 text-[#5ee9b5]" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {downloadedKey === `doc-${outputTab}`
                        ? 'Téléchargé'
                        : `Télécharger ${activeDoc.fileName}`}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#1d201e] px-2.5 py-1.5 text-[11px] font-medium text-[#d6dbd7] transition hover:border-white/25 hover:text-[#f5f5f5]"
                      title="Exporter la configuration Takt en JSON"
                    >
                      <FileJson className="h-3.5 w-3.5 text-[#5ee9b5]" />
                      .json
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] bg-[#1d201e] px-2.5 py-1.5 text-[11px] font-medium text-[#d6dbd7] transition hover:border-white/25 hover:text-[#f5f5f5]"
                      title="Importer une configuration Takt (.json)"
                    >
                      <Upload className="h-3.5 w-3.5 text-[#00c37b]" />
                      Importer
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportJson}
                      className="hidden"
                    />
                  </div>
                </div>

                {ioNotice && (
                  <div
                    className={`shrink-0 border-b border-white/[0.07] px-4 py-2 text-xs ${
                      ioNotice.type === 'ok'
                        ? 'bg-[#0f301f]/80 text-[#a4f4cf]'
                        : 'bg-[#ff6568]/15 text-[#ff8f91]'
                    }`}
                  >
                    {ioNotice.text}
                  </div>
                )}

                {/* Preview Content Body — Independent scrollable area */}
                <div className="min-h-[360px] max-h-[65vh] overflow-y-auto bg-[#0b0e0c] p-4 lg:max-h-none lg:min-h-0 lg:flex-1">
                  {previewMode === 'raw' ? (
                    <pre className="whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-[#e8ece9]">
                      {activeDoc.markdown}
                    </pre>
                  ) : (
                    <div className="rounded-lg border border-white/[0.06] bg-[#121513] p-4">
                      <MarkdownView markdown={activeDoc.markdown} compact />
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* SNIPPETS HARNAIS MODE */
              <>
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0b0e0c] px-4 py-2.5">
                  <div className="text-[11px] text-[#a0a7a2]">
                    Blocs natifs prêts à copier, filtrés pour vos harnais actifs et{' '}
                    <strong className="text-[#f5f5f5]">{orchestrator.shortName}</strong>.
                  </div>
                  <span className="rounded-full border border-[#00c37b]/35 bg-[#0f301f] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#5ee9b5]">
                    {harnessSnippets.length} snippet{harnessSnippets.length > 1 ? 's' : ''}
                  </span>
                </div>

                {ioNotice && (
                  <div
                    className={`shrink-0 border-b border-white/[0.07] px-4 py-2 text-xs ${
                      ioNotice.type === 'ok'
                        ? 'bg-[#0f301f]/80 text-[#a4f4cf]'
                        : 'bg-[#ff6568]/15 text-[#ff8f91]'
                    }`}
                  >
                    {ioNotice.text}
                  </div>
                )}

                <div className="min-h-[360px] max-h-[65vh] space-y-3 overflow-y-auto bg-[#0b0e0c] p-4 lg:max-h-none lg:min-h-0 lg:flex-1">
                  {harnessSnippets.length === 0 ? (
                    <div className="rounded-xl border border-white/[0.08] bg-[#121513] p-6 text-center text-xs text-[#a0a7a2]">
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
                          className="overflow-hidden rounded-xl border border-white/[0.1] bg-[#121513]"
                        >
                          <div className="border-b border-white/[0.08] bg-[#1d201e]/70 px-3.5 py-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <h3 className="text-xs font-semibold text-[#f5f5f5]">
                                    {snippet.title}
                                  </h3>
                                  {hStyle ? (
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.2 font-mono text-[9px] ${hStyle.pill}`}
                                    >
                                      <span className={`h-1.5 w-1.5 rounded-full ${hStyle.dot}`} />
                                      {snippet.harness}
                                    </span>
                                  ) : (
                                    <span className="rounded-full border border-[#00c37b]/40 bg-[#0f301f] px-2 py-0.2 font-mono text-[9px] text-[#5ee9b5]">
                                      {orchestrator.shortName}
                                    </span>
                                  )}
                                  <span className="rounded bg-white/[0.07] px-1.5 py-0.2 text-[9px] font-medium text-[#d6dbd7]">
                                    {snippet.badge}
                                  </span>
                                </div>
                                <div className="mt-0.5 font-mono text-[10px] text-[#a0a7a2]">
                                  {snippet.pathHint}
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => copyText(snippet.content, snippet.id)}
                                  className="inline-flex items-center gap-1 rounded-md bg-[#00c37b] px-2.5 py-1 text-[11px] font-semibold text-[#010f07] transition hover:bg-[#00d294]"
                                >
                                  {isCopied ? (
                                    <Check className="h-3 w-3" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  {isCopied ? 'Copié' : 'Copier'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadFile(
                                      snippet.content,
                                      snippet.fileName,
                                      'text/plain;charset=utf-8',
                                      snippet.id,
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.12] bg-[#121513] px-2 py-1 text-[11px] font-medium text-[#d6dbd7] transition hover:border-[#00c37b]/50 hover:text-[#f5f5f5]"
                                  title={`Télécharger ${snippet.fileName}`}
                                >
                                  {isDownloaded ? (
                                    <Check className="h-3 w-3 text-[#00c37b]" />
                                  ) : (
                                    <Download className="h-3 w-3" />
                                  )}
                                </button>
                              </div>
                            </div>

                            <p className="mt-1.5 text-[11px] leading-snug text-[#a0a7a2]">
                              {snippet.reason}
                            </p>

                            {snippet.issueRefs.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {snippet.issueRefs.map((ref) => (
                                  <span
                                    key={ref}
                                    className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[9px] text-[#ff8f91]"
                                  >
                                    {ref}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <pre className="max-h-56 overflow-auto bg-[#060807] p-3 font-mono text-[11px] leading-relaxed text-[#e8ece9]">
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
  );
}
