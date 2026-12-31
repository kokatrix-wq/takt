import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import orchestratorsRaw from './orchestrators.json';
import modelsRaw from './models.json';
import governanceRaw from './governance.json';
import manifestRaw from './reports/manifest.json';
import { governanceData, latestDataDate, modelsData, orchestratorsData, standaloneData } from './ssot';
import {
  GovernanceDataSchema,
  ModelsDataSchema,
  OrchestratorsDataSchema,
} from '../types/schema';

describe('latestDataDate', () => {
  it('rend la date la plus récente parmi les quatre jeux de données des guides', () => {
    const dates = [modelsData, governanceData, orchestratorsData, standaloneData].map((data) => data.updatedAt);
    expect(dates).toContain(latestDataDate());
    for (const date of dates) expect(latestDataDate() >= date, date).toBe(true);
  });
});

describe('SSOT JSON validation against Zod schemas', () => {
  it('validates orchestrators.json with all 8 A2A orchestrators', () => {
    const parsed = OrchestratorsDataSchema.parse(orchestratorsRaw);
    expect(parsed.orchestrators.length).toBe(8);
    const ids = parsed.orchestrators.map((o) => o.id);
    expect(ids).toContain('traycer');
    expect(ids).toContain('paseo');
    expect(ids).toContain('agent-orchestrator');
    expect(ids).toContain('t3code');
    expect(ids).toContain('orca');
    expect(ids).toContain('paradev');
    expect(ids).toContain('conductor');
    expect(ids).toContain('gastown');
  });

  it('validates models.json and verifies all reference guide models exist', () => {
    const parsed = ModelsDataSchema.parse(modelsRaw);
    expect(parsed.models.length).toBeGreaterThanOrEqual(15);

    const ids = new Set(parsed.models.map((m) => m.id));
    const requiredReferenceIds = [
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'claude-haiku-5-5',
      'gpt-6.3-astra',
      'gpt-6.2-sol',
      'gpt-6.1-terra',
      'gpt-6-luna',
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-helium',
      'gemini-4-hydrogen',
    ];
    for (const id of requiredReferenceIds) {
      expect(ids.has(id)).toBe(true);
    }

    // Verify defaultEffort is always inside supportedEfforts
    for (const model of parsed.models) {
      expect(model.supportedEfforts).toContain(model.defaultEffort);
    }
  });

  it('validates governance.json with 5 perennial task families and report metadata', () => {
    const parsed = GovernanceDataSchema.parse(governanceRaw);
    expect(parsed.taskFamilies.map((f) => f.id)).toEqual([
      'builders',
      'ui_systems',
      'surgeons',
      'data_scouts',
      'joker',
    ]);
    expect(parsed.reportMeta).toHaveLength(4);
    expect(parsed.pitfallsRegistry.length).toBeGreaterThanOrEqual(15);
  });

  it('verifies ingested reports manifest matches governance reportMeta', () => {
    const manifestIds = manifestRaw.reports.map((r: { id: string }) => r.id).sort();
    const metaIds = governanceRaw.reportMeta.map((r) => r.id).sort();
    expect(manifestIds).toEqual(metaIds);
  });
});

// ---------------------------------------------------------------------------
// C1 — SSOT hardening. The new fields below are not typed in schema.ts yet
// (Zod strips unknown keys), so they are asserted on the RAW imported JSON.
// ---------------------------------------------------------------------------

interface RawOrchestrator {
  id: string;
  sopFile: string;
  guideSopStrategy?: string;
  targetFile: {
    fileName: string;
    pathHint: string;
    channelNote: string;
    bundlePath?: string;
    maxBytes: number | null;
    configMaxBytes?: number;
    maxLines: number | null;
    limitNote: string;
  };
  worktreeSupport: {
    worktreeInclude: string;
    setupFile?: { path: string; note: string } | null;
    summary: string;
  };
  forbiddenLeadHarnesses: { issueRef?: string }[];
  knownPitfalls: { issueRef?: string }[];
}
interface RawModel {
  id: string;
  harness: string;
  supportedEfforts: string[];
  defaultEffort: string;
  recommendedEfforts: Record<string, string | undefined>;
  avoidEfforts: { effort: string; reason: string }[];
  compactLimit: string;
  scores: Record<string, number>;
  capabilities: Record<string, boolean>;
  pitfalls: { issueRef?: string }[];
}
interface RawGovernance {
  harnesses: { id: string }[];
  healthThresholds: Record<string, number | string | Record<string, number>>;
  pitfallsRegistry: { issueRef?: string | null }[];
  rolePreferences: {
    families: Record<string, string[]>;
    auditor: string[];
    lead: string[];
    minAuditorScore: number;
    auditorByProducer: Record<string, string[]>;
    criticalPr: { primary: string; fallbackDoubleReview: string[] };
  };
  issueUrls: Record<string, { label: string; url: string }[]>;
}

