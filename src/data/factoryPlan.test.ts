import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DeltaSchema, RegistrySchema, type Delta, type Registry } from '../../research/registry.schema';
// @ts-expect-error -- plain ESM script, no type declarations
import * as factoryModule from '../../scripts/factory-plan.mjs';
import { ModelCardSchema, type ModelCard } from '../types/model-card.schema';

const { runFactoryPlan } = factoryModule as unknown as {
  runFactoryPlan: (
    argv: string[],
    io: { root: string; log: (line: string) => void; error: (line: string) => void },
  ) => number;
};

const NOW = '2026-12-25T03:00:00.000Z';
const RUN = 'research/runs/2026-12-25';
const ALPHA_IDS = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];

function card(id: string, harnesses: ModelCard['harnesses'], overrides: Partial<ModelCard> = {}): ModelCard {
  const unknown = { tokensK: null, label: 'Non documenté', sourceUrl: null };
  return ModelCardSchema.parse({
    schemaVersion: 2,
    enrichment: 'skeleton',
    id,
    name: `Modèle ${id}`,
    provider: 'Anthropic',
    harnesses,
    status: 'active',
    releaseDate: null,
    lastVerifiedAt: null,
    verifiedBy: { workerModel: null, auditorModel: null },
    effortsSupported: [],
    recommendedEffortByRole: {},
    roleScores: null,
    strengths: [],
    benchmarks: { independent: [], vendor: [] },
    economics: {
      apiInputPerM: null,
      apiOutputPerM: null,
      apiCacheReadPerM: null,
      priceSourceUrl: null,
      realCostPerTask: null,
      speedTokPerSec: null,
      verbosityNote: null,
    },
    contextWindow: { advertised: unknown, reliableThreshold: unknown, rotBehavior: null },
    effortPitfalls: [],
    intrinsicLimits: [],
    pricingCliffs: [],
    subscriptionConstraints: [],
    harnessBugs: [],
    injectableRule: null,
    fieldNotes: [],
    sources: [],
    engine: null,
    ...overrides,
  });
}

function registry(): Registry {
  const entry = (id: string, tier: 'documented' | 'backlog') => ({
    id,
    provider: 'Anthropic',
    tier,
    wave: tier === 'documented' ? 1 : null,
    path: `data/${tier === 'documented' ? 'models' : 'backlog'}/anthropic/${id}.json`,
    status: null,
    enrichment: null,
    lastVerifiedAt: null,
    lastCheckedAt: null,
    openrouterId: null,
    note: null,
  });
  return RegistrySchema.parse({
    version: 1,
    lastRadarAt: null,
    models: [...ALPHA_IDS.map((id) => entry(id, 'documented')), entry('old', 'backlog')],
    issues: [],
    repos: [
      { repo: 'openai/codex', kind: 'harness', latestRelease: null, lastCheckedAt: null },
      { repo: 'traycerai/traycer', kind: 'orchestrator', latestRelease: null, lastCheckedAt: null },
    ],
    openrouter: { lastCheckedAt: null, snapshot: [] },
    alerts: [],
  });
}

const emptyDelta: Delta = {
  version: 1,
  generatedAt: NOW,
  offline: false,
  new_models: [],
  model_changes: [],
  closed_issues: [],
  stale_cards: [],
  reviews_due: [],
  stale_rules: [],
  harness_releases: [],
  errors: [],
};

const stale = (modelId: string) => ({ modelId, lastVerifiedAt: null, ageDays: null, reason: 'never_verified' as const });

function fullDelta(): Delta {
  return DeltaSchema.parse({
    ...emptyDelta,
    new_models: [{ id: 'acme/brand-new', contextLength: 200000, inputPerM: 1, outputPerM: 5 }],
    model_changes: [{ modelId: 'm1', openrouterId: 'anthropic/m1', field: 'inputPerM', before: 5, after: 4 }],
    closed_issues: [
      {
        key: 'openai/codex#12',
        url: 'https://github.com/openai/codex/issues/12',
        stateReason: 'COMPLETED',
        closedAt: NOW,
        modelIds: ['m1', 'old'],
        ruleRefs: [],
      },
    ],
    stale_cards: ['m1', 'm2', 'm3', 'm4', 'm5'].map(stale),
    harness_releases: [
      {
        repo: 'openai/codex',
        previousTag: 'v1',
        tag: 'v2',
        publishedAt: NOW,
        url: 'https://github.com/openai/codex/releases/tag/v2',
      },
    ],
    errors: [{ target: 'github:openai/codex', message: 'HTTP 502' }],
  });
}

