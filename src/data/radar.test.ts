import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DeltaSchema,
  RegistrySchema,
  STALE_AFTER_DAYS,
  WATCH_J7_DAYS,
  type Delta,
  type Registry,
} from '../../research/registry.schema';
// @ts-expect-error -- plain ESM script, no type declarations
import * as radarModule from '../../scripts/radar.mjs';
import { ModelCardSchema, type ModelCard } from '../types/model-card.schema';

type ExecGhResult = { stdout: string; stderr?: string };
type ExecGhFn = (args: string[]) => Promise<ExecGhResult>;
type FetchLike = (url: string, init?: RequestInit) => Promise<{
  ok: boolean;
  status: number;
  statusText?: string;
  json: () => Promise<unknown>;
}>;

type RunRadarResult = {
  exitCode: number;
  registry: Registry | null;
  delta: Delta | null;
  fatalErrors: string[];
  updatedCards: { file: string; modelId: string; content: string }[];
  summaryMarkdown: string | null;
  alertMarkdown: string | null;
};

const {
  runRadar,
  formatCliSummary,
  renderMarkdownSummary,
  hasActionableDelta,
  computeAlertFingerprint,
  extractAlertFingerprint,
  shouldPostAlertComment,
  renderAlertComment,
  parseGithubIssueUrl,
} = radarModule as unknown as {
  runRadar: (options: {
    root: string;
    dryRun?: boolean;
    offline?: boolean;
    updateIssues?: boolean;
    summaryPath?: string | null;
    alertPath?: string | null;
    alertOwner?: string | null;
    now?: () => Date;
    execGh?: ExecGhFn;
    fetchFn?: FetchLike;
    openrouterTimeoutMs?: number;
  }) => Promise<RunRadarResult>;
  formatCliSummary: (delta: Delta, options?: { dryRun?: boolean; offline?: boolean; updateIssues?: boolean }) => string;
  renderMarkdownSummary: (delta: Delta, registry: Registry) => string;
  hasActionableDelta: (delta: Delta) => boolean;
  computeAlertFingerprint: (delta: Delta) => string;
  extractAlertFingerprint: (body: string) => string | null;
  shouldPostAlertComment: (alertBody: string, previousBotCommentBodies?: string[]) => boolean;
  renderAlertComment: (delta: Delta, options?: { owner?: string }) => string | null;
  parseGithubIssueUrl: (url: string) => { repo: string; issueNumber: number; key: string; url: string } | null;
};

const URL_A = 'https://example.com/a';

function makeCard(overrides: Partial<ModelCard> & { id: string; provider?: string }): ModelCard {
  const score = { score: 3, justification: 'Fait vérifiable.' };
  const base: ModelCard = {
    schemaVersion: 2,
    enrichment: 'skeleton',
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    provider: overrides.provider ?? 'Anthropic',
    harnesses: ['claude'],
    status: 'active',
    releaseDate: '2026-11-01',
    lastVerifiedAt: null,
    verifiedBy: { workerModel: null, auditorModel: null },
    effortsSupported: ['low', 'high'],
    recommendedEffortByRole: { lead: 'high' },
    roleScores: {
      lead: score,
      builders: score,
      ui_systems: score,
      surgeons: score,
      data_scouts: score,
      joker: score,
      auditor: score,
    },
    strengths: [],
    benchmarks: { independent: [], vendor: [] },
    economics: {
      apiInputPerM: 3,
      apiOutputPerM: 15,
      apiCacheReadPerM: null,
      priceSourceUrl: URL_A,
      realCostPerTask: null,
      speedTokPerSec: null,
      verbosityNote: null,
    },
    contextWindow: {
      advertised: { tokensK: 200, label: '200K', sourceUrl: URL_A },
      reliableThreshold: { tokensK: null, label: 'Non documenté', sourceUrl: null },
      rotBehavior: null,
    },
    effortPitfalls: [],
    intrinsicLimits: [],
    pricingCliffs: [],
    subscriptionConstraints: [],
    harnessBugs: [],
    injectableRule: `${overrides.id} : règle courte`,
    fieldNotes: [],
    sources: [{ title: 'Source', url: URL_A, type: 'official_doc', accessedAt: '2026-12-01' }],
    engine: null,
  };
  return { ...base, ...overrides };
}

function makeBug(
  repo: string,
  issueNumber: number,
  status: 'open' | 'mitigated' | 'fixed',
  lastCheckedAt = '2026-12-01',
) {
  return {
    id: `${repo.split('/')[1]}-${issueNumber}`,
    repo,
    issueNumber,
    url: `https://github.com/${repo}/issues/${issueNumber}`,
    harness: 'claude' as const,
    severity: 'high' as const,
    status,
    symptom: 'Symptôme',
    workaround: 'Contournement',
    lastCheckedAt,
  };
}

function writeJson(file: string, data: unknown) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function createFixture(root: string, registry: Registry, cards: { relPath: string; card: ModelCard }[]) {
  mkdirSync(join(root, 'research'), { recursive: true });
  writeJson(join(root, 'research/registry.json'), registry);
  for (const { relPath, card } of cards) {
    const full = join(root, relPath);
    mkdirSync(join(full, '..'), { recursive: true });
    writeJson(full, card);
  }
}

function okFetch(models: unknown[]): FetchLike {
  return async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({ data: models }),
  });
}

function baseRegistry(overrides: Partial<Registry> = {}): Registry {
  return {
    version: 1,
    lastRadarAt: null,
    models: [
      {
        id: 'claude-alpha',
        provider: 'Anthropic',
        tier: 'documented',
        wave: 1,
        path: 'data/models/anthropic/claude-alpha.json',
        status: 'active',
        enrichment: 'skeleton',
        lastVerifiedAt: '2026-12-20',
        lastCheckedAt: null,
        openrouterId: 'anthropic/claude-alpha',
        note: null,
      },
      {
        id: 'claude-beta',
        provider: 'Anthropic',
        tier: 'documented',
        wave: 1,
        path: 'data/models/anthropic/claude-beta.json',
        status: 'active',
        enrichment: 'skeleton',
        lastVerifiedAt: '2026-12-20',
        lastCheckedAt: null,
        openrouterId: null,
        note: null,
      },
      {
        id: 'legacy-backlog',
        provider: 'Meta',
        tier: 'backlog',
        wave: null,
        path: 'data/backlog/meta/legacy-backlog.json',
        status: null,
        enrichment: null,
        lastVerifiedAt: null,
        lastCheckedAt: null,
        openrouterId: 'meta/legacy-backlog',
        note: null,
      },
    ],
    issues: [],
    repos: [
      {
        repo: 'anthropics/claude-code',
        kind: 'harness',
        latestRelease: null,
        lastCheckedAt: null,
      },
    ],
    openrouter: {
      lastCheckedAt: null,
      snapshot: [],
    },
    alerts: [],
    ...overrides,
  };
}

function emptyDelta(overrides: Partial<Delta> = {}): Delta {
  return {
    version: 1,
    generatedAt: '2026-12-25T07:00:00.000Z',
    offline: false,
    new_models: [],
    model_changes: [],
    closed_issues: [],
    stale_cards: [],
    reviews_due: [],
    stale_rules: [],
    harness_releases: [],
    errors: [],
    ...overrides,
  };
}