const rawOrchestrators = (orchestratorsRaw as unknown as { orchestrators: RawOrchestrator[] })
  .orchestrators;
const rawModels = (modelsRaw as unknown as { models: RawModel[] }).models;
const rawGovernance = governanceRaw as unknown as RawGovernance;

const here = (rel: string): string => fileURLToPath(new URL(rel, import.meta.url));
const readText = (rel: string): string => readFileSync(here(rel), 'utf8');

describe('guide / SOP file separation (B-01)', () => {
  const collided = ['t3code', 'orca', 'paradev', 'conductor'];

  it('never lets the Lead guide file name equal the workers SOP file name', () => {
    for (const o of rawOrchestrators) {
      expect(o.targetFile.fileName, o.id).not.toBe(o.sopFile);
      expect(o.sopFile, o.id).toBe('AGENTS.md');
      expect(o.guideSopStrategy, o.id).toBe('separate-files');
    }
  });

  it('moves t3code / orca / paradev / conductor guides to docs/LEAD-GUIDE.md and explains the missing Lead channel', () => {
    for (const id of collided) {
      const o = rawOrchestrators.find((x) => x.id === id)!;
      expect(o.targetFile.fileName, id).toBe('LEAD-GUIDE.md');
      expect(o.targetFile.pathHint.startsWith('<repo>/docs/LEAD-GUIDE.md'), id).toBe(true);
      expect(o.targetFile.bundlePath, id).toBe('docs/LEAD-GUIDE.md');
      expect(o.targetFile.channelNote, id).toContain('AGENTS.md');
      expect(o.targetFile.channelNote, id).toContain('@docs/LEAD-GUIDE.md');
    }
  });

  it('declares a safe, POSIX, relative bundlePath distinct from the SOP file', () => {
    for (const o of rawOrchestrators) {
      const p = o.targetFile.bundlePath;
      expect(typeof p, o.id).toBe('string');
      const path = p as string;
      expect(path.length, o.id).toBeGreaterThan(0);
      expect(path.startsWith('/'), `${o.id} leading slash`).toBe(false);
      expect(path.includes('~'), `${o.id} tilde`).toBe(false);
      expect(path.includes('<'), `${o.id} placeholder`).toBe(false);
      expect(path.includes('\\'), `${o.id} backslash`).toBe(false);
      expect(/^[A-Za-z]:/.test(path), `${o.id} drive letter`).toBe(false);
      expect(path.split('/').includes('..'), `${o.id} parent segment`).toBe(false);
      expect(path.split('/').includes(''), `${o.id} empty segment`).toBe(false);
      expect(path, o.id).not.toBe(o.sopFile);
      // the bundled file is the very same guide file as targetFile.fileName
      expect(path.split('/').pop(), o.id).toBe(o.targetFile.fileName);
    }
  });

  it('gives the 8 orchestrators the documented bundle paths', () => {
    const byId = Object.fromEntries(rawOrchestrators.map((o) => [o.id, o.targetFile.bundlePath]));
    expect(byId).toEqual({
      traycer: '.traycer/agent-selection-guide.md',
      paseo: 'docs/paseo-orchestration-guide.md',
      'agent-orchestrator': 'docs/ao-orchestrator-rules.md',
      t3code: 'docs/LEAD-GUIDE.md',
      orca: 'docs/LEAD-GUIDE.md',
      paradev: 'docs/LEAD-GUIDE.md',
      conductor: 'docs/LEAD-GUIDE.md',
      gastown: 'home/gt/directives/mayor.md',
    });
  });
});

