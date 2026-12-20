import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  BookMarked,
  CalendarClock,
  Cpu,
  FileText,
  Filter,
  Image as ImageIcon,
  Layers,
  ListTree,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { LOADED_REPORTS, REPORTS_GENERATED_AT } from '../data/reportsLoader';
import { MODELS, ORCHESTRATORS, governanceData } from '../data/ssot';
import type { EffortLevel, HarnessId, RoleId, Severity } from '../types/schema';
import { HARNESS_STYLES, SEVERITY_LABELS, SEVERITY_STYLES } from './harnessStyles';
import { MarkdownView } from './MarkdownView';

type KnowledgeSubView = 'matrices' | 'reports';
type MatrixTab = 'orchestrators' | 'models' | 'pitfalls';

const ROLE_FILTER_OPTIONS: { id: RoleId | 'all'; label: string }[] = [
  { id: 'all', label: 'Tous les rôles' },
  { id: 'lead', label: 'Lead (≥4)' },
  { id: 'builders', label: 'Bâtisseurs (≥4)' },
  { id: 'ui_systems', label: 'Archi UI & Syst. (≥4)' },
  { id: 'surgeons', label: 'Chirurgiens (≥4)' },
  { id: 'data_scouts', label: 'Data & Éclaireurs (≥4)' },
  { id: 'joker', label: 'Joker >250K (≥4)' },
  { id: 'auditor', label: 'Auditeurs (≥4)' },
];

function ScoreCell({ value }: { value: number }) {
  const cls =
    value >= 5
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35 font-semibold'
      : value === 4
        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
        : value === 3
          ? 'bg-slate-500/15 text-slate-300 border-white/10'
          : 'bg-rose-500/12 text-rose-300/80 border-rose-500/20';
  return (
    <span className={`inline-flex h-6 w-6 items-center justify-center rounded border font-mono text-[11px] ${cls}`}>
      {value}
    </span>
  );
}