describe('factory:plan', () => {
  let root: string;
  let output: string[];
  let errors: string[];

  const write = (file: string, content: unknown) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), typeof content === 'string' ? content : JSON.stringify(content));
  };
  const read = (file: string) => readFileSync(join(root, file), 'utf8');
  const run = (...argv: string[]) =>
    runFactoryPlan(argv, { root, log: (line) => output.push(line), error: (line) => errors.push(line) });
  const runFiles = () => (existsSync(join(root, RUN)) ? readdirSync(join(root, RUN)).sort() : []);
  const workers = ['m1', 'm2', 'm3', 'm4', 'm5'].map((id) => `worker-${id}.md`);

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'takt-factory-'));
    output = [];
    errors = [];
    // Les vrais gabarits : tout emplacement ajouté sans valeur ferait échouer ces tests.
    cpSync(join(resolve(process.cwd()), 'research/prompts'), join(root, 'research/prompts'), { recursive: true });
    write('research/registry.json', registry());
    for (const id of ALPHA_IDS) write(`data/models/anthropic/${id}.json`, card(id, id === 'm2' ? ['codex'] : ['claude']));
    write('research/delta.json', fullDelta());
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('sans --auditor : plan et briefs worker seulement, une entrée par modèle', () => {
    expect(run()).toBe(0);
    expect(runFiles()).toEqual(['plan.md', ...workers]);

    const brief = read(`${RUN}/worker-m1.md`);
    expect(brief).not.toContain('{{');
    for (const part of ['Modèle m1', 'data/models/anthropic/m1.json', '2026-12-25']) expect(brief).toContain(part);
    for (const reason of ['jamais vérifiée', 'passe de 5 à 4', 'openai/codex#12']) expect(brief).toContain(reason);

    const plan = read(`${RUN}/plan.md`);
    expect(plan).toContain('Audit : aucun');
    expect(plan).not.toContain('auditor-lot');
    expect(plan).toContain('Worker : **gemini**');
    expect(plan.indexOf('HTTP 502')).toBeLessThan(plan.indexOf('## Modèles à relancer'));
    expect(plan).toContain('### Lot 2');
    expect(plan).not.toContain('### Lot 3');
    expect(plan.match(/worker-m1\.md/g)).toHaveLength(1);
    expect(plan).toContain('acme/brand-new');
    expect(plan).toContain('Harnais `codex` : `m2`.');
    expect(plan).toContain('`old` : cité par le delta, sans fiche documentée.');
  });

  it('avec --auditor : un brief auditeur par lot de 4 au plus', () => {
    expect(run('--auditor', 'claude')).toBe(0);
    expect(runFiles()).toEqual(['auditor-lot-1.md', 'auditor-lot-2.md', 'plan.md', ...workers]);

    const lot1 = read(`${RUN}/auditor-lot-1.md`);
    expect(lot1).not.toContain('{{');
    expect(lot1).toContain('famille **gemini**');
    expect(lot1.match(/- `data\/models\//g)).toHaveLength(4);
    expect(read(`${RUN}/auditor-lot-2.md`)).toContain('- `data/models/anthropic/m5.json`');
    expect(read(`${RUN}/plan.md`)).toContain('Audit : **claude**');
  });

  it('refuse la même famille seulement quand un auditeur est demandé', () => {
    expect(run('--auditor', 'gemini')).toBe(1);
    expect(run('--worker', 'claude', '--auditor', 'claude')).toBe(1);
    expect(errors.join()).toContain('autre famille');
    expect(runFiles()).toEqual([]);
    expect(run('--worker', 'claude')).toBe(0);
  });

  it('rejette famille, date ou option inconnue', () => {
    for (const argv of [['--worker', 'llama'], ['--auditor', 'llama'], ['--date', '2026-02-30'], ['--inconnue']]) {
      expect(run(...argv), argv.join(' ')).toBe(1);
    }
    expect(runFiles()).toEqual([]);
  });

  it('refuse un dossier existant ; --force remplace les fichiers générés sans toucher au reste', () => {
    expect(run('--auditor', 'codex')).toBe(0);
    write(`${RUN}/notes.md`, 'à garder');
    expect(run()).toBe(1);
    expect(errors.join()).toContain('--force');
    expect(runFiles()).toContain('auditor-lot-1.md');
    expect(run('--force')).toBe(0);
    expect(runFiles()).toEqual(['notes.md', 'plan.md', ...workers]);
  });

  it('--dry-run affiche le plan et n’écrit rien ; --date nomme le run', () => {
    expect(run('--dry-run', '--date', '2027-01-02')).toBe(0);
    expect(output.join('\n')).toContain('# Plan d’enrichissement du 2027-01-02');
    expect(existsSync(join(root, 'research/runs'))).toBe(false);
    expect(run('--date', '2027-01-02')).toBe(0);
    expect(existsSync(join(root, 'research/runs/2027-01-02/plan.md'))).toBe(true);
  });

  it('delta vide : le dit, n’écrit rien, sort en 0', () => {
    write('research/delta.json', emptyDelta);
    expect(run()).toBe(0);
    expect(output.join()).toContain('Delta vide');
    expect(existsSync(join(root, 'research/runs'))).toBe(false);
  });

  it('un delta qui ne contient que des erreurs n’est pas vide', () => {
    write('research/delta.json', { ...emptyDelta, errors: fullDelta().errors });
    expect(run('--auditor', 'claude')).toBe(0);
    expect(runFiles()).toEqual(['plan.md']);
    expect(read(`${RUN}/plan.md`)).toContain('HTTP 502');
  });

  it('delta absent, illisible ou hors schéma : message clair et sortie 1', () => {
    rmSync(join(root, 'research/delta.json'));
    expect(run()).toBe(1);
    expect(errors.pop()).toContain('research/delta.json introuvable');
    write('research/delta.json', '{');
    expect(run()).toBe(1);
    expect(errors.pop()).toContain('JSON illisible');
    write('research/delta.json', { ...emptyDelta, version: 2 });
    expect(run()).toBe(1);
    expect(errors.pop()).toContain('version');
    expect(existsSync(join(root, 'research/runs'))).toBe(false);
  });

  it('un emplacement non substitué est une erreur et rien n’est écrit', () => {
    write('research/prompts/worker-model-card.md', '{{MODEL_ID}} {{INCONNU}}');
    expect(run()).toBe(1);
    expect(errors.join()).toContain('{{INCONNU}}');
    expect(runFiles()).toEqual([]);
  });

  it('reviews_due déclenche un brief worker demandant de proposer le statut sans le changer', () => {
    write('data/models/anthropic/m1.json', card('m1', ['claude'], { status: 'watch_j7', releaseDate: '2026-12-18' }));
    write('data/models/anthropic/m2.json', card('m2', ['codex'], { status: 'watch_j7', releaseDate: null }));
    write('research/delta.json', {
      ...emptyDelta,
      reviews_due: [
        { modelId: 'm1', releaseDate: '2026-12-18', dueAt: '2026-12-25', reason: 'due' },
        { modelId: 'm2', releaseDate: null, dueAt: null, reason: 'missing_release_date' },
      ],
    });

    expect(run()).toBe(0);
    expect(runFiles()).toEqual(['plan.md', 'worker-m1.md', 'worker-m2.md']);

    const brief1 = read(`${RUN}/worker-m1.md`);
    expect(brief1).toContain('Revue J+7 due');
    expect(brief1).toContain('2026-12-18');
    expect(brief1).toContain('2026-12-25');
    expect(brief1).toContain('proposer');
    expect(brief1).toContain('décision reste humaine');
    expect(brief1).toContain('ne change pas `status`');
    expect(brief1).toContain('En revue J+7 (`watch_j7`), **ne le change pas**');

    const brief2 = read(`${RUN}/worker-m2.md`);
    expect(brief2).toContain('`releaseDate` manquante');
    expect(brief2).toContain('décision reste humaine');
  });

  it('stale_rules et issues de règles fermées vont dans la décision humaine de plan.md sans lancer aucun brief de fiche', () => {
    write('research/delta.json', {
      ...emptyDelta,
      stale_rules: [{ file: 'src/data/governance.json', updatedAt: '2026-11-01', ageDays: 54 }],
      closed_issues: [
        {
          key: 'getpaseo/paseo#4000',
          url: 'https://github.com/getpaseo/paseo/issues/4000',
          stateReason: 'COMPLETED',
          closedAt: NOW,
          modelIds: [],
          ruleRefs: ['governance:reg-paseo', 'orchestrator:paseo'],
        },
      ],
    });

    expect(run()).toBe(0);
    expect(runFiles()).toEqual(['plan.md']);

    const plan = read(`${RUN}/plan.md`);
    expect(plan).toContain('## Modèles à relancer (0)');
    expect(plan).toContain('## Règles et outils suivis : décision humaine');
    expect(plan).toContain('`src/data/governance.json` : mis à jour le 2026-11-01 (54 jours, seuil : 45).');
    expect(plan).toContain('getpaseo/paseo#4000');
    expect(plan).toContain('`governance:reg-paseo`, `orchestrator:paseo`');
    expect(plan).not.toContain('## Signalé sans brief');
  });

  it('une revue programmée du backlog est listée sans brief', () => {
    write('research/delta.json', {
      ...emptyDelta,
      reviews_due: [{ modelId: 'old', releaseDate: null, dueAt: '2027-01-08', reason: 'scheduled' }],
    });
    expect(run()).toBe(0);
    expect(runFiles()).toEqual(['plan.md']);
    expect(read(`${RUN}/plan.md`)).toContain('`old` : prévue le 2027-01-08.');
  });

  it('compatibilité : un ancien delta.json sans reviews_due, stale_rules ni ruleRefs est lu correctement', () => {
    write('research/delta.json', {
      version: 1,
      generatedAt: NOW,
      offline: false,
      new_models: [],
      model_changes: [],
      closed_issues: [
        {
          key: 'openai/codex#12',
          url: 'https://github.com/openai/codex/issues/12',
          stateReason: 'COMPLETED',
          closedAt: NOW,
          modelIds: ['m1'],
        },
      ],
      stale_cards: [],
      harness_releases: [],
      errors: [],
    });

    expect(run()).toBe(0);
    expect(runFiles()).toEqual(['plan.md', 'worker-m1.md']);
  });
});