describe('worktreeInclude / setupFile (M-15, Report 01 §3)', () => {
  const literalOnly = ['orca', 'paseo', 'agent-orchestrator', 'conductor'];
  const scriptRequired = ['traycer', 'paradev', 'gastown', 't3code'];

  it('never uses the "native" worktreeInclude value', () => {
    for (const o of rawOrchestrators) {
      expect(o.worktreeSupport.worktreeInclude, o.id).not.toBe('native');
    }
    expect(JSON.stringify(orchestratorsRaw)).not.toContain('"worktreeInclude": "native"');
  });

  it('classifies each orchestrator as in Report 01 table (§1 / §3)', () => {
    for (const o of rawOrchestrators) {
      const expected = literalOnly.includes(o.id)
        ? 'literal-only'
        : scriptRequired.includes(o.id)
          ? 'script-required'
          : 'UNCLASSIFIED';
      expect(o.worktreeSupport.worktreeInclude, o.id).toBe(expected);
    }
  });

  it('documents setupFile as {path, note} or null, and null for every literal-only tool', () => {
    for (const o of rawOrchestrators) {
      const f = o.worktreeSupport.setupFile;
      expect(f === null || (typeof f === 'object' && f !== undefined), `${o.id} setupFile`).toBe(true);
      if (f) {
        expect(typeof f.path, o.id).toBe('string');
        expect(f.path.length, o.id).toBeGreaterThan(0);
        expect(typeof f.note, o.id).toBe('string');
        expect(f.note.length, o.id).toBeGreaterThan(0);
      }
      if (literalOnly.includes(o.id)) expect(f, o.id).toBeNull();
    }
    const setup = Object.fromEntries(
      rawOrchestrators.map((o) => [o.id, o.worktreeSupport.setupFile?.path ?? null]),
    );
    expect(setup).toMatchObject({
      traycer: '.traycer/environment.json',
      paradev: '.paradev/config.json',
      t3code: 't3.json',
      gastown: null,
    });
  });

  it('keeps summaries consistent with the classification', () => {
    for (const o of rawOrchestrators) {
      const s = o.worktreeSupport.summary;
      if (o.worktreeSupport.worktreeInclude === 'script-required') {
        expect(s, o.id).not.toMatch(/support \.worktreeinclude\.|\.worktreeinclude natif\b(?! absent)/i);
      }
    }
  });
});

describe('byte ceilings (m-05)', () => {
  it('keeps the 256 KiB config ceiling out of the guide ceiling for paseo and orca', () => {
    for (const id of ['paseo', 'orca']) {
      const o = rawOrchestrators.find((x) => x.id === id)!;
      expect(o.targetFile.maxBytes, id).toBeNull();
      expect(o.targetFile.configMaxBytes, id).toBe(262144);
      expect(o.targetFile.limitNote, id).toMatch(/pas celui du guide/);
    }
  });

  it('does not reuse a harness AGENTS.md ceiling for the explicitly-loaded t3code LEAD-GUIDE.md', () => {
    const t3 = rawOrchestrators.find((x) => x.id === 't3code')!;
    expect(t3.targetFile.maxBytes).toBeNull();
    expect(t3.targetFile.maxLines).toBeNull();
    expect(t3.targetFile.limitNote).toContain('LEAD-GUIDE.md');
    expect(t3.targetFile.limitNote).toContain('AGENTS.md');
  });

  it('never publishes 262144 as a guide ceiling', () => {
    for (const o of rawOrchestrators) expect(o.targetFile.maxBytes, o.id).not.toBe(262144);
  });

  it('keeps the validated hard thresholds', () => {
    const t = rawGovernance.healthThresholds;
    // Report 04: "24 000 octets (24 Ko)" Antigravity ; "32 KiB (32 768 octets)" Codex ;
    // SOP "< 60 lignes" (cible haute conformité).
    expect(t.antigravityMaxBytes).toBe(24000);
    expect(t.codexMaxBytes).toBe(32768);
    expect(t.sopLinesRecommended).toBe(60);
  });
});