export function KnowledgeBaseTab() {
  const [subView, setSubView] = useState<KnowledgeSubView>('matrices');
  const [matrixTab, setMatrixTab] = useState<MatrixTab>('orchestrators');

  // Orchestrator filters
  const [orchSearch, setOrchSearch] = useState('');
  const [orchInlineOnly, setOrchInlineOnly] = useState(false);

  // Model filters
  const [modelSearch, setModelSearch] = useState('');
  const [modelHarness, setModelHarness] = useState<HarnessId | 'all'>('all');
  const [modelRole, setModelRole] = useState<RoleId | 'all'>('all');
  const [modelEffort, setModelEffort] = useState<EffortLevel | 'all'>('all');
  const [modelMinCtx, setModelMinCtx] = useState<'all' | '250' | '400'>('all');

  // Pitfalls filters
  const [pitfallSearch, setPitfallSearch] = useState('');
  const [pitfallSeverity, setPitfallSeverity] = useState<Severity | 'all'>('all');
  const [pitfallHarness, setPitfallHarness] = useState<HarnessId | 'all' | 'transverse'>('all');

  // Report reader state
  const [selectedReportId, setSelectedReportId] = useState<string>(
    LOADED_REPORTS[0]?.id ?? '01-orchestrateurs-a2a',
  );
  const [reportSearch, setReportSearch] = useState('');

  const filteredOrchestrators = useMemo(() => {
    const q = orchSearch.trim().toLowerCase();
    return ORCHESTRATORS.filter((o) => {
      if (orchInlineOnly && !o.nativeReview.inlineDiffComments) return false;
      if (!q) return true;
      return (
        o.name.toLowerCase().includes(q) ||
        o.type.toLowerCase().includes(q) ||
        o.webLoginHarnessesSummary.toLowerCase().includes(q) ||
        o.targetFile.fileName.toLowerCase().includes(q) ||
        o.nativeReview.command.toLowerCase().includes(q)
      );
    });
  }, [orchSearch, orchInlineOnly]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return MODELS.filter((m) => {
      if (modelHarness !== 'all' && m.harness !== modelHarness) return false;
      if (modelRole !== 'all' && m.scores[modelRole] < 4) return false;
      if (modelEffort !== 'all' && !m.supportedEfforts.includes(modelEffort)) return false;
      if (modelMinCtx !== 'all' && (m.reliableContextK ?? 0) < Number(modelMinCtx)) return false;
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.rationale.toLowerCase().includes(q) ||
        m.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [modelSearch, modelHarness, modelRole, modelEffort, modelMinCtx]);

  const filteredPitfalls = useMemo(() => {
    const q = pitfallSearch.trim().toLowerCase();
    return governanceData.pitfallsRegistry.filter((p) => {
      if (pitfallSeverity !== 'all' && p.severity !== pitfallSeverity) return false;
      if (pitfallHarness === 'transverse' && p.harness !== null) return false;
      if (pitfallHarness !== 'all' && pitfallHarness !== 'transverse' && p.harness !== pitfallHarness) {
        return false;
      }
      if (!q) return true;
      return (
        p.target.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.trigger.toLowerCase().includes(q) ||
        p.workaround.toLowerCase().includes(q) ||
        (p.issueRef?.toLowerCase().includes(q) ?? false) ||
        p.modelIds.some((id) => id.toLowerCase().includes(q))
      );
    });
  }, [pitfallSearch, pitfallSeverity, pitfallHarness]);

  const activeReport = useMemo(
    () => LOADED_REPORTS.find((r) => r.id === selectedReportId) ?? LOADED_REPORTS[0]!,
    [selectedReportId],
  );

  // Quick search matches inside the active report
  const reportSearchResults = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    if (!q || q.length < 2) return null;
    const blocks = activeReport.markdown.split(/\n\n+/);
    const matchingBlocks: { index: number; preview: string; heading: string }[] = [];
    let currentHeading = activeReport.title;

    blocks.forEach((block, idx) => {
      const headingMatch = block.match(/^#{1,3}\s+(.+)$/m);
      if (headingMatch?.[1]) {
        currentHeading = headingMatch[1].replace(/\*\*/g, '').trim();
      }
      if (block.toLowerCase().includes(q)) {
        const clean = block.replace(/\s+/g, ' ').trim();
        matchingBlocks.push({
          index: idx,
          heading: currentHeading,
          preview: clean.length > 260 ? `${clean.slice(0, 260)}…` : clean,
        });
      }
    });

    return {
      query: reportSearch.trim(),
      count: matchingBlocks.length,
      matches: matchingBlocks,
      filteredMarkdown:
        matchingBlocks.length > 0
          ? matchingBlocks
              .map((m) => `> **Extrait — ${m.heading}**\n\n${blocks[m.index]}`)
              .join('\n\n---\n\n')
          : '',
    };
  }, [activeReport, reportSearch]);

  return (
    <div className="mx-auto max-w-[1520px] px-4 py-6 sm:px-6">
      {/* Sub-view Bar + Freshness */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#111827] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubView('matrices')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subView === 'matrices'
                ? 'bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-500/40'
                : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
            }`}
          >
            <Table2 className="h-4 w-4" />
            Matrices Interactives (SSOT JSON)
          </button>
          <button
            type="button"
            onClick={() => setSubView('reports')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              subView === 'reports'
                ? 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/40'
                : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
            }`}
          >
            <BookMarked className="h-4 w-4" />
            Rapports Sources Deep Research (01–04)
          </button>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300">
            <CalendarClock className="h-3.5 w-3.5" />
            Fraîcheur SSOT : {governanceData.updatedAt}
          </span>
          <span className="hidden font-mono text-[11px] text-slate-500 sm:inline">
            Ingestion : {REPORTS_GENERATED_AT}
          </span>
        </div>
      </div>

      {/* SUB-VIEW 1: INTERACTIVE MATRICES */}
      {subView === 'matrices' && (
        <div className="space-y-5">
          {/* Matrix Selector Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                id: 'orchestrators' as const,
                label: `Orchestrateurs A2A (${ORCHESTRATORS.length})`,
                icon: Layers,
              },
              {
                id: 'models' as const,
                label: `Modèles & Capacités (${MODELS.length})`,
                icon: Cpu,
              },
              {
                id: 'pitfalls' as const,
                label: `Pièges & Limites terrain (${governanceData.pitfallsRegistry.length})`,
                icon: AlertOctagon,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = matrixTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMatrixTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? 'border-white/20 bg-[#161E2E] text-white'
                      : 'border-white/[0.07] bg-[#111827] text-slate-400 hover:border-white/15 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-cyan-400" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* MATRIX 1: ORCHESTRATORS */}
          {matrixTab === 'orchestrators' && (
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#161E2E] p-4">
                <div className="relative min-w-[240px] flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={orchSearch}
                    onChange={(e) => setOrchSearch(e.target.value)}
                    placeholder="Filtrer par outil, harnais, fichier, commande..."
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-500/50"
                  />
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={orchInlineOnly}
                    onChange={(e) => setOrchInlineOnly(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-cyan-500"
                  />
                  Commentaires diff inline uniquement
                </label>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#0e1420] text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="border-b border-white/[0.08] px-4 py-3">Orchestrateur</th>
                      <th className="border-b border-white/[0.08] px-4 py-3">Harnais Login Web</th>
                      <th className="border-b border-white/[0.08] px-4 py-3">Worktrees</th>
                      <th className="border-b border-white/[0.08] px-4 py-3">Fichier attendu</th>
                      <th className="border-b border-white/[0.08] px-4 py-3">Revue native</th>
                      <th className="border-b border-white/[0.08] px-4 py-3">Maturité & Licence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredOrchestrators.map((orch) => (
                      <tr key={orch.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-semibold text-white">{orch.name}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">{orch.type}</div>
                          {orch.forbiddenLeadHarnesses.length > 0 && (
                            <div className="mt-1.5 inline-flex items-center gap-1 rounded border border-rose-500/35 bg-rose-500/12 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                              Lead ≠ {orch.forbiddenLeadHarnesses.map((f) => f.harness).join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="max-w-[260px] px-4 py-3.5 align-top text-[11px] leading-relaxed text-slate-300">
                          {orch.webLoginHarnessesSummary}
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top text-[11px] leading-relaxed text-slate-300">
                          <span className="inline-block rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                            {orch.worktreeSupport.worktreeInclude === 'native'
                              ? '.worktreeinclude natif'
                              : orch.worktreeSupport.worktreeInclude === 'literal-only'
                                ? '.worktreeinclude littéral'
                                : 'script requis'}
                          </span>
                          <p className="mt-1 text-slate-400">{orch.worktreeSupport.summary}</p>
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top">
                          <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-amber-300">
                            {orch.targetFile.fileName}
                          </code>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {orch.targetFile.pathHint}
                          </p>
                        </td>
                        <td className="max-w-[240px] px-4 py-3.5 align-top text-[11px] text-slate-300">
                          <code className="font-mono text-cyan-300">{orch.nativeReview.command}</code>
                          <p className="mt-1 text-slate-400">{orch.nativeReview.summary}</p>
                        </td>
                        <td className="max-w-[210px] px-4 py-3.5 align-top text-[11px] text-slate-300">
                          <div>{orch.maturity}</div>
                          <div className="mt-1 text-slate-500">{orch.license}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MATRIX 2: MODELS & CAPABILITIES */}
          {matrixTab === 'models' && (
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] overflow-hidden">
              <div className="flex flex-wrap items-center gap-2.5 border-b border-white/[0.08] bg-[#161E2E] p-4">
                <div className="relative min-w-[200px] flex-1 max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                    placeholder="Modèle, fournisseur, benchmark..."
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-cyan-500/50"
                  />
                </div>

                <select
                  value={modelHarness}
                  onChange={(e) => setModelHarness(e.target.value as HarnessId | 'all')}
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none"
                >
                  <option value="all">Tous les harnais</option>
                  {governanceData.harnesses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>

                <select
                  value={modelRole}
                  onChange={(e) => setModelRole(e.target.value as RoleId | 'all')}
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none"
                >
                  {ROLE_FILTER_OPTIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>

                <select
                  value={modelMinCtx}
                  onChange={(e) => setModelMinCtx(e.target.value as 'all' | '250' | '400')}
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none"
                >
                  <option value="all">Tout contexte fiable</option>
                  <option value="250">Fiable ≥ 250K</option>
                  <option value="400">Fiable ≥ 400K</option>
                </select>

                <select
                  value={modelEffort}
                  onChange={(e) => setModelEffort(e.target.value as EffortLevel | 'all')}
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none"
                >
                  <option value="all">Tout effort</option>
                  {(['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as EffortLevel[]).map(
                    (e) => (
                      <option key={e} value={e}>
                        Supporte {e}
                      </option>
                    ),
                  )}
                </select>

                <span className="ml-auto font-mono text-[11px] text-slate-400">
                  {filteredModels.length}/{MODELS.length} modèles
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#0e1420] text-[10px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="border-b border-white/[0.08] px-4 py-3">Modèle & Harnais</th>
                      <th className="border-b border-white/[0.08] px-3 py-3">Efforts</th>
                      <th className="border-b border-white/[0.08] px-3 py-3">Contexte fiable</th>
                      <th className="border-b border-white/[0.08] px-2 py-3 text-center">Lead</th>
                      <th className="border-b border-white/[0.08] px-2 py-3 text-center">Bât.</th>
                      <th className="border-b border-white/[0.08] px-2 py-3 text-center">UI/Sy</th>
                      <th className="border-b border-white/[0.08] px-2 py-3 text-center">Chir.</th>
                      <th className="border-b border-white/[0.08] px-2 py-3 text-center">Data</th>
                      <th className="border-b border-white/[0.08] px-2 py-3 text-center">Joker</th>
                      <th className="border-b border-white/[0.08] px-2 py-3 text-center">Audit</th>
                      <th className="border-b border-white/[0.08] px-4 py-3">Synthèse factuelle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {filteredModels.map((m) => {
                      const style = HARNESS_STYLES[m.harness];
                      return (
                        <tr key={m.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 align-top">
                            <div className="font-mono text-xs font-semibold text-white">{m.id}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${style.pill}`}
                              >
                                <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                                {m.harness}
                              </span>
                              <span className="text-[10px] text-slate-500">{m.provider}</span>
                            </div>
                          </td>
                          <td className="max-w-[150px] px-3 py-3 align-top font-mono text-[10px] text-slate-300">
                            <div>{m.supportedEfforts.join(', ')}</div>
                            {m.avoidEfforts.length > 0 && (
                              <div className="mt-1 text-rose-300/90">
                                Éviter : {m.avoidEfforts.map((a) => a.effort).join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="max-w-[200px] px-3 py-3 align-top text-[11px] text-slate-300">
                            <div className="font-mono text-cyan-300">{m.reliableContextLabel}</div>
                            <div className="mt-0.5 text-[10px] text-slate-500">
                              Annoncé : {m.announcedContextLabel}
                            </div>
                          </td>
                          <td className="px-2 py-3 text-center align-top"><ScoreCell value={m.scores.lead} /></td>
                          <td className="px-2 py-3 text-center align-top"><ScoreCell value={m.scores.builders} /></td>
                          <td className="px-2 py-3 text-center align-top"><ScoreCell value={m.scores.ui_systems} /></td>
                          <td className="px-2 py-3 text-center align-top"><ScoreCell value={m.scores.surgeons} /></td>
                          <td className="px-2 py-3 text-center align-top"><ScoreCell value={m.scores.data_scouts} /></td>
                          <td className="px-2 py-3 text-center align-top"><ScoreCell value={m.scores.joker} /></td>
                          <td className="px-2 py-3 text-center align-top"><ScoreCell value={m.scores.auditor} /></td>
                          <td className="max-w-[320px] px-4 py-3 align-top text-[11px] leading-relaxed text-slate-300">
                            <p>{m.rationale}</p>
                            {m.uncertainFields.length > 0 && (
                              <p className="mt-1 text-[10px] text-amber-300/85">
                                Non documenté : {m.uncertainFields.join(' · ')}
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MATRIX 3: PITFALLS REGISTRY */}
          {matrixTab === 'pitfalls' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#161E2E] p-4">
                <div className="relative min-w-[220px] flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={pitfallSearch}
                    onChange={(e) => setPitfallSearch(e.target.value)}
                    placeholder="Rechercher modèle, issue (#5466), CVE, symptôme..."
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 outline-none focus:border-rose-500/50"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={pitfallSeverity}
                    onChange={(e) => setPitfallSeverity(e.target.value as Severity | 'all')}
                    className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none"
                  >
                    <option value="all">Toute criticité</option>
                    <option value="critical">Critique</option>
                    <option value="high">Élevé</option>
                    <option value="medium">Modéré</option>
                  </select>

                  <select
                    value={pitfallHarness}
                    onChange={(e) =>
                      setPitfallHarness(e.target.value as HarnessId | 'all' | 'transverse')
                    }
                    className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-slate-200 outline-none"
                  >
                    <option value="all">Tous harnais & transverse</option>
                    <option value="transverse">Transverse (tous modèles)</option>
                    {governanceData.harnesses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="ml-auto font-mono text-[11px] text-slate-400">
                  {filteredPitfalls.length}/{governanceData.pitfallsRegistry.length} entrées
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {filteredPitfalls.map((entry) => {
                  const hStyle = entry.harness ? HARNESS_STYLES[entry.harness] : null;
                  return (
                    <article
                      key={entry.id}
                      className="rounded-xl border border-white/[0.08] bg-[#111827] p-4 transition hover:border-white/15"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_STYLES[entry.severity]}`}
                          >
                            {SEVERITY_LABELS[entry.severity]}
                          </span>
                          <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                            {entry.target}
                          </span>
                          {entry.harness && hStyle && (
                            <span
                              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${hStyle.pill}`}
                            >
                              {entry.harness}
                            </span>
                          )}
                        </div>
                        {entry.issueRef && (
                          <span className="rounded bg-black/35 px-2 py-0.5 font-mono text-[10px] text-rose-300">
                            {entry.issueRef}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2.5 text-sm font-semibold text-white">{entry.title}</h3>
                      <dl className="mt-2.5 space-y-1.5 text-xs">
                        <div>
                          <dt className="inline font-semibold text-slate-400">Déclencheur : </dt>
                          <dd className="inline text-slate-300">{entry.trigger}</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-slate-400">Impact : </dt>
                          <dd className="inline text-slate-300">{entry.impact}</dd>
                        </div>
                        <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-2.5 py-1.5">
                          <dt className="inline font-semibold text-emerald-300">Contournement : </dt>
                          <dd className="inline text-emerald-100/90">{entry.workaround}</dd>
                        </div>
                      </dl>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-VIEW 2: DEEP RESEARCH SOURCE REPORTS */}
      {subView === 'reports' && (
        <div className="space-y-5">
          {/* 4 Report Selector Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LOADED_REPORTS.map((report) => {
              const selected = report.id === activeReport.id;
              const chartCount = report.images.filter((img) => img.bytes >= 5000).length;
              return (
                <button
                  key={report.id}
                  type="button"
                  onClick={() => {
                    setSelectedReportId(report.id);
                    setReportSearch('');
                  }}
                  className={`rounded-xl border p-4 text-left transition ${
                    selected
                      ? 'border-amber-500/50 bg-amber-500/10 shadow-md'
                      : 'border-white/[0.08] bg-[#111827] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-widest text-amber-400">
                      {report.code}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{report.updatedAt}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-white">{report.shortTitle}</div>
                  <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                    {report.summary}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3 w-3 text-slate-500" />
                      {report.wordCount.toLocaleString('fr-FR')} mots
                    </span>
                    <span>·</span>
                    <span>{report.tableCount} tableaux</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-cyan-300">
                      <ImageIcon className="h-3 w-3" />
                      {chartCount} graph.
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Report Reader Layout: Sticky TOC Left + Markdown Body Right */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Sidebar: Quick Search + TOC */}
            <aside className="space-y-4 lg:sticky lg:top-[76px] lg:col-span-3">
              {/* Quick In-Report Search */}
              <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-3.5">
                <label className="mb-1.5 block font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Recherche dans {activeReport.code}
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={reportSearch}
                    onChange={(e) => setReportSearch(e.target.value)}
                    placeholder="Mot-clé, issue, modèle..."
                    className="w-full rounded-lg border border-white/10 bg-[#0B0F17] py-2 pl-8 pr-7 text-xs text-white placeholder:text-slate-500 outline-none focus:border-amber-500/50"
                  />
                  {reportSearch && (
                    <button
                      type="button"
                      onClick={() => setReportSearch('')}
                      className="absolute right-2 top-2 text-slate-400 hover:text-white"
                      aria-label="Effacer la recherche"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                {reportSearchResults && (
                  <p className="mt-2 font-mono text-[11px] text-cyan-300">
                    {reportSearchResults.count} bloc{reportSearchResults.count > 1 ? 's' : ''} trouvé
                    {reportSearchResults.count > 1 ? 's' : ''} pour « {reportSearchResults.query} »
                  </p>
                )}
              </div>

              {/* Auto-generated TOC (H2/H3) */}
              <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-3.5">
                <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <ListTree className="h-3.5 w-3.5 text-amber-400" />
                  Sommaire ({activeReport.toc.length})
                </div>
                <nav className="max-h-[calc(100vh-300px)] space-y-1 overflow-y-auto pr-1">
                  {activeReport.toc.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={() => {
                        if (reportSearch) setReportSearch('');
                      }}
                      className={`block rounded-md px-2 py-1.5 text-xs transition hover:bg-white/[0.05] hover:text-white ${
                        item.level === 2
                          ? 'font-medium text-slate-200'
                          : 'pl-4 text-[11px] text-slate-400'
                      }`}
                    >
                      {item.text}
                    </a>
                  ))}
                </nav>
              </div>
            </aside>

            {/* Right Main Column: Report Markdown + Extracted Charts */}
            <div className="rounded-xl border border-white/[0.08] bg-[#111827] p-5 sm:p-8 lg:col-span-9">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3 text-[11px] text-slate-400">
                <span className="font-mono">
                  Source archivée : <code className="text-slate-200">{activeReport.sourceFile}</code>
                </span>
                <span className="font-mono">
                  Mis à jour : <strong className="text-emerald-300">{activeReport.updatedAt}</strong>
                </span>
              </div>

              {reportSearchResults ? (
                reportSearchResults.count > 0 ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-200">
                      <span>
                        Affichage filtré : <strong>{reportSearchResults.count}</strong> bloc(s) contenant «{' '}
                        {reportSearchResults.query} »
                      </span>
                      <button
                        type="button"
                        onClick={() => setReportSearch('')}
                        className="rounded bg-black/30 px-2 py-0.5 text-[11px] font-medium hover:bg-black/50"
                      >
                        Voir tout le rapport
                      </button>
                    </div>
                    <MarkdownView markdown={reportSearchResults.filteredMarkdown} />
                  </div>
                ) : (
                  <div className="rounded-lg border border-white/10 bg-[#0e1420] p-8 text-center text-sm text-slate-400">
                    Aucun passage ne correspond à « {reportSearchResults.query} » dans ce rapport.
                  </div>
                )
              ) : (
                <MarkdownView markdown={activeReport.markdown} />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