function resolveBashBinary(): string {
  if (process.platform !== 'win32') return 'bash';
  for (const candidate of [
    'C:\\Program Files\\Git\\bin\\bash.exe',
    'C:\\Program Files\\Git\\usr\\bin\\bash.exe',
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return 'bash';
}

function extractWorkflowIssueStepScript(): string {
  const workflowPath = join(resolve(process.cwd()), '.github/workflows/radar.yml');
  const raw = readFileSync(workflowPath, 'utf8').replace(/\r\n/g, '\n');
  const marker = '- name: Create or update weekly radar issue';
  const start = raw.indexOf(marker);
  if (start < 0) throw new Error('Étape Create or update weekly radar issue introuvable dans radar.yml');
  const runIdx = raw.indexOf('run: |', start);
  if (runIdx < 0) throw new Error('Bloc run: | introuvable dans radar.yml');
  const afterRun = raw.slice(runIdx + 'run: |'.length + 1);
  const lines = afterRun.split('\n');
  const scriptLines: string[] = [];
  for (const line of lines) {
    if (line.trim() === '') {
      scriptLines.push('');
      continue;
    }
    if (!line.startsWith('          ')) break;
    scriptLines.push(line.slice(10));
  }
  return `${scriptLines.join('\n').trimEnd()}\n`;
}

describe('radar déterministe', () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'takt-radar-'));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('dédoublonne les issues, limite gh à 6 appels simultanés et signale seulement les issues fermées encore open', async () => {
    const sharedOpen = makeBug('anthropics/claude-code', 101, 'open');
    const sharedMitigated = makeBug('anthropics/claude-code', 102, 'mitigated');
    const closedFixed = makeBug('anthropics/claude-code', 103, 'fixed');
    const extraOpenBugs = Array.from({ length: 8 }, (_, idx) => makeBug('openai/codex', 200 + idx, 'open'));

    const cardA = makeCard({
      id: 'claude-alpha',
      lastVerifiedAt: '2026-12-20',
      harnessBugs: [sharedOpen, sharedMitigated, closedFixed, ...extraOpenBugs],
    });
    const cardB = makeCard({
      id: 'claude-beta',
      lastVerifiedAt: '2026-12-20',
      harnessBugs: [
        makeBug('anthropics/claude-code', 101, 'mitigated'),
        makeBug('anthropics/claude-code', 102, 'mitigated'),
      ],
    });

    createFixture(root, baseRegistry(), [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: cardA },
      { relPath: 'data/models/anthropic/claude-beta.json', card: cardB },
    ]);

    let active = 0;
    let maxActive = 0;
    const calls: string[][] = [];

    const execGh: ExecGhFn = async (args) => {
      calls.push(args);
      active += 1;
      if (active > maxActive) maxActive = active;
      await new Promise((r) => setTimeout(r, 15));
      active -= 1;

      const endpoint = args[1] ?? '';
      if (endpoint === 'repos/anthropics/claude-code/issues/101') {
        return {
          stdout: JSON.stringify({
            state: 'closed',
            state_reason: 'completed',
            closed_at: '2026-12-24T10:00:00Z',
            title: 'Issue 101',
          }),
        };
      }
      if (endpoint === 'repos/anthropics/claude-code/issues/102' || endpoint === 'repos/anthropics/claude-code/issues/103') {
        return {
          stdout: JSON.stringify({
            state: 'closed',
            state_reason: 'completed',
            closed_at: '2026-12-20T10:00:00Z',
            title: 'Déjà traitée',
          }),
        };
      }
      if (endpoint.startsWith('repos/openai/codex/issues/')) {
        return {
          stdout: JSON.stringify({
            state: 'open',
            state_reason: null,
            closed_at: null,
            title: 'Ouverte',
          }),
        };
      }
      if (endpoint === 'repos/anthropics/claude-code/releases/latest') {
        return {
          stdout: JSON.stringify({
            tag_name: 'v1.0.0',
            published_at: '2026-12-20T12:00:00Z',
            html_url: 'https://github.com/anthropics/claude-code/releases/tag/v1.0.0',
          }),
        };
      }
      throw new Error(`Endpoint inattendu: ${endpoint}`);
    };

    const res = await runRadar({
      root,
      now: () => new Date('2026-12-25T08:00:00.000Z'),
      execGh,
      fetchFn: okFetch([]),
    });

    expect(res.exitCode).toBe(0);
    expect(maxActive).toBeLessThanOrEqual(6);
    expect(maxActive).toBeGreaterThan(1);
    // 11 issues uniques + 1 repo = 12 appels (pas de doublon sur #101 et #102)
    expect(calls).toHaveLength(12);
    expect(calls.every((a) => a[0] === 'api')).toBe(true);

    // #101 fermée mais déclarée open sur claude-alpha (et mitigated sur claude-beta) -> seulement claude-alpha
    expect(res.delta!.closed_issues).toEqual([
      {
        key: 'anthropics/claude-code#101',
        url: 'https://github.com/anthropics/claude-code/issues/101',
        stateReason: 'COMPLETED',
        closedAt: '2026-12-24T10:00:00.000Z',
        modelIds: ['claude-alpha'],
        ruleRefs: [],
      },
    ]);

    const regIssue101 = res.registry!.issues.find((i) => i.key === 'anthropics/claude-code#101');
    expect(regIssue101?.referencedBy).toEqual(['claude-alpha', 'claude-beta']);
    expect(regIssue101?.state).toBe('CLOSED');
    expect(regIssue101?.lastCheckedAt).toBe('2026-12-25T08:00:00.000Z');

    // Validation Zod & écriture atomique sans résidu .tmp
    expect(RegistrySchema.safeParse(JSON.parse(readFileSync(join(root, 'research/registry.json'), 'utf8'))).success).toBe(true);
    expect(DeltaSchema.safeParse(JSON.parse(readFileSync(join(root, 'research/delta.json'), 'utf8'))).success).toBe(true);
    expect(existsSync(join(root, 'research/registry.json.tmp'))).toBe(false);
    expect(existsSync(join(root, 'research/delta.json.tmp'))).toBe(false);
  });

  it('gère les releases : 1er passage = référence, 404 non bloquant, nouveau tag signalé au passage suivant', async () => {
    const reg = baseRegistry({
      repos: [
        { repo: 'anthropics/claude-code', kind: 'harness', latestRelease: null, lastCheckedAt: null },
        { repo: 'openai/codex', kind: 'harness', latestRelease: null, lastCheckedAt: null },
      ],
    });
    createFixture(root, reg, [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: makeCard({ id: 'claude-alpha', lastVerifiedAt: '2026-12-20' }) },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);

    let tag = 'v1.0.0';
    const execGh: ExecGhFn = async (args) => {
      if (args[1] === 'repos/anthropics/claude-code/releases/latest') {
        return {
          stdout: JSON.stringify({
            tag_name: tag,
            published_at: '2026-12-20T12:00:00Z',
            html_url: `https://github.com/anthropics/claude-code/releases/tag/${tag}`,
          }),
        };
      }
      if (args[1] === 'repos/openai/codex/releases/latest') {
        throw Object.assign(new Error('gh: Not Found (HTTP 404)'), { stderr: 'gh: Not Found (HTTP 404)' });
      }
      throw new Error(`Inattendu: ${args.join(' ')}`);
    };

    // 1er passage : référence uniquement
    const first = await runRadar({
      root,
      now: () => new Date('2026-12-25T08:00:00.000Z'),
      execGh,
      fetchFn: okFetch([]),
    });
    expect(first.exitCode).toBe(0);
    expect(first.delta!.errors).toEqual([]);
    expect(first.delta!.harness_releases).toEqual([]);
    expect(first.registry!.repos[0]!.latestRelease?.tag).toBe('v1.0.0');
    expect(first.registry!.repos[1]!.latestRelease).toBeNull();
    expect(first.registry!.repos[1]!.lastCheckedAt).toBe('2026-12-25T08:00:00.000Z');

    // 2e passage : même tag -> rien à signaler
    const second = await runRadar({
      root,
      now: () => new Date('2026-12-26T08:00:00.000Z'),
      execGh,
      fetchFn: okFetch([]),
    });
    expect(second.delta!.harness_releases).toEqual([]);

    // 3e passage : nouveau tag -> signalé avec previousTag
    tag = 'v1.1.0';
    const third = await runRadar({
      root,
      now: () => new Date('2026-12-27T08:00:00.000Z'),
      execGh,
      fetchFn: okFetch([]),
    });
    expect(third.delta!.harness_releases).toEqual([
      {
        repo: 'anthropics/claude-code',
        previousTag: 'v1.0.0',
        tag: 'v1.1.0',
        publishedAt: '2026-12-20T12:00:00.000Z',
        url: 'https://github.com/anthropics/claude-code/releases/tag/v1.1.0',
      },
    ]);
  });

  it('filtre et compare OpenRouter sans en-tête identifiant et ne modifie jamais les prix des fiches', async () => {
    const cardA = makeCard({ id: 'claude-alpha', lastVerifiedAt: '2026-12-20' });
    createFixture(root, baseRegistry(), [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: cardA },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);

    const seenInits: (RequestInit | undefined)[] = [];
    const execGh: ExecGhFn = async () => {
      throw Object.assign(new Error('HTTP 404'), { stderr: 'gh: Not Found (HTTP 404)' });
    };

    const fetchPass1: FetchLike = async (_url, init) => {
      seenInits.push(init);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            { id: 'anthropic/claude-alpha', context_length: 200000, pricing: { prompt: '0.0000031234567', completion: '0.000015' } },
            { id: 'anthropic/claude-alpha:free', context_length: 200000, pricing: { prompt: '0', completion: '0' } },
            { id: '~anthropic/hidden', context_length: 200000, pricing: { prompt: '0', completion: '0' } },
            { id: 'meta/legacy-backlog', context_length: 128000, pricing: { prompt: '-1', completion: undefined } },
            { id: 'meta-llama/should-be-ignored', context_length: 128000, pricing: { prompt: '0.000001', completion: '0.000002' } },
            { id: 'othervendor/ignored', context_length: 64000, pricing: { prompt: '0.000001', completion: '0.000002' } },
          ],
        }),
      };
    };

    const pass1 = await runRadar({
      root,
      now: () => new Date('2026-12-25T08:00:00.000Z'),
      execGh,
      fetchFn: fetchPass1,
    });

    expect(pass1.exitCode).toBe(0);
    // Aucun en-tête identifiant ni clé API
    expect(seenInits[0]?.headers).toBeUndefined();
    // 1er passage : aucun new_models ni model_changes
    expect(pass1.delta!.new_models).toEqual([]);
    expect(pass1.delta!.model_changes).toEqual([]);
    expect(pass1.registry!.openrouter.snapshot).toEqual([
      { id: 'anthropic/claude-alpha', contextLength: 200000, inputPerM: 3.123457, outputPerM: 15 },
      { id: 'meta/legacy-backlog', contextLength: 128000, inputPerM: null, outputPerM: null },
    ]);

    // 2e passage : un nouveau modèle + un changement de contexte et de prix
    const pass2 = await runRadar({
      root,
      updateIssues: true,
      now: () => new Date('2026-12-26T08:00:00.000Z'),
      execGh,
      fetchFn: okFetch([
        { id: 'anthropic/claude-alpha', context_length: 1000000, pricing: { prompt: '0.000005', completion: '0.000015' } },
        { id: 'anthropic/claude-gamma', context_length: 500000, pricing: { prompt: '0', completion: '0.000002' } },
        { id: 'meta/legacy-backlog', context_length: 128000, pricing: { prompt: '-1', completion: null } },
      ]),
    });

    expect(pass2.delta!.new_models).toEqual([
      { id: 'anthropic/claude-gamma', contextLength: 500000, inputPerM: 0, outputPerM: 2 },
    ]);
    expect(pass2.delta!.model_changes).toEqual([
      {
        modelId: 'claude-alpha',
        openrouterId: 'anthropic/claude-alpha',
        field: 'contextLength',
        before: 200000,
        after: 1000000,
      },
      {
        modelId: 'claude-alpha',
        openrouterId: 'anthropic/claude-alpha',
        field: 'inputPerM',
        before: 3.123457,
        after: 5,
      },
    ]);

    // Les prix OpenRouter ne modifient JAMAIS la fiche
    const diskCard = JSON.parse(readFileSync(join(root, 'data/models/anthropic/claude-alpha.json'), 'utf8')) as ModelCard;
    expect(diskCard.economics.apiInputPerM).toBe(3);
    expect(diskCard.economics.apiOutputPerM).toBe(15);
  });

  it('détecte les fiches obsolètes (> 45 jours ou jamais vérifiées), gère --offline et conserve alerts.since', async () => {
    const reg = baseRegistry({
      lastRadarAt: '2026-12-01T00:00:00.000Z',
      models: [
        {
          id: 'never-checked',
          provider: 'Anthropic',
          tier: 'documented',
          wave: 1,
          path: 'data/models/anthropic/never-checked.json',
          status: 'active',
          enrichment: 'skeleton',
          lastVerifiedAt: null,
          lastCheckedAt: '2026-12-01T00:00:00.000Z',
          openrouterId: 'anthropic/never',
          note: null,
        },
        {
          id: 'exact-45',
          provider: 'Anthropic',
          tier: 'documented',
          wave: 1,
          path: 'data/models/anthropic/exact-45.json',
          status: 'active',
          enrichment: 'skeleton',
          lastVerifiedAt: '2026-11-10',
          lastCheckedAt: '2026-12-01T00:00:00.000Z',
          openrouterId: 'anthropic/exact45',
          note: null,
        },
        {
          id: 'old-46',
          provider: 'Anthropic',
          tier: 'documented',
          wave: 1,
          path: 'data/models/anthropic/old-46.json',
          status: 'active',
          enrichment: 'skeleton',
          lastVerifiedAt: '2026-11-09',
          lastCheckedAt: '2026-12-01T00:00:00.000Z',
          openrouterId: 'anthropic/old46',
          note: null,
        },
        {
          id: 'backlog-ignored',
          provider: 'Meta',
          tier: 'backlog',
          wave: null,
          path: 'data/backlog/meta/backlog-ignored.json',
          status: null,
          enrichment: null,
          lastVerifiedAt: null,
          lastCheckedAt: null,
          openrouterId: null,
          note: null,
        },
      ],
      alerts: [
        {
          type: 'stale_card',
          target: 'never-checked',
          message: 'Ancienne alerte',
          since: '2026-11-01',
        },
      ],
    });

    createFixture(root, reg, [
      { relPath: 'data/models/anthropic/never-checked.json', card: makeCard({ id: 'never-checked', lastVerifiedAt: null }) },
      { relPath: 'data/models/anthropic/exact-45.json', card: makeCard({ id: 'exact-45', lastVerifiedAt: '2026-11-10' }) },
      { relPath: 'data/models/anthropic/old-46.json', card: makeCard({ id: 'old-46', lastVerifiedAt: '2026-11-09' }) },
    ]);

    let ghCalled = false;
    let fetchCalled = false;
    const res = await runRadar({
      root,
      offline: true,
      now: () => new Date('2026-12-25T10:00:00.000Z'), // 2026-11-10 -> 45 j (frais), 2026-11-09 -> 46 j (obsolète)
      execGh: async () => {
        ghCalled = true;
        return { stdout: '{}' };
      },
      fetchFn: async () => {
        fetchCalled = true;
        return { ok: true, status: 200, json: async () => ({ data: [] }) };
      },
    });

    expect(res.exitCode).toBe(0);
    expect(ghCalled).toBe(false);
    expect(fetchCalled).toBe(false);
    expect(res.delta!.offline).toBe(true);
    expect(STALE_AFTER_DAYS).toBe(45);
    expect(res.delta!.stale_cards).toEqual([
      { modelId: 'never-checked', lastVerifiedAt: null, ageDays: null, reason: 'never_verified' },
      { modelId: 'old-46', lastVerifiedAt: '2026-11-09', ageDays: 46, reason: 'older_than_threshold' },
    ]);

    // En --offline, lastRadarAt et lastCheckedAt ne bougent pas
    expect(res.registry!.lastRadarAt).toBe('2026-12-01T00:00:00.000Z');
    expect(res.registry!.models[0]!.lastCheckedAt).toBe('2026-12-01T00:00:00.000Z');

    // alerts conserve `since` pour l'alerte persistante et fixe la date du jour pour la nouvelle
    const neverAlert = res.registry!.alerts.find((a) => a.type === 'stale_card' && a.target === 'never-checked');
    const oldAlert = res.registry!.alerts.find((a) => a.type === 'stale_card' && a.target === 'old-46');
    expect(neverAlert?.since).toBe('2026-11-01');
    expect(oldAlert?.since).toBe('2026-12-25');
  });

  it('ne modifie aucun fichier en --dry-run', async () => {
    const cardA = makeCard({
      id: 'claude-alpha',
      lastVerifiedAt: '2026-12-20',
      harnessBugs: [makeBug('anthropics/claude-code', 10, 'open', '2026-12-01')],
    });
    createFixture(root, baseRegistry(), [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: cardA },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);
    const beforeReg = readFileSync(join(root, 'research/registry.json'), 'utf8');
    const beforeCard = readFileSync(join(root, 'data/models/anthropic/claude-alpha.json'), 'utf8');

    const res = await runRadar({
      root,
      dryRun: true,
      updateIssues: true,
      summaryPath: 'summary.md',
      alertPath: 'alert.md',
      alertOwner: 'kokatrix-wq',
      now: () => new Date('2026-12-25T08:00:00.000Z'),
      execGh: async (args) => {
        if (args[1]?.includes('/issues/')) {
          return {
            stdout: JSON.stringify({
              state: 'closed',
              state_reason: 'completed',
              closed_at: '2026-12-24T00:00:00Z',
              title: 'Fixé',
            }),
          };
        }
        throw Object.assign(new Error('HTTP 404'), { stderr: 'gh: Not Found (HTTP 404)' });
      },
      fetchFn: okFetch([]),
    });

    expect(res.exitCode).toBe(0);
    expect(readFileSync(join(root, 'research/registry.json'), 'utf8')).toBe(beforeReg);
    expect(readFileSync(join(root, 'data/models/anthropic/claude-alpha.json'), 'utf8')).toBe(beforeCard);
    expect(existsSync(join(root, 'research/delta.json'))).toBe(false);
    expect(existsSync(join(root, 'summary.md'))).toBe(false);
    expect(existsSync(join(root, 'alert.md'))).toBe(false);
    expect(res.alertMarkdown).toContain('@kokatrix-wq');
  });

  it('--update-issues passe open -> fixed seulement si completed, garde open sur not_planned/duplicate et ne touche pas aux issues en erreur', async () => {
    const bugCompleted = makeBug('anthropics/claude-code', 1, 'open', '2026-12-01');
    const bugNotPlanned = makeBug('anthropics/claude-code', 2, 'open', '2026-12-01');
    const bugDuplicate = makeBug('anthropics/claude-code', 3, 'open', '2026-12-01');
    const bugError = makeBug('anthropics/claude-code', 4, 'open', '2026-12-01');
    const bugMitigated = makeBug('anthropics/claude-code', 5, 'mitigated', '2026-12-01');

    const cardA = makeCard({
      id: 'claude-alpha',
      lastVerifiedAt: '2026-12-20',
      harnessBugs: [bugCompleted, bugNotPlanned, bugDuplicate, bugError, bugMitigated],
    });
    createFixture(root, baseRegistry(), [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: cardA },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);

    const execGh: ExecGhFn = async (args) => {
      const ep = args[1] ?? '';
      if (ep.endsWith('/issues/1')) {
        return { stdout: JSON.stringify({ state: 'closed', state_reason: 'completed', closed_at: '2026-12-24T00:00:00Z', title: '1' }) };
      }
      if (ep.endsWith('/issues/2')) {
        return { stdout: JSON.stringify({ state: 'closed', state_reason: 'not_planned', closed_at: '2026-12-24T00:00:00Z', title: '2' }) };
      }
      if (ep.endsWith('/issues/3')) {
        return { stdout: JSON.stringify({ state: 'closed', state_reason: 'duplicate', closed_at: '2026-12-24T00:00:00Z', title: '3' }) };
      }
      if (ep.endsWith('/issues/4')) {
        throw new Error('ECONNRESET');
      }
      if (ep.endsWith('/issues/5')) {
        return { stdout: JSON.stringify({ state: 'closed', state_reason: 'completed', closed_at: '2026-12-24T00:00:00Z', title: '5' }) };
      }
      throw Object.assign(new Error('HTTP 404'), { stderr: 'gh: Not Found (HTTP 404)' });
    };

    const res = await runRadar({
      root,
      updateIssues: true,
      now: () => new Date('2026-12-25T09:00:00.000Z'),
      execGh,
      fetchFn: okFetch([]),
    });

    expect(res.exitCode).toBe(0);
    const rawText = readFileSync(join(root, 'data/models/anthropic/claude-alpha.json'), 'utf8');
    expect(rawText.endsWith('\n')).toBe(true);
    const updated = ModelCardSchema.parse(JSON.parse(rawText));
    expect(rawText).toBe(`${JSON.stringify(updated, null, 2)}\n`);

    const byNum = new Map(updated.harnessBugs.map((b) => [b.issueNumber, b]));
    expect(byNum.get(1)).toMatchObject({ status: 'fixed', lastCheckedAt: '2026-12-25' });
    expect(byNum.get(2)).toMatchObject({ status: 'open', lastCheckedAt: '2026-12-25' });
    expect(byNum.get(3)).toMatchObject({ status: 'open', lastCheckedAt: '2026-12-25' });
    expect(byNum.get(4)).toMatchObject({ status: 'open', lastCheckedAt: '2026-12-01' });
    expect(byNum.get(5)).toMatchObject({ status: 'mitigated', lastCheckedAt: '2026-12-25' });

    // Les autres champs de la fiche sont intacts
    expect(updated.economics).toEqual(cardA.economics);
    expect(updated.injectableRule).toBe(cardA.injectableRule);

    // not_planned et duplicate sont signalés dans le delta ET restent en alerte closed_issue ; #1 (fixé) n'a plus d'alerte
    const closedKeys = res.delta!.closed_issues.map((c) => c.key);
    expect(closedKeys).toContain('anthropics/claude-code#2');
    expect(closedKeys).toContain('anthropics/claude-code#3');

    const closedAlerts = res.registry!.alerts.filter((a) => a.type === 'closed_issue').map((a) => a.target);
    expect(closedAlerts).toContain('anthropics/claude-code#2');
    expect(closedAlerts).toContain('anthropics/claude-code#3');
    expect(closedAlerts).not.toContain('anthropics/claude-code#1');
  });

  it('arrête les appels gh restants sur limite de débit, conserve les données précédentes et ne dit jamais « rien à signaler »', async () => {
    const bugs = Array.from({ length: 10 }, (_, idx) => makeBug('anthropics/claude-code', 500 + idx, 'open'));
    const prevReg = baseRegistry({
      issues: [
        {
          key: 'anthropics/claude-code#509',
          url: 'https://github.com/anthropics/claude-code/issues/509',
          title: 'Titre précédent',
          state: 'OPEN',
          stateReason: null,
          closedAt: null,
          lastCheckedAt: '2026-12-01T00:00:00.000Z',
          referencedBy: ['claude-alpha'],
        },
      ],
      repos: [
        {
          repo: 'anthropics/claude-code',
          kind: 'harness',
          latestRelease: {
            tag: 'v0.9.0',
            publishedAt: '2026-12-01T00:00:00.000Z',
            url: 'https://github.com/anthropics/claude-code/releases/tag/v0.9.0',
          },
          lastCheckedAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    });
    createFixture(root, prevReg, [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: makeCard({ id: 'claude-alpha', lastVerifiedAt: '2026-12-20', harnessBugs: bugs }) },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);

    let callCount = 0;
    const execGh: ExecGhFn = async () => {
      callCount += 1;
      if (callCount === 1) {
        throw Object.assign(new Error('HTTP 403'), { stderr: 'gh: API rate limit exceeded (HTTP 403)' });
      }
      await new Promise((r) => setTimeout(r, 10));
      return { stdout: JSON.stringify({ state: 'open', state_reason: null, closed_at: null, title: 'ok' }) };
    };

    const res = await runRadar({
      root,
      now: () => new Date('2026-12-25T09:00:00.000Z'),
      execGh,
      fetchFn: okFetch([]),
    });

    // Delta partiel (OpenRouter a réussi) -> exitCode 0
    expect(res.exitCode).toBe(0);
    // Les appels gh restants ont été arrêtés (11 cibles au total, <= 6 lancés avant arrêt)
    expect(callCount).toBeLessThan(11);
    expect(res.delta!.errors.some((e) => /limite de débit/i.test(e.message))).toBe(true);
    expect(res.delta!.errors.some((e) => /arrêté/i.test(e.message))).toBe(true);

    // Donnée précédente conservée sur les cibles non vérifiées
    const preservedIssue = res.registry!.issues.find((i) => i.key === 'anthropics/claude-code#509');
    expect(preservedIssue?.title).toBe('Titre précédent');
    expect(preservedIssue?.lastCheckedAt).toBe('2026-12-01T00:00:00.000Z');
    expect(res.registry!.repos[0]!.latestRelease?.tag).toBe('v0.9.0');
    expect(res.registry!.repos[0]!.lastCheckedAt).toBe('2026-12-01T00:00:00.000Z');

    // Ni le résumé CLI ni le résumé Markdown ne disent « rien à signaler »
    const cli = formatCliSummary(res.delta!);
    const md = renderMarkdownSummary(res.delta!, res.registry!);
    expect(cli).not.toContain('Aucun delta à traiter');
    expect(cli).toContain('ATTENTION');
    expect(md).not.toContain('Aucun élément à signaler');
    expect(md).toContain('## Erreurs');
  });

  it('gère gh absent (ENOENT), issue 404 (missing_issue), échec total (exit 1) et registre invalide (exit 1)', async () => {
    const cardA = makeCard({
      id: 'claude-alpha',
      lastVerifiedAt: '2026-12-20',
      harnessBugs: [makeBug('anthropics/claude-code', 404, 'open')],
    });
    const prevReg = baseRegistry({
      lastRadarAt: '2026-12-10T00:00:00.000Z',
      openrouter: {
        lastCheckedAt: '2026-12-10T00:00:00.000Z',
        snapshot: [{ id: 'anthropic/claude-alpha', contextLength: 200000, inputPerM: 3, outputPerM: 15 }],
      },
    });
    createFixture(root, prevReg, [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: cardA },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);

    // 1. Issue 404 -> erreur + alerte missing_issue, OpenRouter OK -> exitCode 0
    const missingRes = await runRadar({
      root,
      dryRun: true,
      now: () => new Date('2026-12-25T09:00:00.000Z'),
      execGh: async () => {
        throw Object.assign(new Error('HTTP 404'), { stderr: 'gh: Not Found (HTTP 404)' });
      },
      fetchFn: okFetch([]),
    });
    expect(missingRes.exitCode).toBe(0);
    expect(missingRes.delta!.errors.some((e) => e.target === 'anthropics/claude-code#404')).toBe(true);
    expect(missingRes.registry!.alerts.some((a) => a.type === 'missing_issue' && a.target === 'anthropics/claude-code#404')).toBe(true);

    // 2. gh absent (ENOENT) ET OpenRouter en échec -> exitCode 1, lastRadarAt et snapshot conservés
    const totalFail = await runRadar({
      root,
      dryRun: true,
      now: () => new Date('2026-12-25T09:00:00.000Z'),
      execGh: async () => {
        throw Object.assign(new Error('spawn gh ENOENT'), { code: 'ENOENT' });
      },
      fetchFn: async () => {
        throw new Error('network down');
      },
    });
    expect(totalFail.exitCode).toBe(1);
    expect(totalFail.delta!.errors.some((e) => e.target === 'gh' && /ENOENT/.test(e.message))).toBe(true);
    expect(totalFail.delta!.errors.some((e) => e.target === 'openrouter')).toBe(true);
    expect(totalFail.registry!.lastRadarAt).toBe('2026-12-10T00:00:00.000Z');
    expect(totalFail.registry!.openrouter.snapshot).toHaveLength(1);

    // 3. gh absent (ENOENT) mais OpenRouter OK -> delta partiel, exitCode 0
    const partialRes = await runRadar({
      root,
      dryRun: true,
      now: () => new Date('2026-12-25T09:00:00.000Z'),
      execGh: async () => {
        throw Object.assign(new Error('spawn gh ENOENT'), { code: 'ENOENT' });
      },
      fetchFn: okFetch([{ id: 'anthropic/claude-alpha', context_length: 200000, pricing: { prompt: '0.000003', completion: '0.000015' } }]),
    });
    expect(partialRes.exitCode).toBe(0);
    expect(partialRes.registry!.lastRadarAt).toBe('2026-12-25T09:00:00.000Z');

    // 4. Registre invalide -> exitCode 1
    writeFileSync(join(root, 'research/registry.json'), '{"version": 999}', 'utf8');
    const badReg = await runRadar({ root, offline: true });
    expect(badReg.exitCode).toBe(1);
    expect(badReg.fatalErrors.length).toBeGreaterThan(0);
  });

  it('écrit le résumé Markdown avec --summary et indique la référence du registre du dépôt', async () => {
    createFixture(root, baseRegistry(), [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: makeCard({ id: 'claude-alpha', lastVerifiedAt: null }) },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);

    const summaryFile = join(root, 'out', 'radar-summary.md');
    const res = await runRadar({
      root,
      offline: true,
      summaryPath: summaryFile,
      now: () => new Date('2026-12-25T09:00:00.000Z'),
    });

    expect(res.exitCode).toBe(0);
    const md = readFileSync(summaryFile, 'utf8');
    expect(md).toContain('Takt Radar — Delta hebdomadaire');
    expect(md).toContain('research/registry.json');
    expect(md).toContain('claude-alpha');
  });

  it('Partie A : signale les revues J+7 (veille, jour même, après, sans releaseDate, ignore active) et revient à chaque passage', async () => {
    expect(WATCH_J7_DAYS).toBe(7);
    const reg = baseRegistry({
      models: [
        {
          id: 'watch-18',
          provider: 'Google',
          tier: 'documented',
          wave: 1,
          path: 'data/models/google/watch-18.json',
          status: 'watch_j7',
          enrichment: 'enriched',
          lastVerifiedAt: '2026-12-20',
          lastCheckedAt: null,
          openrouterId: null,
          note: null,
        },
        {
          id: 'watch-21',
          provider: 'Anthropic',
          tier: 'documented',
          wave: 1,
          path: 'data/models/anthropic/watch-21.json',
          status: 'watch_j7',
          enrichment: 'enriched',
          lastVerifiedAt: '2026-12-21',
          lastCheckedAt: null,
          openrouterId: null,
          note: null,
        },
        {
          id: 'watch-nodate',
          provider: 'Anthropic',
          tier: 'documented',
          wave: 1,
          path: 'data/models/anthropic/watch-nodate.json',
          status: 'watch_j7',
          enrichment: 'enriched',
          lastVerifiedAt: '2026-12-21',
          lastCheckedAt: null,
          openrouterId: null,
          note: null,
        },
        {
          id: 'active-old',
          provider: 'Anthropic',
          tier: 'documented',
          wave: 1,
          path: 'data/models/anthropic/active-old.json',
          status: 'active',
          enrichment: 'enriched',
          lastVerifiedAt: '2026-12-20',
          lastCheckedAt: null,
          openrouterId: null,
          note: null,
        },
      ],
    });

    createFixture(root, reg, [
      {
        relPath: 'data/models/google/watch-18.json',
        card: makeCard({ id: 'watch-18', provider: 'Google', status: 'watch_j7', releaseDate: '2026-12-18', lastVerifiedAt: '2026-12-20' }),
      },
      {
        relPath: 'data/models/anthropic/watch-21.json',
        card: makeCard({ id: 'watch-21', status: 'watch_j7', releaseDate: '2026-12-21', lastVerifiedAt: '2026-12-21' }),
      },
      {
        relPath: 'data/models/anthropic/watch-nodate.json',
        card: makeCard({ id: 'watch-nodate', status: 'watch_j7', releaseDate: null, lastVerifiedAt: '2026-12-21' }),
      },
      {
        relPath: 'data/models/anthropic/active-old.json',
        card: makeCard({ id: 'active-old', status: 'active', releaseDate: '2026-11-01', lastVerifiedAt: '2026-12-20' }),
      },
    ]);

    // Backlog à revue programmée : silencieux la veille, signalé le jour dit et après
    const scheduledReg: Registry = {
      ...reg,
      models: [
        ...reg.models,
        {
          id: 'legacy-backlog',
          provider: 'Meta',
          tier: 'backlog',
          wave: null,
          path: 'data/backlog/meta/legacy-backlog.json',
          status: null,
          enrichment: null,
          lastVerifiedAt: null,
          lastCheckedAt: null,
          openrouterId: null,
          note: null,
          reviewAt: '2027-01-08',
        },
      ],
    };
    writeFileSync(join(root, 'research/registry.json'), JSON.stringify(scheduledReg));
    const scheduledOn = async (iso: string) =>
      (await runRadar({ root, offline: true, dryRun: true, now: () => new Date(iso) })).delta!.reviews_due.filter((r) => r.reason === 'scheduled');
    expect(await scheduledOn('2027-01-07T23:59:59.000Z')).toEqual([]);
    expect(await scheduledOn('2027-01-11T07:00:00.000Z')).toEqual([
      { modelId: 'legacy-backlog', releaseDate: null, dueAt: '2027-01-08', reason: 'scheduled' },
    ]);
    writeFileSync(join(root, 'research/registry.json'), JSON.stringify(reg));

    // Veille (2026-12-24) : watch-18 pas encore due, seule watch-nodate est signalée
    const dayBefore = await runRadar({
      root,
      offline: true,
      dryRun: true,
      now: () => new Date('2026-12-24T23:59:59.000Z'),
    });
    expect(dayBefore.delta!.reviews_due).toEqual([
      { modelId: 'watch-nodate', releaseDate: null, dueAt: null, reason: 'missing_release_date' },
    ]);

    // Jour même (2026-12-25) : watch-18 due (J+7 inclus), watch-21 non due, watch-nodate signalée, active-old ignorée
    const dayOf = await runRadar({
      root,
      offline: true,
      dryRun: true,
      now: () => new Date('2026-12-25T00:00:00.000Z'),
    });
    expect(dayOf.delta!.reviews_due).toEqual([
      { modelId: 'watch-18', releaseDate: '2026-12-18', dueAt: '2026-12-25', reason: 'due' },
      { modelId: 'watch-nodate', releaseDate: null, dueAt: null, reason: 'missing_release_date' },
    ]);

    // Après (2026-12-28) : watch-18 revient tant que watch_j7 + watch-21 devient due + watch-nodate
    const dayAfter = await runRadar({
      root,
      offline: true,
      dryRun: true,
      now: () => new Date('2026-12-28T10:00:00.000Z'),
    });
    expect(dayAfter.delta!.reviews_due).toEqual([
      { modelId: 'watch-18', releaseDate: '2026-12-18', dueAt: '2026-12-25', reason: 'due' },
      { modelId: 'watch-21', releaseDate: '2026-12-21', dueAt: '2026-12-28', reason: 'due' },
      { modelId: 'watch-nodate', releaseDate: null, dueAt: null, reason: 'missing_release_date' },
    ]);

    // Rapport Markdown clair sur les décisions humaines
    const md = dayAfter.summaryMarkdown!;
    expect(md).toContain('## Revues dues');
    expect(md).toContain('`active`');
    expect(md).toContain('prolonger');
    expect(md).toContain('corriger');
    expect(md).toContain('`releaseDate` manquante');
  });

  it('Partie A (données réelles du dépôt en lecture seule) : les revues dues suivent les statuts des fiches et les dates du registre', async () => {
    const repoRoot = resolve(process.cwd());
    const registry = RegistrySchema.parse(JSON.parse(readFileSync(join(repoRoot, 'research/registry.json'), 'utf8')));
    const dayMs = 86_400_000;
    for (const day of ['2026-12-25', '2026-12-28', '2027-01-07', '2027-01-08']) {
      const expected = registry.models.filter((m) => {
        if (m.tier === 'backlog') return m.reviewAt !== undefined && m.reviewAt <= day;
        const card = ModelCardSchema.parse(JSON.parse(readFileSync(join(repoRoot, m.path), 'utf8')));
        if (card.status !== 'watch_j7') return false;
        return card.releaseDate === null || Date.parse(card.releaseDate) + WATCH_J7_DAYS * dayMs <= Date.parse(day);
      });
      const res = await runRadar({ root: repoRoot, offline: true, dryRun: true, now: () => new Date(`${day}T07:00:00.000Z`) });
      expect(res.exitCode).toBe(0);
      expect(res.delta!.reviews_due.map((r) => r.modelId)).toEqual(expected.map((m) => m.id));
    }
  });

  it('Partie B : détecte stale_rules, suit les issues de governance/orchestrators dans registry.issues sans modelIds inventés et ignore les URL non-issue', async () => {
    // Vérification directe du filtre d'URL
    expect(parseGithubIssueUrl('https://github.com/getpaseo/paseo/issues/4000')?.key).toBe('getpaseo/paseo#4000');
    expect(parseGithubIssueUrl('https://nvd.nist.gov/vuln/detail/CVE-2026-150803')).toBeNull();
    expect(parseGithubIssueUrl('https://github.com/advisories/GHSA-wpqr-6v78-jr5g')).toBeNull();
    expect(parseGithubIssueUrl('https://github.com/pingdotgg/t3code/discussions/6905')).toBeNull();

    const prevReg = baseRegistry({
      issues: [
        {
          key: 'getpaseo/paseo#2231',
          url: 'https://github.com/getpaseo/paseo/issues/2231',
          title: 'Déjà revue fermée',
          state: 'CLOSED',
          stateReason: 'COMPLETED',
          closedAt: '2026-11-16T00:00:00.000Z',
          lastCheckedAt: '2026-12-20T00:00:00.000Z',
          referencedBy: ['governance:reg-paseo-old'],
        },
      ],
    });
    createFixture(root, prevReg, [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: makeCard({ id: 'claude-alpha', lastVerifiedAt: '2026-12-20' }) },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);

    const governancePayload = {
      updatedAt: '2026-11-09', // 46 jours au 2026-12-25 -> obsolète
      pitfallsRegistry: [
        { id: 'reg-paseo-old', issueRef: 'paseo#2231' },
        { id: 'reg-paseo-new', issueRef: 'paseo#4000' },
        { id: 'reg-cve', issueRef: 'CVE-2026-150803' },
      ],
      issueUrls: {
        'paseo#2231': [{ label: 'paseo #2231', url: 'https://github.com/getpaseo/paseo/issues/2231' }],
        'paseo#4000': [{ label: 'paseo #4000', url: 'https://github.com/getpaseo/paseo/issues/4000' }],
        'orca#12728': [{ label: 'orca #12728', url: 'https://github.com/stablyai/orca/issues/12728' }],
        'CVE-2026-150803': [{ label: 'CVE', url: 'https://nvd.nist.gov/vuln/detail/CVE-2026-150803' }],
        'GHSA-1': [{ label: 'GHSA', url: 'https://github.com/advisories/GHSA-wpqr-6v78-jr5g' }],
        't3code#6905': [{ label: 'disc', url: 'https://github.com/pingdotgg/t3code/discussions/6905' }],
      },
    };
    const orchestratorsPayload = {
      updatedAt: '2026-11-10', // 45 jours au 2026-12-25 -> frais (seuil strict > 45)
      orchestrators: [
        {
          id: 'paseo',
          forbiddenLeadHarnesses: [{ harness: 'codex', issueRef: 'paseo#4000' }],
          knownPitfalls: [],
        },
        {
          id: 'orca',
          forbiddenLeadHarnesses: [],
          knownPitfalls: [{ id: 'orca-12728', issueRef: 'orca#12728' }],
        },
      ],
    };
    writeJson(join(root, 'src/data/governance.json'), governancePayload);
    writeJson(join(root, 'src/data/orchestrators.json'), orchestratorsPayload);
    const beforeGov = readFileSync(join(root, 'src/data/governance.json'), 'utf8');
    const beforeOrch = readFileSync(join(root, 'src/data/orchestrators.json'), 'utf8');

    const queriedEndpoints: string[] = [];
    const execGh: ExecGhFn = async (args) => {
      const ep = args[1] ?? '';
      queriedEndpoints.push(ep);
      if (ep === 'repos/getpaseo/paseo/issues/2231') {
        return {
          stdout: JSON.stringify({
            state: 'closed',
            state_reason: 'completed',
            closed_at: '2026-11-16T00:00:00Z',
            title: 'Déjà fermée',
          }),
        };
      }
      if (ep === 'repos/getpaseo/paseo/issues/4000') {
        return {
          stdout: JSON.stringify({
            state: 'closed',
            state_reason: 'completed',
            closed_at: '2026-12-22T00:00:00Z',
            title: 'Steer fixé',
          }),
        };
      }
      if (ep === 'repos/stablyai/orca/issues/12728') {
        throw new Error('ECONNRESET');
      }
      throw Object.assign(new Error('HTTP 404'), { stderr: 'gh: Not Found (HTTP 404)' });
    };

    const res = await runRadar({
      root,
      updateIssues: true,
      now: () => new Date('2026-12-25T08:00:00.000Z'),
      execGh,
      fetchFn: okFetch([]),
    });

    expect(res.exitCode).toBe(0);
    // Seules les vraies issues GitHub ont été interrogées (ni NVD, ni advisory, ni discussion)
    expect(queriedEndpoints.filter((e) => e.includes('/issues/')).sort()).toEqual([
      'repos/getpaseo/paseo/issues/2231',
      'repos/getpaseo/paseo/issues/4000',
      'repos/stablyai/orca/issues/12728',
    ]);
    // stale_rules : governance (46 j) signalé, orchestrators (45 j) non signalé
    expect(res.delta!.stale_rules).toEqual([
      { file: 'src/data/governance.json', updatedAt: '2026-11-09', ageDays: 46 },
    ]);
    // closed_issues : paseo#4000 signalée avec modelIds: [] et ruleRefs précis ; paseo#2231 (déjà CLOSED) non re-signalée
    expect(res.delta!.closed_issues).toEqual([
      {
        key: 'getpaseo/paseo#4000',
        url: 'https://github.com/getpaseo/paseo/issues/4000',
        stateReason: 'COMPLETED',
        closedAt: '2026-12-22T00:00:00.000Z',
        modelIds: [],
        ruleRefs: ['governance:reg-paseo-new', 'orchestrator:paseo'],
      },
    ]);
    // L'échec réseau sur orca#12728 reste dans errors, jamais « rien à signaler »
    expect(res.delta!.errors.some((e) => e.target === 'stablyai/orca#12728')).toBe(true);
    // Le registre étend issues / referencedBy sans second mécanisme
    const reg4000 = res.registry!.issues.find((i) => i.key === 'getpaseo/paseo#4000');
    expect(reg4000?.referencedBy).toEqual(['governance:reg-paseo-new', 'orchestrator:paseo']);
    // governance.json et orchestrators.json ne sont jamais modifiés par le radar
    expect(readFileSync(join(root, 'src/data/governance.json'), 'utf8')).toBe(beforeGov);
    expect(readFileSync(join(root, 'src/data/orchestrators.json'), 'utf8')).toBe(beforeOrch);
    expect(res.summaryMarkdown).toContain('## Règles et outils obsolètes');
    expect(res.summaryMarkdown).toContain('governance:reg-paseo-new, orchestrator:paseo');
  });

  it('compatibilité ascendante : un ancien delta.json sans reviews_due, stale_rules ni ruleRefs est accepté par DeltaSchema', () => {
    const legacyDelta = {
      version: 1,
      generatedAt: '2026-12-20T07:00:00.000Z',
      offline: false,
      new_models: [],
      model_changes: [],
      closed_issues: [
        {
          key: 'openai/codex#12',
          url: 'https://github.com/openai/codex/issues/12',
          stateReason: 'COMPLETED',
          closedAt: '2026-12-19T00:00:00.000Z',
          modelIds: ['gpt-6.3-astra'],
        },
      ],
      stale_cards: [],
      harness_releases: [],
      errors: [],
    };
    const parsed = DeltaSchema.parse(legacyDelta);
    expect(parsed.reviews_due).toEqual([]);
    expect(parsed.stale_rules).toEqual([]);
    expect(parsed.closed_issues[0]!.ruleRefs).toEqual([]);
  });

  it('Partie C : hasActionableDelta, renderAlertComment (sans noms externes) et empreinte anti-doublon (avec rappel hebdo J+7)', async () => {
    const clean = emptyDelta();
    expect(hasActionableDelta(clean)).toBe(false);
    expect(renderAlertComment(clean, { owner: 'kokatrix-wq' })).toBeNull();

    // Chaque nouvelle catégorie (et errors) rend le delta actionable
    expect(hasActionableDelta(emptyDelta({ reviews_due: [{ modelId: 'm1', releaseDate: '2026-12-18', dueAt: '2026-12-25', reason: 'due' }] }))).toBe(true);
    expect(hasActionableDelta(emptyDelta({ stale_rules: [{ file: 'src/data/governance.json', updatedAt: '2026-10-01', ageDays: 85 }] }))).toBe(true);
    expect(hasActionableDelta(emptyDelta({ errors: [{ target: 'openrouter', message: 'HTTP 503' }] }))).toBe(true);

    // Aucun titre, nom externe, URL ou message d'erreur dans le commentaire d'alerte (protection contre mentions/liens tiers)
    const spicyDelta = emptyDelta({
      new_models: [{ id: 'vendor/@attacker-model', contextLength: 200000, inputPerM: 1, outputPerM: 2 }],
      closed_issues: [
        {
          key: 'evil-org/repo#99',
          url: 'https://github.com/evil-org/repo/issues/99',
          stateReason: 'COMPLETED',
          closedAt: '2026-12-24T00:00:00.000Z',
          modelIds: [],
          ruleRefs: ['governance:reg-secret'],
        },
      ],
      errors: [{ target: 'https://evil.example/@ping', message: 'Boom @victim https://phish.example' }],
    });
    const comment = renderAlertComment(spicyDelta, { owner: 'kokatrix-wq' })!;
    expect(comment).toContain('@kokatrix-wq');
    expect(comment).toContain('Issues fermées : 1');
    expect(comment).toContain('Nouveaux modèles OpenRouter : 1');
    expect(comment).toContain('Erreurs de vérification : 1');
    expect(comment).not.toContain('@attacker');
    expect(comment).not.toContain('@ping');
    expect(comment).not.toContain('@victim');
    expect(comment).not.toContain('evil.example');
    expect(comment).not.toContain('phish.example');
    expect(comment).not.toContain('evil-org/repo');
    expect(comment).not.toContain('reg-secret');
    expect(extractAlertFingerprint(comment)).toMatch(/^[a-f0-9]{16}$/);

    // Deux passages avec seulement generatedAt et ageDays différents -> même empreinte, pas de doublon
    const staleWeek1 = emptyDelta({
      generatedAt: '2026-12-25T07:00:00.000Z',
      stale_cards: [{ modelId: 'm1', lastVerifiedAt: '2026-11-01', ageDays: 54, reason: 'older_than_threshold' }],
      stale_rules: [{ file: 'src/data/governance.json', updatedAt: '2026-11-01', ageDays: 54 }],
    });
    const staleWeek2 = emptyDelta({
      generatedAt: '2027-01-04T07:00:00.000Z',
      stale_cards: [{ modelId: 'm1', lastVerifiedAt: '2026-11-01', ageDays: 64, reason: 'older_than_threshold' }],
      stale_rules: [{ file: 'src/data/governance.json', updatedAt: '2026-11-01', ageDays: 64 }],
    });
    expect(computeAlertFingerprint(staleWeek1)).toBe(computeAlertFingerprint(staleWeek2));
    const c1 = renderAlertComment(staleWeek1, { owner: 'kokatrix-wq' })!;
    const c2 = renderAlertComment(staleWeek2, { owner: 'kokatrix-wq' })!;
    expect(shouldPostAlertComment(c2, [c1])).toBe(false);

    // Exception J+7 : même semaine -> pas de doublon ; semaine ISO suivante -> rappel autorisé
    const j7Monday = emptyDelta({
      generatedAt: '2026-12-21T07:00:00.000Z', // 2026-W52
      reviews_due: [{ modelId: 'gemini-helium', releaseDate: '2026-12-14', dueAt: '2026-12-21', reason: 'due' }],
    });
    const j7WednesdaySameWeek = emptyDelta({
      generatedAt: '2026-12-23T07:00:00.000Z', // 2026-W52
      reviews_due: [{ modelId: 'gemini-helium', releaseDate: '2026-12-14', dueAt: '2026-12-21', reason: 'due' }],
    });
    const j7NextMonday = emptyDelta({
      generatedAt: '2026-12-28T07:00:00.000Z', // 2026-W53
      reviews_due: [{ modelId: 'gemini-helium', releaseDate: '2026-12-14', dueAt: '2026-12-21', reason: 'due' }],
    });
    const cj1 = renderAlertComment(j7Monday, { owner: 'kokatrix-wq' })!;
    const cj2 = renderAlertComment(j7WednesdaySameWeek, { owner: 'kokatrix-wq' })!;
    const cj3 = renderAlertComment(j7NextMonday, { owner: 'kokatrix-wq' })!;
    expect(shouldPostAlertComment(cj2, [cj1])).toBe(false);
    expect(shouldPostAlertComment(cj3, [cj1])).toBe(true);

    // Option --alert sur runRadar : n'écrit le fichier que s'il y a matière à traiter, et nettoie un ancien fichier sinon
    createFixture(root, baseRegistry(), [
      { relPath: 'data/models/anthropic/claude-alpha.json', card: makeCard({ id: 'claude-alpha', lastVerifiedAt: '2026-12-20' }) },
      { relPath: 'data/models/anthropic/claude-beta.json', card: makeCard({ id: 'claude-beta', lastVerifiedAt: '2026-12-20' }) },
    ]);
    const alertFile = join(root, 'out', 'radar-alert.md');
    mkdirSync(dirname(alertFile), { recursive: true });
    writeFileSync(alertFile, 'ancien fichier périmé', 'utf8');

    const emptyRun = await runRadar({
      root,
      offline: true,
      alertPath: alertFile,
      alertOwner: 'kokatrix-wq',
      now: () => new Date('2026-12-25T07:00:00.000Z'),
    });
    expect(emptyRun.exitCode).toBe(0);
    expect(emptyRun.alertMarkdown).toBeNull();
    expect(existsSync(alertFile)).toBe(false);

    // Avec un élément obsolète -> fichier créé
    const staleRun = await runRadar({
      root,
      offline: true,
      alertPath: alertFile,
      alertOwner: 'kokatrix-wq',
      now: () => new Date('2027-03-01T07:00:00.000Z'),
    });
    expect(staleRun.exitCode).toBe(0);
    expect(existsSync(alertFile)).toBe(true);
    expect(readFileSync(alertFile, 'utf8')).toContain('@kokatrix-wq');
  });

  it('Partie C (workflow radar.yml) : valide le script shell avec un faux gh (création, anti-doublon, anti-spoof, échec commentaire)', () => {
    const bashBin = resolveBashBinary();
    const stepScript = extractWorkflowIssueStepScript();

    const fakeBinDir = join(root, 'fake-bin');
    const runnerTemp = join(root, 'runner-temp');
    const logFile = join(root, 'gh.log');
    mkdirSync(fakeBinDir, { recursive: true });
    mkdirSync(runnerTemp, { recursive: true });

    const fakeGhPath = join(fakeBinDir, 'gh');
    const fakeGhScript = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'printf "%s\\n" "$*" >> "$FAKE_GH_LOG"',
      'cmd="${1:-} ${2:-}"',
      'case "$cmd" in',
      '  "issue list")',
      '    printf "%s" "${FAKE_ISSUES_JSON:-[]}"',
      '    ;;',
      '  "issue create")',
      '    printf "https://github.com/acme/takt/issues/42\\n"',
      '    ;;',
      '  "issue edit")',
      '    exit 0',
      '    ;;',
      '  "issue comment")',
      '    if [ "${FAKE_COMMENT_FAIL:-0}" = "1" ]; then',
      '      echo "Simulated comment failure" >&2',
      '      exit 1',
      '    fi',
      '    exit 0',
      '    ;;',
      '  api*)',
      '    printf "%s" "${FAKE_COMMENTS_JSON:-[]}"',
      '    ;;',
      '  *)',
      '    echo "Commande fake gh inattendue: $*" >&2',
      '    exit 2',
      '    ;;',
      'esac',
      '',
    ].join('\n');
    writeFileSync(fakeGhPath, fakeGhScript, 'utf8');
    chmodSync(fakeGhPath, 0o755);

    const scriptFile = join(root, 'step.sh');
    writeFileSync(scriptFile, stepScript, 'utf8');
    writeFileSync(join(runnerTemp, 'radar-summary.md'), '# Résumé\n', 'utf8');

    const alertBody = renderAlertComment(
      emptyDelta({ errors: [{ target: 'openrouter', message: 'HTTP 503' }] }),
      { owner: 'kokatrix-wq' },
    )!;
    const fp = extractAlertFingerprint(alertBody)!;

    const toBashPath = (p: string) =>
      process.platform === 'win32'
        ? p.replace(/^([A-Za-z]):\\/, (_m, d: string) => `/${d.toLowerCase()}/`).replace(/\\/g, '/')
        : p;

    const runStep = (envExtra: Record<string, string>) => {
      writeFileSync(logFile, '', 'utf8');
      const nodeBinPosix = toBashPath(dirname(process.execPath));
      const fakeBinPosix = toBashPath(fakeBinDir);
      const command = `export PATH="${fakeBinPosix}:${nodeBinPosix}:$PATH"; bash "${toBashPath(scriptFile)}"`;
      try {
        execFileSync(bashBin, ['-c', command], {
          env: {
            ...process.env,
            RUNNER_TEMP: runnerTemp,
            REPO_FULL: 'acme/takt',
            ISSUE_TITLE: 'Takt Radar — Delta hebdomadaire',
            FAKE_GH_LOG: logFile,
            ...envExtra,
          },
          stdio: 'pipe',
        });
        return { exitCode: 0, calls: readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean) };
      } catch (err) {
        const status = typeof (err as { status?: unknown }).status === 'number' ? (err as { status: number }).status : 1;
        return { exitCode: status, calls: readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean) };
      }
    };

    // 1. Première création de l'issue avec alerte -> gh issue create PUIS gh issue comment sur #42
    writeFileSync(join(runnerTemp, 'radar-alert.md'), alertBody, 'utf8');
    const createRes = runStep({ FAKE_ISSUES_JSON: '[]' });
    expect(createRes.exitCode).toBe(0);
    expect(createRes.calls.some((c) => c.startsWith('issue create'))).toBe(true);
    expect(createRes.calls.some((c) => c.startsWith('issue comment 42 '))).toBe(true);

    // 2. Issue existante sans alerte -> gh issue edit, aucun commentaire
    rmSync(join(runnerTemp, 'radar-alert.md'), { force: true });
    const noAlertRes = runStep({
      FAKE_ISSUES_JSON: JSON.stringify([{ number: 7, title: 'Takt Radar — Delta hebdomadaire' }]),
    });
    expect(noAlertRes.exitCode).toBe(0);
    expect(noAlertRes.calls.some((c) => c.startsWith('issue edit 7 '))).toBe(true);
    expect(noAlertRes.calls.some((c) => c.startsWith('issue comment'))).toBe(false);

    // 3. Issue existante + même empreinte dans le dernier commentaire du bot -> pas de doublon
    writeFileSync(join(runnerTemp, 'radar-alert.md'), alertBody, 'utf8');
    const dedupRes = runStep({
      FAKE_ISSUES_JSON: JSON.stringify([{ number: 7, title: 'Takt Radar — Delta hebdomadaire' }]),
      FAKE_COMMENTS_JSON: JSON.stringify([
        [{ user: { login: 'github-actions[bot]' }, body: `Ancien\n<!-- takt-radar-fingerprint:${fp} -->` }],
      ]),
    });
    expect(dedupRes.exitCode).toBe(0);
    expect(dedupRes.calls.some((c) => c.startsWith('issue edit 7 '))).toBe(true);
    expect(dedupRes.calls.some((c) => c.startsWith('issue comment'))).toBe(false);

    // 4. Un commentaire non-bot avec la même empreinte est ignoré -> le bot poste bien l'alerte
    const spoofRes = runStep({
      FAKE_ISSUES_JSON: JSON.stringify([{ number: 7, title: 'Takt Radar — Delta hebdomadaire' }]),
      FAKE_COMMENTS_JSON: JSON.stringify([
        [{ user: { login: 'random-user' }, body: `Spoof\n<!-- takt-radar-fingerprint:${fp} -->` }],
      ]),
    });
    expect(spoofRes.exitCode).toBe(0);
    expect(spoofRes.calls.some((c) => c.startsWith('issue comment 7 '))).toBe(true);

    // 5. Échec du commentaire -> issue edit déjà effectué ET sortie non nulle (échec visible du job)
    const failCommentRes = runStep({
      FAKE_ISSUES_JSON: JSON.stringify([{ number: 7, title: 'Takt Radar — Delta hebdomadaire' }]),
      FAKE_COMMENTS_JSON: JSON.stringify([[]]),
      FAKE_COMMENT_FAIL: '1',
    });
    expect(failCommentRes.exitCode).not.toBe(0);
    expect(failCommentRes.calls.some((c) => c.startsWith('issue edit 7 '))).toBe(true);
    expect(failCommentRes.calls.some((c) => c.startsWith('issue comment 7 '))).toBe(true);
  }, 30_000);
});