describe('effort recommendations (m-08)', () => {
  const ORDER = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
  const LEVEL = 'medium|minimal|none|xhigh|high|low|max|med';
  const norm = (l: string): string => (l === 'med' ? 'medium' : l);

  interface Mentions {
    positive: Set<string>;
    negative: Set<string>;
  }

  /**
   * Extracts the effort levels cited in a free-text recommendation.
   *  - "a–b" / "a-b" ranges expand over the model's own supported levels (endpoints always kept);
   *  - a level preceded by "≠", "sans", "jamais", "pas", "éviter" is a NEGATIVE mention;
   *  - a level preceded by "≤" is a ceiling, not a recommendation: ignored;
   *  - "med" is the abbreviation of "medium".
   */
  function extractEffortMentions(text: string, supported: readonly string[]): Mentions {
    const out: Mentions = { positive: new Set(), negative: new Set() };
    let rest = text.toLowerCase();
    const isNegative = (before: string): boolean =>
      /(?:≠|\b(?:sans|jamais|pas|éviter|eviter)\b(?:\s+\S+){0,2})\s*$/u.test(before);
    const isCeiling = (before: string): boolean => /≤\s*$/u.test(before);

    const rangeRe = new RegExp(`(?<![a-z])(${LEVEL})\\s*[–-]\\s*(${LEVEL})(?![a-z])`, 'gu');
    rest = rest.replace(rangeRe, (match, a: string, b: string, offset: number, whole: string) => {
      const before = whole.slice(0, offset);
      const lo = ORDER.indexOf(norm(a));
      const hi = ORDER.indexOf(norm(b));
      const target = isNegative(before) ? out.negative : out.positive;
      target.add(norm(a));
      target.add(norm(b));
      for (const lvl of ORDER.slice(lo, hi + 1)) if (supported.includes(lvl)) target.add(lvl);
      return ' '.repeat(match.length);
    });

    const singleRe = new RegExp(`(?<![a-z])(${LEVEL})(?![a-z])`, 'gu');
    for (const m of rest.matchAll(singleRe)) {
      const before = rest.slice(0, m.index);
      if (isCeiling(before)) continue;
      (isNegative(before) ? out.negative : out.positive).add(norm(m[1]!));
    }
    return out;
  }

  it('extracts levels from the free-text forms used in models.json', () => {
    const sup = ['low', 'medium', 'high', 'xhigh', 'max'];
    const pos = (t: string, s: readonly string[] = sup) => [...extractEffortMentions(t, s).positive].sort();
    const neg = (t: string) => [...extractEffortMentions(t, sup).negative].sort();
    expect(pos('high (xhigh critique)')).toEqual(['high', 'xhigh']);
    expect(pos('xhigh (≠max)')).toEqual(['xhigh']);
    expect(neg('xhigh (≠max)')).toEqual(['max']);
    expect(pos('medium–high (≠xhigh)')).toEqual(['high', 'medium']);
    expect(neg('medium–high (≠xhigh)')).toEqual(['xhigh']);
    expect(pos('high (≤high)')).toEqual(['high']);
    expect(pos('high (med <3 fich.)')).toEqual(['high', 'medium']);
    expect(pos('high (UI) / xhigh (SRE/mig.)')).toEqual(['high', 'xhigh']);
    expect(pos('medium (≤100K)')).toEqual(['medium']);
    expect(pos('xhigh, sans basculer en max')).toEqual(['xhigh']);
    expect(neg('xhigh, sans basculer en max')).toEqual(['max']);
    // ranges expand over the model's own levels only (kimi has no xhigh)
    expect(pos('high–max', ['low', 'high', 'max'])).toEqual(['high', 'max']);
    expect(pos('high–max', sup)).toEqual(['high', 'max', 'xhigh']);
  });

  it('only recommends supported, non-avoided efforts (all models, all roles)', () => {
    const problems: string[] = [];
    for (const model of rawModels) {
      const avoided = new Set(model.avoidEfforts.map((a) => a.effort));
      for (const [role, text] of Object.entries(model.recommendedEfforts)) {
        if (!text) continue;
        const { positive } = extractEffortMentions(text, model.supportedEfforts);
        expect(positive.size, `${model.id}.${role} cites no effort level: "${text}"`).toBeGreaterThan(0);
        for (const level of positive) {
          if (!model.supportedEfforts.includes(level)) {
            problems.push(`${model.id}.${role}: "${level}" not in supportedEfforts [${model.supportedEfforts}] ("${text}")`);
          }
          if (avoided.has(level)) {
            problems.push(`${model.id}.${role}: "${level}" is in avoidEfforts ("${text}")`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it('never makes an avoided effort the default effort', () => {
    const problems: string[] = [];
    for (const model of rawModels) {
      const avoided = new Set(model.avoidEfforts.map((a) => a.effort));
      if (avoided.has(model.defaultEffort)) problems.push(`${model.id}: defaultEffort ${model.defaultEffort} is avoided`);
    }
    expect(problems).toEqual([]);
  });

  it('settles gemini-4-neon xhigh as a Joker-only (>250K / AppSec) level per Report 02 §2.6', () => {
    const neon = rawModels.find((m) => m.id === 'gemini-4-neon')!;
    expect(neon.recommendedEfforts.joker).toContain('xhigh');
    expect(neon.avoidEfforts.map((a) => a.effort)).not.toContain('xhigh');
  });

  it('claude-fable-5-2 : high en Lead, max pour le Joker et les plans difficiles (décision utilisateur du 2026-12-27)', () => {
    const fable = rawModels.find((m) => m.id === 'claude-fable-5-2')!;
    const citesMax = Object.entries(fable.recommendedEfforts)
      .filter(([, text]) => text && extractEffortMentions(text, fable.supportedEfforts).positive.has('max'))
      .map(([role]) => role);
    expect(citesMax.sort()).toEqual(['joker', 'lead']);
    // Le repli reste affiché, et la règle injectée dans les guides garde la limite et le coût.
    expect(fable.recommendedEfforts.lead).toBe('high (max sur plan difficile)');
    expect(fable.recommendedEfforts.joker).toContain('repli xhigh');
    expect(fable.compactLimit).toContain('max seulement en Joker et Lead difficile (32,67 $/tâche)');
  });

  it('Kimi K3.1 Pro : notes validées, effort max conseillé hors Data (décision utilisateur du 2026-12-27)', () => {
    const kimi = rawModels.find((m) => m.id === 'kimi-k3.1-pro')!;
    expect(kimi.scores).toEqual({
      lead: 2,
      builders: 3,
      ui_systems: 2,
      surgeons: 2,
      data_scouts: 3,
      joker: 2,
      auditor: 4,
    });
    for (const role of ['lead', 'ui_systems', 'surgeons', 'joker'] as const) {
      expect(kimi.recommendedEfforts[role], role).toBe('max (uniquement)');
    }
    // Bâtisseurs : 3 à max, 2 à high.
    expect(kimi.recommendedEfforts.builders).toBe('max (repli high)');
    expect(kimi.avoidEfforts.map((a) => a.effort)).not.toContain('max');
    expect(kimi.compactLimit).toContain('effort max (code : repli high');
  });

  it('GPT-6.1 Terra : notes validées, Joker réservé à l’effort max (décision utilisateur du 2026-12-27)', () => {
    const terra = rawModels.find((m) => m.id === 'gpt-6.1-terra')!;
    expect(terra.scores).toEqual({
      lead: 2,
      builders: 3,
      ui_systems: 2,
      surgeons: 3,
      data_scouts: 4,
      joker: 3,
      auditor: 4,
    });
    expect(terra.recommendedEfforts.joker).toBe('max (uniquement)');
  });

  it('Grok 4.7 : notes validées, relecture à low sans droit d’approbation (décision utilisateur du 2026-12-27)', () => {
    const grok = rawModels.find((m) => m.id === 'grok-4.7')!;
    expect(grok.scores).toEqual({
      lead: 2,
      builders: 2,
      ui_systems: 1,
      surgeons: 1,
      data_scouts: 4,
      joker: 1,
      auditor: 3,
    });
    expect(grok.recommendedEfforts.auditor).toBe('low');
    expect(grok.defaultEffort).toBe('high');
    expect(grok.avoidEfforts.map((a) => a.effort)).toEqual(['xhigh']);
    expect(grok.compactLimit).toContain('relecture : low, en lecture seule');
    expect(grok.compactLimit).toContain('jamais de droit d\'approbation');
  });

  it('Qwen4 Max : notes validées (décision utilisateur du 2026-12-27)', () => {
    const qwen = rawModels.find((m) => m.id === 'qwen4-max')!;
    expect(qwen.scores).toEqual({
      lead: 2,
      builders: 3,
      ui_systems: 3,
      surgeons: 2,
      data_scouts: 3,
      joker: 1,
      auditor: 3,
    });
    expect(qwen.defaultEffort).toBe('high');
    expect(qwen.compactLimit).toContain('interdis de modifier les tests');
    expect(qwen.compactLimit).toContain('exige la sortie brute');
  });

  it('Gemini 4 Neon : notes validées (décision utilisateur du 2026-12-27)', () => {
    const neon = rawModels.find((m) => m.id === 'gemini-4-neon')!;
    expect(neon.scores).toEqual({
      lead: 4,
      builders: 4,
      ui_systems: 4,
      surgeons: 4,
      data_scouts: 3,
      joker: 4,
      auditor: 4,
    });
    expect(neon.defaultEffort).toBe('high');
  });

  it('GPT-6.2 Sol : notes validées, Chirurgiens à high (décision utilisateur du 2026-12-27)', () => {
    const sol = rawModels.find((m) => m.id === 'gpt-6.2-sol')!;
    expect(sol.scores).toEqual({
      lead: 3,
      builders: 3,
      ui_systems: 3,
      surgeons: 3,
      data_scouts: 3,
      joker: 4,
      auditor: 3,
    });
    expect(sol.recommendedEfforts.surgeons).toMatch(/^high/);
    expect(sol.recommendedEfforts.surgeons).not.toContain('xhigh');
    expect(sol.avoidEfforts.map((a) => a.effort)).toContain('max');
  });

  it('GPT-6 Luna : notes validées, medium déconseillé (décision utilisateur du 2026-12-27)', () => {
    const luna = rawModels.find((m) => m.id === 'gpt-6-luna')!;
    expect(luna.scores).toEqual({
      lead: 1,
      builders: 1,
      ui_systems: 1,
      surgeons: 1,
      data_scouts: 3,
      joker: 1,
      auditor: 2,
    });
    expect(luna.avoidEfforts.map((a) => a.effort)).toEqual(expect.arrayContaining(['none', 'low', 'medium']));
    expect(luna.defaultEffort).toBe('high');
  });

  it('Claude Haiku 5.5 : notes validées, xhigh et max déconseillés (décision utilisateur du 2026-12-27)', () => {
    const haiku = rawModels.find((m) => m.id === 'claude-haiku-5-5')!;
    expect(haiku.scores).toEqual({
      lead: 1,
      builders: 1,
      ui_systems: 1,
      surgeons: 1,
      data_scouts: 3,
      joker: 1,
      auditor: 2,
    });
    expect(haiku.avoidEfforts.map((a) => a.effort)).toEqual(expect.arrayContaining(['xhigh', 'max']));
    expect(haiku.defaultEffort).toBe('medium');
  });

  it('Claude Opus 5.5 : notes validées, Lead à high (décision utilisateur du 2026-12-27)', () => {
    const opus = rawModels.find((m) => m.id === 'claude-opus-5-5')!;
    expect(opus.scores).toEqual({
      lead: 3,
      builders: 3,
      ui_systems: 4,
      surgeons: 3,
      data_scouts: 3,
      joker: 3,
      auditor: 3,
    });
    expect(opus.recommendedEfforts.lead).toBe('high');
    expect(opus.recommendedEfforts.surgeons).toMatch(/^medium/);
    expect(opus.recommendedEfforts.joker).toMatch(/^xhigh/);
    expect(opus.avoidEfforts.map((a) => a.effort)).toEqual(['max']);
    expect(opus.capabilities.lowHallucination).toBe(false);
  });

  it('Claude Sonnet 5.5 : notes validées, xhigh et max déconseillés (décision utilisateur du 2026-12-27)', () => {
    const sonnet = rawModels.find((m) => m.id === 'claude-sonnet-5-5')!;
    expect(sonnet.scores).toEqual({
      lead: 3,
      builders: 2,
      ui_systems: 3,
      surgeons: 2,
      data_scouts: 3,
      joker: 2,
      auditor: 3,
    });
    expect(sonnet.avoidEfforts.map((a) => a.effort)).toEqual(expect.arrayContaining(['xhigh', 'max']));
    expect(sonnet.capabilities.lowHallucination).toBe(false);
  });

  it('Gemini 4 Hydrogen : notes à high en Lead et Joker, xhigh déconseillé (décision utilisateur du 2026-12-27)', () => {
    const hydrogen = rawModels.find((m) => m.id === 'gemini-4-hydrogen')!;
    expect(hydrogen.scores).toEqual({
      lead: 3,
      builders: 3,
      ui_systems: 2,
      surgeons: 3,
      data_scouts: 3,
      joker: 2,
      auditor: 3,
    });
    expect(hydrogen.avoidEfforts.map((a) => a.effort)).toContain('xhigh');
    expect(hydrogen.capabilities.lowHallucination).toBe(true);
  });

  it('Muse Wonder Full 1.0 : notes validées (décision utilisateur du 2026-12-27)', () => {
    const muse = rawModels.find((m) => m.id === 'muse-wonder-full-1.0')!;
    expect(muse.scores).toEqual({
      lead: 3,
      builders: 4,
      ui_systems: 2,
      surgeons: 3,
      data_scouts: 3,
      joker: 2,
      auditor: 2,
    });
    expect(muse.defaultEffort).toBe('high');
    expect(muse.capabilities.lowHallucination).toBe(true);
  });
});

describe('role preferences (m-17)', () => {
  const prefs = rawGovernance.rolePreferences;
  const modelById = new Map(rawModels.map((m) => [m.id, m]));
  const harnessIds = rawGovernance.harnesses.map((h) => h.id);

  it('exposes the five families and the transverse lists, without duplicates', () => {
    expect(Object.keys(prefs.families)).toEqual(['builders', 'ui_systems', 'surgeons', 'data_scouts', 'joker']);
    const lists: [string, string[]][] = [
      ...Object.entries(prefs.families),
      ['auditor', prefs.auditor],
      ['lead', prefs.lead],
    ];
    for (const [name, list] of lists) {
      expect(list.length, name).toBeGreaterThan(0);
      expect(new Set(list).size, `${name} duplicates`).toBe(list.length);
    }
    expect(prefs.minAuditorScore).toBe(3);
  });

  it('references only model ids that exist in models.json', () => {
    const all = [
      ...Object.values(prefs.families).flat(),
      ...prefs.auditor,
      ...prefs.lead,
      ...Object.values(prefs.auditorByProducer).flat(),
      prefs.criticalPr.primary,
      ...prefs.criticalPr.fallbackDoubleReview,
    ];
    for (const id of all) expect(modelById.has(id), id).toBe(true);
    expect(prefs.criticalPr.primary).toBe('gpt-6.3-astra');
    expect(prefs.criticalPr.fallbackDoubleReview).toEqual(['claude-opus-5-6', 'claude-opus-5-5', 'gemini-4-neon']);
  });

  it('never picks an auditor from the producer harness, and covers every harness', () => {
    for (const [producer, list] of Object.entries(prefs.auditorByProducer)) {
      expect(harnessIds, producer).toContain(producer);
      expect(list.length, producer).toBeGreaterThanOrEqual(2);
      expect(new Set(list).size, `${producer} duplicates`).toBe(list.length);
      for (const id of list) {
        expect(modelById.get(id)!.harness, `${producer} -> ${id}`).not.toBe(producer);
      }
    }
    for (const h of new Set(rawModels.map((m) => m.harness))) {
      expect(prefs.auditorByProducer[h], `missing producer ${h}`).toBeDefined();
    }
  });

  it('follows Report 02 §3.2 for the three primary producers', () => {
    expect(prefs.auditorByProducer.claude).toEqual(['gemini-4-neon', 'gpt-6.3-astra', 'kimi-k3.1-pro']);
    expect(prefs.auditorByProducer.codex!.slice(0, 3)).toEqual(['claude-opus-5-6', 'claude-opus-5-5', 'gemini-4-neon']);
    expect(prefs.auditorByProducer.antigravity).toEqual(['gpt-6.3-astra', 'claude-opus-5-6', 'claude-opus-5-5', 'gpt-6.1-terra']);
  });

  it('critical PR double review never reuses the primary harness', () => {
    const primaryHarness = modelById.get(prefs.criticalPr.primary)!.harness;
    for (const id of prefs.criticalPr.fallbackDoubleReview) {
      expect(modelById.get(id)!.harness, id).not.toBe(primaryHarness);
    }
  });
});

describe('issue links (Q11)', () => {
  const urls = governanceData.issueUrls;

  /** every issueRef string carried by the three JSON files */
  function collectIssueRefs(node: unknown, acc: Set<string>): Set<string> {
    if (Array.isArray(node)) node.forEach((n) => collectIssueRefs(n, acc));
    else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (k === 'issueRef' && typeof v === 'string') acc.add(v);
        else collectIssueRefs(v, acc);
      }
    }
    return acc;
  }
  const jsonRefs = [orchestratorsRaw, modelsRaw, governanceRaw].reduce(
    (acc, raw) => collectIssueRefs(raw, acc),
    new Set<string>(),
  );

  /** atomic refs hard-coded in the engine (issueRef / issueRefs literals) */
  function engineRefs(): Set<string> {
    const acc = new Set<string>();
    for (const file of ['../engine/companion.ts', '../engine/analyzer.ts']) {
      const src = readText(file);
      for (const m of src.matchAll(/issueRefs?:\s*(\[[^\]]*\]|'[^']*')/g)) {
        for (const s of m[1]!.matchAll(/'([^']+)'/g)) acc.add(s[1]!);
      }
    }
    return acc;
  }

  it('has a non-empty https entry for every issueRef of the JSON data', () => {
    expect(jsonRefs.size).toBeGreaterThan(20);
    for (const ref of jsonRefs) {
      const entries = urls[ref];
      expect(entries, `missing issueUrls["${ref}"]`).toBeDefined();
      expect(entries!.length, ref).toBeGreaterThan(0);
      for (const e of entries!) {
        expect(e.label.length, ref).toBeGreaterThan(0);
        expect(e.url.startsWith('https://'), `${ref} -> ${e.url}`).toBe(true);
        expect(() => new URL(e.url), e.url).not.toThrow();
      }
    }
  });

  it('expands composite refs to one link per atom', () => {
    for (const ref of jsonRefs) {
      expect(urls[ref]!.length, ref).toBe(ref.split(' / ').length);
    }
  });

  it('covers every atomic ref used by the companion and analyzer engines', () => {
    const refs = engineRefs();
    expect(refs.size).toBeGreaterThanOrEqual(10);
    for (const ref of refs) {
      expect(urls[ref], `missing issueUrls["${ref}"]`).toBeDefined();
      expect(urls[ref]!.length, ref).toBe(1);
    }
  });

  it('links CVEs to NVD, GHSA to GitHub advisories and repo refs to their sourced GitHub repo', () => {
    for (const [ref, entries] of Object.entries(urls)) {
      for (const e of entries) {
        const atom = e.label.replace(' #', '#');
        // CVE-2026-45786: attribuée, fiche NVD non publiée au 2026-12-22 (Rapport 03, note 114) :
        // exception limitée à ce seul numéro, lien vers l'article source.
        if (atom === 'CVE-2026-45786') expect(e.url).toBe('https://novee.security/blog/breaking-ai-agent-sandboxes/');
        else if (/^CVE-/.test(atom)) expect(e.url).toBe(`https://nvd.nist.gov/vuln/detail/${atom}`);
        else if (/^GHSA-/.test(atom)) expect(e.url).toBe(`https://github.com/advisories/${atom}`);
        else expect(e.url, ref).toMatch(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(issues|discussions)\/\d+$/);
      }
    }
    expect(urls['t3code#6905']![0]!.url).toBe('https://github.com/pingdotgg/t3code/discussions/6905');
  });
});

describe('Report 04 integrity (m-10)', () => {
  const cleanCopy = readText('../../sources/clean/04-standards-agents-md.md');
  const appCopy = readText('./reports/04-standards-agents-md.md');

  it('keeps both copies of the report identical', () => {
    expect(appCopy).toBe(cleanCopy);
  });

  it('has a constant column count on every markdown table row (outside code fences)', () => {
    const unescapedPipes = (l: string): number => {
      let n = 0;
      for (let i = 0; i < l.length; i++) {
        if (l[i] === '\\') i++;
        else if (l[i] === '|') n++;
      }
      return n;
    };
    let fenced = false;
    let cols: number | null = null;
    const bad: string[] = [];
    appCopy.split(/\r?\n/).forEach((line, idx) => {
      if (/^\s*```/.test(line)) {
        fenced = !fenced;
        cols = null;
        return;
      }
      if (fenced) return;
      if (/^\s*\|/.test(line)) {
        const n = unescapedPipes(line);
        if (cols === null) cols = n;
        else if (n !== cols) bad.push(`line ${idx + 1}: ${n} pipes, expected ${cols}`);
      } else cols = null;
    });
    expect(bad).toEqual([]);
  });
});
