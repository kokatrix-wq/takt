import React, { useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Eye,
  FileJson,
  FileText,
  GitBranch,
  Info,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Zap,
} from 'lucide-react';
import { MODELS, ORCHESTRATORS, governanceData } from '../data/ssot';
import { compileGuide, parseConfigJson, serializeConfig } from '../engine/compiler';
import type { EffortLevel, GeneratorConfig, HarnessId } from '../types/schema';
import { HARNESS_STYLES } from './harnessStyles';
import { MarkdownView } from './MarkdownView';

interface ConfiguratorTabProps {
  config: GeneratorConfig;
  onChange: (next: GeneratorConfig, markCustom?: boolean) => void;
}

const ALL_EFFORTS: EffortLevel[] = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

export function ConfiguratorTab({ config, onChange }: ConfiguratorTabProps) {
  const [previewMode, setPreviewMode] = useState<'raw' | 'rendered'>('raw');
  const [showSecondaryHarnesses, setShowSecondaryHarnesses] = useState(false);
  const [alertsExpanded, setAlertsExpanded] = useState(true);
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [ioNotice, setIoNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const compiled = useMemo(() => compileGuide(config), [config]);
  const { orchestrator, activeModels, leadModel, routing, crossReview, alerts, metrics } = compiled;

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
      // Pre-select recommended / reference models for this harness (or all if none marked recommended)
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

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(compiled.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setIoNotice({ type: 'err', text: 'Impossible de copier dans le presse-papiers.' });
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([compiled.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = compiled.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 1800);
  };

  const handleExportJson = () => {
    const json = serializeConfig(config);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `takt-config-${orchestrator.id}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
      badge: 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300',
      bar: 'bg-emerald-400',
    },
    amber: {
      badge: 'border-amber-500/35 bg-amber-500/12 text-amber-300',
      bar: 'bg-amber-400',
    },
    red: {
      badge: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
      bar: 'bg-rose-500',
    },
  }[metrics.healthLevel];

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-5 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* LEFT COLUMN — Structured Configurator */}
        <div className="space-y-5 lg:col-span-6 xl:col-span-6">
          {/* 1. Target Orchestrator */}
          <section className="rounded-xl border border-white/[0.08] bg-[#111827] p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-amber-400">
                  01 · Cible A2A
                </span>
                <h2 className="text-sm font-semibold text-white">Orchestrateur cible</h2>
              </div>
              <span className="rounded-md border border-white/10 bg-[#161E2E] px-2 py-1 font-mono text-[11px] text-cyan-300">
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
                        ? 'border-amber-500/50 bg-amber-500/12 text-white shadow-xs'
                        : 'border-white/[0.07] bg-[#161E2E]/70 text-slate-300 hover:border-white/15 hover:text-white'
                    }`}
                  >
                    <div className="truncate text-xs font-semibold">{orch.shortName}</div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-slate-400">
                      {orch.targetFile.fileName}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Orchestrator Technical Strip */}
            <div className="mt-3.5 rounded-lg border border-white/[0.06] bg-[#0e1420] p-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-cyan-400" />
                  <span className="font-mono text-slate-200">{orchestrator.targetFile.pathHint}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    Revue : <code className="text-amber-300">{orchestrator.nativeReview.command}</code>
                  </span>
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                {orchestrator.targetFile.channelNote}
              </p>
            </div>
          </section>

          {/* 2. Active Harnesses & Models */}
          <section className="rounded-xl border border-white/[0.08] bg-[#111827] p-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-cyan-400">
                  02 · Abonnements & Pile Active
                </span>
                <h2 className="text-sm font-semibold text-white">
                  Harnais & Modèles actifs ({activeModels.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowSecondaryHarnesses((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#161E2E] px-2.5 py-1 text-[11px] text-slate-300 hover:border-white/20 hover:text-white"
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
                        : 'border-white/[0.07] bg-[#161E2E]/50 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
                        <span className="truncate text-xs font-semibold text-white">
                          {harness.name}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-slate-400">
                        {harness.subscriptionLabel}
                      </div>
                    </div>
                    <span className="shrink-0 rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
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
                    className="rounded-lg border border-white/[0.06] bg-[#0e1420] p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${style.pill}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                        {harness.id}
                      </span>
                      <span className="text-[10px] text-slate-500">{harness.provider}</span>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {modelsForHarness.map((model) => {
                        const checked = config.enabledModelIds.includes(model.id);
                        return (
                          <label
                            key={model.id}
                            className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-2.5 py-2 transition ${
                              checked
                                ? 'border-white/15 bg-[#161E2E] text-white'
                                : 'border-transparent bg-white/[0.02] text-slate-400 hover:bg-white/[0.04]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleModel(model.id, model.harness)}
                              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-amber-500"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className="truncate font-mono text-[11px] font-medium">
                                  {model.id}
                                </span>
                                {model.pricingCliffK && (
                                  <span
                                    className="shrink-0 rounded bg-rose-500/15 px-1 py-0.2 font-mono text-[9px] text-rose-300"
                                    title={`Falaise tarifaire au-delà de ${model.pricingCliffK}K tokens`}
                                  >
                                    &lt;{model.pricingCliffK}K
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 truncate text-[10px] text-slate-400">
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
          <section className="rounded-xl border border-white/[0.08] bg-[#111827] p-5">
            <div className="mb-3.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-indigo-400">
                03 · Souveraineté Lead & Amont
              </span>
              <h2 className="text-sm font-semibold text-white">Lead & Flux amont</h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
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
                  className="w-full rounded-lg border border-white/12 bg-[#161E2E] px-3 py-2 font-mono text-xs text-white outline-none focus:border-amber-500/60"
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
                <label className="mb-1 block text-[11px] font-medium text-slate-300">
                  Effort du Lead
                </label>
                <select
                  value={config.leadEffort}
                  onChange={(e) => update({ leadEffort: e.target.value as EffortLevel })}
                  className="w-full rounded-lg border border-white/12 bg-[#161E2E] px-3 py-2 font-mono text-xs text-white outline-none focus:border-amber-500/60"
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
                    ? 'border-amber-500/40 bg-amber-500/10'
                    : 'border-white/[0.08] bg-[#161E2E]/60 hover:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    {config.singleLeadStrict ? 'Lead unique (jamais délégué)' : 'Repli Lead autorisé'}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      config.singleLeadStrict
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-cyan-500/20 text-cyan-300'
                    }`}
                  >
                    {config.singleLeadStrict ? 'STRICT' : 'FALLBACK'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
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
                    ? 'border-cyan-500/40 bg-cyan-500/10'
                    : 'border-white/[0.08] bg-[#161E2E]/60 hover:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">Section Flux amont</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      config.includeUpstreamFlow
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'bg-white/10 text-slate-400'
                    }`}
                  >
                    {config.includeUpstreamFlow ? 'INCLUS' : 'OMIS'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  Brainstorming parallèle lecture seule, Prompt Building et découpage atomique avant écriture.
                </p>
              </button>
            </div>
          </section>

          {/* 4. Governance & Contract */}
          <section className="rounded-xl border border-white/[0.08] bg-[#111827] p-5">
            <div className="mb-3.5">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-emerald-400">
                04 · Gouvernance & Contrat
              </span>
              <h2 className="text-sm font-semibold text-white">Densité, Isolation & Garde-fous</h2>
            </div>

            {/* Density Selector */}
            <div className="mb-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => update({ density: 'token-golf' })}
                className={`rounded-lg border p-3 text-left transition ${
                  config.density === 'token-golf'
                    ? 'border-emerald-500/50 bg-emerald-500/12'
                    : 'border-white/[0.08] bg-[#161E2E]/60 hover:border-white/15'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Zap className="h-3.5 w-3.5 text-emerald-400" />
                  Token-Golf (Ultra-compact)
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
                  ~30–55 lignes, fidèle au guide de référence, préserve le budget attentionnel du Lead.
                </p>
              </button>

              <button
                type="button"
                onClick={() => update({ density: 'documented' })}
                className={`rounded-lg border p-3 text-left transition ${
                  config.density === 'documented'
                    ? 'border-cyan-500/50 bg-cyan-500/12'
                    : 'border-white/[0.08] bg-[#161E2E]/60 hover:border-white/15'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <FileText className="h-3.5 w-3.5 text-cyan-400" />
                  Documenté (Équipe / Lisible)
                </div>
                <p className="mt-1 text-[11px] text-slate-400">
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
                  className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/[0.06] bg-[#0e1420] px-3 py-2.5 transition hover:border-white/15"
                >
                  <input
                    type="checkbox"
                    checked={config[item.key]}
                    onChange={(e) => update({ [item.key]: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-emerald-500"
                  />
                  <div>
                    <div className="text-xs font-medium text-slate-100">{item.title}</div>
                    <div className="text-[11px] text-slate-400">{item.desc}</div>
                  </div>
                </label>
              ))}

              {/* Nested option for Cross-Review Explicit Approval */}
              {config.includeCrossReview && (
                <label className="ml-6 flex cursor-pointer items-start gap-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2">
                  <input
                    type="checkbox"
                    checked={config.requireExplicitReviewApproval}
                    onChange={(e) => update({ requireExplicitReviewApproval: e.target.checked })}
                    className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-amber-500"
                  />
                  <div>
                    <div className="text-xs font-semibold text-amber-200">
                      Accord explicite utilisateur obligatoire avant tout lancement
                    </div>
                    <div className="text-[11px] text-amber-200/70">
                      Interdit tout lancement automatique d’agent auditeur coûteux sans validation humaine.
                    </div>
                  </div>
                </label>
              )}
            </div>

            {/* Done Checks Command */}
            <div className="mt-4">
              <label className="mb-1 block text-[11px] font-medium text-slate-300">
                Commande de preuves déterministes (Done Checks)
              </label>
              <input
                type="text"
                value={config.customDoneChecksCmd}
                onChange={(e) => update({ customDoneChecksCmd: e.target.value })}
                className="w-full rounded-lg border border-white/12 bg-[#0e1420] px-3 py-2 font-mono text-xs text-emerald-300 outline-none focus:border-emerald-500/50"
                placeholder="npm run lint && npm run typecheck && npm run test && npm run build"
              />
            </div>
          </section>

          {/* Dynamic Routing Summary Table */}
          <section className="rounded-xl border border-white/[0.08] bg-[#111827] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                  Compilation temps réel
                </span>
                <h2 className="text-sm font-semibold text-white">
                  Répartition calculée (5 familles pérennes + Auditeurs)
                </h2>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {crossReview.possible ? `${crossReview.pairs.length} paires inter-harnais` : 'Mono-harnais'}
              </span>
            </div>

            <div className="space-y-1.5">
              {routing.map((row) => {
                const hStyle = row.primary ? HARNESS_STYLES[row.primary.harness] : null;
                return (
                  <div
                    key={row.familyId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0e1420] px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-200">{row.familyLabel}</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {row.primary && hStyle ? (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] ${hStyle.pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${hStyle.dot}`} />
                          {row.primary.id} ({row.primaryEffort})
                        </span>
                      ) : (
                        <span className="rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] text-rose-300">
                          Aucun modèle
                        </span>
                      )}
                      {row.degraded && (
                        <span className="rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] text-amber-300">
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

        {/* RIGHT COLUMN — Viewport-Bounded Sticky Live Preview & Blind-Spot Detector */}
        <div className="space-y-3 lg:sticky lg:top-[72px] lg:col-span-6 lg:flex lg:h-[calc(100vh-96px)] lg:flex-col lg:space-y-0 lg:gap-3 lg:overflow-hidden xl:col-span-6">
          {/* Blind-Spot Alerts Panel */}
          <div className="shrink-0 rounded-xl border border-white/[0.08] bg-[#111827] px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {criticalCount > 0 ? (
                  <ShieldAlert className="h-4 w-4 text-rose-400" />
                ) : warningCount > 0 ? (
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                ) : (
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                )}
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  Détecteur d’angles morts
                </h2>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[10px]">
                {criticalCount > 0 && (
                  <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-rose-300">
                    {criticalCount} critique{criticalCount > 1 ? 's' : ''}
                  </span>
                )}
                {warningCount > 0 && (
                  <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-amber-300">
                    {warningCount} alerte{warningCount > 1 ? 's' : ''}
                  </span>
                )}
                {criticalCount === 0 && warningCount === 0 && (
                  <span className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-emerald-300">
                    0 angle mort critique
                  </span>
                )}
                {alerts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setAlertsExpanded((v) => !v)}
                    className="ml-1 inline-flex items-center gap-0.5 rounded border border-white/10 bg-[#161E2E] px-1.5 py-0.5 font-sans text-[10px] text-slate-300 hover:border-white/20 hover:text-white"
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
              <p className="mt-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-1.5 text-[11px] text-emerald-200/90">
                Configuration équilibrée : Lead compatible avec {orchestrator.shortName}, revue croisée inter-harnais active, couverture UI/Visuel et Joker &gt;250K assurée.
              </p>
            ) : (
              alertsExpanded && (
                <div className="mt-2 max-h-36 space-y-2 overflow-y-auto pr-1">
                  {alerts.map((alert) => {
                    const tone =
                      alert.severity === 'critical'
                        ? 'border-rose-500/35 bg-rose-500/[0.09] text-rose-200'
                        : alert.severity === 'warning'
                          ? 'border-amber-500/30 bg-amber-500/[0.08] text-amber-100'
                          : 'border-cyan-500/25 bg-cyan-500/[0.07] text-cyan-100';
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
                                <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px]">
                                  {alert.issueRef}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] opacity-85">{alert.detail}</p>
                            <p className="mt-1 text-[11px] font-medium opacity-95">
                              → {alert.remediation}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>

          {/* Live Preview Card — Fills remaining viewport height with its own internal scroll */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#111827] shadow-xl">
            {/* Preview Top Bar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#161E2E] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-white">
                  {compiled.fileName}
                </span>
                <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                  {config.density === 'token-golf' ? 'Token-Golf' : 'Documenté'}
                </span>
              </div>

              {/* Raw / Rendered Toggle */}
              <div className="flex items-center rounded-lg border border-white/10 bg-[#0B0F17] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode('raw')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    previewMode === 'raw'
                      ? 'bg-[#1e293b] text-white'
                      : 'text-slate-400 hover:text-slate-200'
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
                      ? 'bg-[#1e293b] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Aperçu rendu
                </button>
              </div>
            </div>

            {/* Live Counters & Anti-Context-Rot Health Gauge */}
            <div className="shrink-0 border-b border-white/[0.06] bg-[#0e1420] px-4 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px]">
                  <span className="text-slate-200">
                    <strong className="text-white">{metrics.lineCount}</strong> lignes
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-200">
                    ~<strong className="text-cyan-300">{metrics.estimatedTokensO200k}</strong> tok{' '}
                    <span className="text-slate-500">(o200k)</span>
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-200">
                    ~<strong className="text-amber-300">{metrics.estimatedTokensClaude}</strong> tok{' '}
                    <span className="text-slate-500">(Claude +35%)</span>
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-300">{(metrics.byteSize / 1024).toFixed(2)} Ko</span>
                </div>

                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${healthColors.badge}`}
                >
                  {metrics.healthLabel}
                </span>
              </div>

              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${healthColors.bar}`}
                  style={{ width: `${Math.max(8, metrics.healthPercent)}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{metrics.healthReason}</p>
            </div>

            {/* Action Toolbar */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#111827] px-4 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copié !' : 'Copier le .md'}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/12 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20"
                >
                  {downloaded ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  {downloaded ? 'Téléchargé' : `Télécharger ${compiled.fileName}`}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#161E2E] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
                  title="Exporter la configuration Takt en JSON"
                >
                  <FileJson className="h-3.5 w-3.5 text-indigo-400" />
                  Exporter .json
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#161E2E] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white"
                  title="Importer une configuration Takt (.json)"
                >
                  <Upload className="h-3.5 w-3.5 text-emerald-400" />
                  Importer .json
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
                className={`shrink-0 border-b border-white/[0.06] px-4 py-2 text-xs ${
                  ioNotice.type === 'ok'
                    ? 'bg-emerald-500/10 text-emerald-300'
                    : 'bg-rose-500/15 text-rose-300'
                }`}
              >
                {ioNotice.text}
              </div>
            )}

            {/* Preview Content Body — Independent scrollable area */}
            <div className="min-h-[360px] max-h-[65vh] overflow-y-auto bg-[#090d14] p-4 lg:max-h-none lg:min-h-0 lg:flex-1">
              {previewMode === 'raw' ? (
                <pre className="whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-slate-200">
                  {compiled.markdown}
                </pre>
              ) : (
                <div className="rounded-lg bg-[#0d131f] p-4">
                  <MarkdownView markdown={compiled.markdown} compact />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
