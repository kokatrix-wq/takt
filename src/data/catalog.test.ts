import { cpSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RegistrySchema } from '../../research/registry.schema';
// @ts-expect-error -- plain ESM script, no type declarations
import * as compilerModule from '../../scripts/compile-catalog.mjs';
import { ModelCardSchema, type ModelCard } from '../types/model-card.schema';
import { ModelsDataSchema, type ModelSpec } from '../types/schema';

const { compileCatalog, toModelSpec } = compilerModule as unknown as {
  compileCatalog: (root?: string) => { errors: string[]; outputs: Record<string, string> | null };
  toModelSpec: (card: ModelCard) => ModelSpec | null;
};

const ROOT = resolve(process.cwd());
const URL_A = 'https://example.com/a';

/** Fiche enquêtée minimale et valide, indépendante du contenu réel du catalogue. */
function enrichedCard(): ModelCard {
  const score = { score: 3, justification: 'Fait vérifiable.' };
  return {
    schemaVersion: 2,
    enrichment: 'enriched',
    id: 'test-model',
    name: 'Test Model',
    provider: 'Anthropic',
    harnesses: ['claude'],
    status: 'active',
    releaseDate: '2026-12-01',
    lastVerifiedAt: '2026-12-25',
    verifiedBy: { workerModel: 'worker', auditorModel: null },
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
    strengths: [{ taskFamily: 'builders', claim: 'Point fort', sourceUrl: URL_A }],
    benchmarks: { independent: [], vendor: [] },
    economics: {
      apiInputPerM: 2,
      apiOutputPerM: 10,
      apiCacheReadPerM: null,
      priceSourceUrl: URL_A,
      realCostPerTask: null,
      speedTokPerSec: null,
      verbosityNote: null,
    },
    contextWindow: {
      advertised: { tokensK: 1000, label: '1M', sourceUrl: URL_A },
      reliableThreshold: { tokensK: null, label: 'Non documenté', sourceUrl: null },
      rotBehavior: null,
    },
    effortPitfalls: [],
    intrinsicLimits: [{ category: 'context', claim: 'Limite', sourceUrl: URL_A }],
    pricingCliffs: [],
    subscriptionConstraints: [],
    harnessBugs: [],
    injectableRule: 'test-model : périmètre strict',
    fieldNotes: [],
    sources: [{ title: 'A', url: URL_A, type: 'official_doc', accessedAt: '2026-12-25' }],
    engine: {
      shortId: 'test-model',
      aliases: [],
      harness: 'claude',
      compatibleHarnesses: ['claude'],
      defaultEffort: 'high',
      avoidEfforts: [],
      pricingCliffK: null,
      status: 'recommended',
      inReferencePreset: false,
      capabilities: {
        visualUiDebug: false,
        uiGreenfield: false,
        massiveContext250kPlus: false,
        cveSecurity: false,
        lowHallucination: false,
      },
      rationale: 'Raison',
      pitfalls: [],
      uncertainFields: [],
    },
  };
}

const messages = (card: unknown) => {
  const result = ModelCardSchema.safeParse(card);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')} ${i.message}`);
};

describe('ModelCardSchema', () => {
  it('accepte une fiche enquêtée complète', () => {
    expect(messages(enrichedCard())).toEqual([]);
  });

  it('rejette un champ inconnu', () => {
    expect(messages({ ...enrichedCard(), surprise: 1 })).not.toEqual([]);
  });

  it('rejette une métrique dont la source n’est pas listée', () => {
    const card = enrichedCard();
    card.benchmarks.vendor.push({
      metric: 'SWE',
      score: '80 %',
      context: 'high',
      sourceUrl: 'https://example.com/inconnue',
      date: null,
    });
    expect(messages(card).join()).toContain('absente de sources[]');
  });

  it('rejette un prix ou un seuil de contexte sans source', () => {
    const card = enrichedCard();
    card.economics.priceSourceUrl = null;
    card.contextWindow.reliableThreshold.tokensK = 200;
    expect(messages(card).join()).toContain('Tout prix doit citer sa source');
    expect(messages(card).join()).toContain('Seuil chiffré sans source');
  });

  it('rejette URL malformée, http et date impossible', () => {
    for (const url of ['pas-une-url', 'http://example.com/a']) {
      const card = enrichedCard();
      card.sources[0]!.url = url;
      expect(messages(card)).not.toEqual([]);
    }
    expect(messages({ ...enrichedCard(), releaseDate: '2026-02-30' })).not.toEqual([]);
  });

  it('rejette une URL d’issue qui ne correspond pas au dépôt et au numéro', () => {
    const card = enrichedCard();
    const url = 'https://github.com/anthropics/claude-code/issues/2';
    card.sources.push({ title: 'Issue', url, type: 'github_issue', accessedAt: '2026-12-25' });
    const bug = {
      id: 'claude-code-1',
      repo: 'anthropics/claude-code',
      issueNumber: 1,
      url,
      harness: 'claude' as const,
      severity: 'high' as const,
      status: 'open' as const,
      symptom: 'x',
      workaround: 'y',
      lastCheckedAt: '2026-12-25',
    };
    card.harnessBugs.push(bug);
    expect(messages(card).join()).toContain('URL incohérente');
    card.harnessBugs[0] = { ...bug, issueNumber: 2 };
    expect(messages(card)).toEqual([]);
  });

  it('exige un auditeur pour une fiche auditée et refuse les justifications migrées', () => {
    const card = enrichedCard();
    card.enrichment = 'audited';
    card.roleScores!.lead.justification = 'Note migrée de la V1 (Rapport 02) ; à produire.';
    expect(messages(card).join()).toContain('auditorModel requis');
    expect(messages(card).join()).toContain('Justification factuelle à rédiger');
  });

  it('borne la règle injectable à une ligne courte', () => {
    expect(messages({ ...enrichedCard(), injectableRule: 'a\nb' })).not.toEqual([]);
    expect(messages({ ...enrichedCard(), injectableRule: 'a'.repeat(221) })).not.toEqual([]);
  });
});

describe('confiance, cas limites et notes non mesurées', () => {
  const withLead = (extra: object) => {
    const card = enrichedCard();
    card.roleScores!.lead = { score: 3, justification: 'Fait vérifiable.', ...extra };
    return card;
  };

  it('accepte les trois champs, chacun facultatif', () => {
    for (const extra of [
      {},
      { unmeasured: true },
      { confidence: 'low' },
      { borderlineWith: [4] },
      { confidence: 'high', borderlineWith: [2, 4] },
    ]) {
      expect(messages(withLead(extra)), JSON.stringify(extra)).toEqual([]);
    }
  });

  it('rejette une valeur inconnue ou une note voisine incohérente', () => {
    for (const extra of [
      { unmeasured: false },
      { confidence: 'sure' },
      { borderlineWith: [] },
      { borderlineWith: [3] },
      { borderlineWith: [4, 4] },
      { borderlineWith: [6] },
      { borderlineWith: [1, 2, 4] },
    ]) {
      expect(messages(withLead(extra)), JSON.stringify(extra)).not.toEqual([]);
    }
  });

  it('refuse une confiance ou un cas limite sur une note non mesurée', () => {
    expect(messages(withLead({ unmeasured: true, confidence: 'low' })).join()).toContain('pas de confidence');
    expect(messages(withLead({ unmeasured: true, borderlineWith: [4] })).join()).toContain('pas de borderlineWith');
  });

  it('ne transmet au catalogue que ce que les vues signalent, et garde un nombre par rôle', () => {
    expect(toModelSpec(withLead({ confidence: 'low' }))!.scoreFlags).toBeUndefined();
    const card = withLead({ confidence: 'medium', borderlineWith: [4] });
    card.roleScores!.auditor = { score: 2, justification: 'Fait vérifiable.', unmeasured: true };
    const spec = toModelSpec(card)!;
    expect(JSON.parse(JSON.stringify(spec.scoreFlags))).toEqual({
      lead: { borderlineWith: [4] },
      auditor: { unmeasured: true },
    });
    expect(spec.scores).toMatchObject({ lead: 3, auditor: 2 });
  });
});

describe('toModelSpec — champs lus par l’Onglet 1', () => {
  it('reprend la règle injectable telle quelle et projette les bugs sur les harnais cochables', () => {
    const card = enrichedCard();
    const bug = (n: number, harness: 'claude' | 'muse-code' | 'api') => ({
      id: `acme-${n}`,
      repo: 'acme/cli',
      issueNumber: n,
      url: `https://github.com/acme/cli/issues/${n}`,
      harness,
      severity: 'critical' as const,
      status: 'open' as const,
      symptom: `s${n}`,
      workaround: `w${n}`,
      lastCheckedAt: '2026-12-25',
    });
    card.harnessBugs = [bug(1, 'claude'), bug(2, 'muse-code'), bug(3, 'api')];
    const spec = toModelSpec(card)!;
    expect(spec.compactLimit).toBe(card.injectableRule);
    expect(spec.cardStatus).toBe(card.status);
    expect(spec.harnessBugs?.map((b) => [b.harness, b.ref, b.symptom, b.workaround])).toEqual([
      ['claude', 'acme/cli#1', 's1', 'w1'],
      ['muse', 'acme/cli#2', 's2', 'w2'],
    ]);
  });
});

describe('catalogue réel', () => {
  const { errors, outputs } = compileCatalog();

  it('valide toutes les fiches', () => {
    expect(errors).toEqual([]);
  });

  it('publie en liste principale tous les modèles documentés, sans limite de nombre', () => {
    const registry = RegistrySchema.parse(JSON.parse(outputs!['research/registry.json']!));
    const meta = JSON.parse(outputs!['src/data/catalog-meta.json']!) as { counts: { cards: number }; cards: { id: string }[] };
    const files = readdirSync(join(ROOT, 'data/models'), { recursive: true }).map(String).filter((f) => f.endsWith('.json'));
    const documented = registry.models.filter((m) => m.tier === 'documented');
    expect(documented.map((m) => m.path).sort()).toEqual(files.map((f) => `data/models/${f.replace(/\\/g, '/')}`).sort());
    expect(meta.cards.map((c) => c.id)).toEqual(documented.map((m) => m.id));
    expect(meta.counts.cards).toBe(files.length);
  });

  it('a des sorties à jour dans le dépôt', () => {
    for (const [file, content] of Object.entries(outputs!)) {
      expect(readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n'), file).toBe(content);
    }
  });

  it('publie dans catalog-meta les chiffres de fraîcheur affichés dans l’en-tête', () => {
    const meta = JSON.parse(outputs!['src/data/catalog-meta.json']!) as {
      lastRadarAt: string | null;
      counts: { cards: number; verified: number; issuesTracked: number };
      cards: { enrichment: string }[];
    };
    expect(meta.lastRadarAt === null || /^\d{4}-\d{2}-\d{2}/.test(meta.lastRadarAt)).toBe(true);
    expect(meta.counts.verified).toBe(meta.cards.filter((c) => c.enrichment !== 'skeleton').length);
    expect(meta.counts.issuesTracked).toBeGreaterThanOrEqual(0);
  });

  it('publie dans catalog-meta les prix API et la vitesse exacts des fiches sources', () => {
    const registry = RegistrySchema.parse(JSON.parse(outputs!['research/registry.json']!));
    const pathById = new Map(registry.models.map((m) => [m.id, m.path]));
    const meta = JSON.parse(outputs!['src/data/catalog-meta.json']!) as {
      cards: {
        id: string;
        apiInputPerM: number | null;
        apiOutputPerM: number | null;
        speedTokPerSec: number | null;
      }[];
    };
    for (const entry of meta.cards) {
      const source = JSON.parse(readFileSync(join(ROOT, pathById.get(entry.id)!), 'utf8')) as ModelCard;
      expect(entry.apiInputPerM, entry.id).toBe(source.economics.apiInputPerM);
      expect(entry.apiOutputPerM, entry.id).toBe(source.economics.apiOutputPerM);
      expect(entry.speedTokPerSec, entry.id).toBe(source.economics.speedTokPerSec?.value ?? null);
    }
  });

  it('marque comme revues les fiches qui ont un dossier de fond, sauf celles gardées en observation', () => {
    const { counts, cards } = JSON.parse(outputs!['src/data/catalog-meta.json']!) as {
      counts: { reviewed: number };
      cards: { id: string; reviewedAt: string | null; observation?: string }[];
    };
    const { dossiers } = JSON.parse(readFileSync(join(ROOT, 'src/data/model-reports/manifest.json'), 'utf8')) as {
      dossiers: { id: string; researchedAt: string }[];
    };
    const expected = new Map(dossiers.map((d) => [d.id, d.researchedAt]));
    for (const card of cards) {
      expect(card.reviewedAt, card.id).toBe(card.observation ? null : (expected.get(card.id) ?? null));
    }
    expect(cards.find((c) => c.id === 'mai-code-2.1')?.observation).toBeTruthy();
    expect(counts.reviewed).toBe(cards.filter((c) => c.reviewedAt !== null).length);
  });

  it('compte les modèles sans fiche du catalogue', () => {
    const { models } = ModelsDataSchema.parse(JSON.parse(outputs!['src/data/models.json']!));
    const { counts } = JSON.parse(outputs!['src/data/catalog-meta.json']!) as { counts: { cards: number; backlog: number } };
    expect(models.length).toBe(counts.cards + counts.backlog);
    expect(models.filter((m) => m.cardStatus === undefined).length).toBe(counts.backlog);
  });

  it('projette statut et bugs des fiches dans l’Onglet 1', () => {
    const { models } = ModelsDataSchema.parse(JSON.parse(outputs!['src/data/models.json']!));
    const luna = models.find((m) => m.id === 'gpt-6-luna')!;
    expect(luna.cardStatus).toBeDefined();
    expect(models.flatMap((m) => m.harnessBugs ?? []).length).toBeGreaterThan(0);
  });

  it('conserve les modèles du backlog dans l’Onglet 1', () => {
    const ids = ModelsDataSchema.parse(JSON.parse(outputs!['src/data/models.json']!)).models.map((m) => m.id);
    const registry = RegistrySchema.parse(JSON.parse(outputs!['research/registry.json']!));
    expect(ids).toEqual(expect.arrayContaining(registry.models.filter((m) => m.tier === 'backlog').map((m) => m.id)));
  });
});

describe('compileCatalog — erreurs', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'takt-catalog-'));
    cpSync(join(ROOT, 'data'), join(root, 'data'), { recursive: true });
    cpSync(join(ROOT, 'research/registry.json'), join(root, 'research/registry.json'));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const opus = () => join(root, 'data/models/anthropic/claude-opus-5-5.json');

  it('est déterministe', () => {
    expect(compileCatalog(root).outputs).toEqual(compileCatalog(root).outputs);
  });

  it('projette prix API et vitesse à null quand absents de la fiche', () => {
    const card = JSON.parse(readFileSync(opus(), 'utf8')) as ModelCard;
    card.economics.apiInputPerM = null;
    card.economics.apiOutputPerM = null;
    card.economics.apiCacheReadPerM = null;
    card.economics.priceSourceUrl = null;
    card.economics.speedTokPerSec = null;
    writeFileSync(opus(), JSON.stringify(card));
    const { errors, outputs } = compileCatalog(root);
    expect(errors).toEqual([]);
    const meta = JSON.parse(outputs!['src/data/catalog-meta.json']!) as {
      cards: { id: string; apiInputPerM: number | null; apiOutputPerM: number | null; speedTokPerSec: number | null }[];
    };
    expect(meta.cards.find((c) => c.id === 'claude-opus-5-5')).toMatchObject({
      apiInputPerM: null,
      apiOutputPerM: null,
      speedTokPerSec: null,
    });
  });

  it('signale un doublon d’id et un fichier mal nommé', () => {
    cpSync(opus(), join(root, 'data/models/anthropic/copie.json'));
    const { errors, outputs } = compileCatalog(root);
    expect(outputs).toBeNull();
    expect(errors.join()).toContain('déjà défini');
    expect(errors.join()).toContain('doit être claude-opus-5-5.json');
  });

  it('signale une fiche hors registre et une fiche manquante', () => {
    renameSync(opus(), join(root, 'data/models/anthropic/autre.json'));
    writeFileSync(
      join(root, 'data/models/anthropic/autre.json'),
      readFileSync(join(root, 'data/models/anthropic/autre.json'), 'utf8').replace(
        '"id": "claude-opus-5-5"',
        '"id": "autre"',
      ),
    );
    const { errors } = compileCatalog(root);
    expect(errors.join()).toContain('absent de research/registry.json');
    expect(errors.join()).toContain('introuvable ou invalide pour claude-opus-5-5');
  });

  it('signale un JSON illisible sans masquer les autres erreurs', () => {
    writeFileSync(opus(), '{');
    writeFileSync(join(root, 'data/models/openai/gpt-6-luna.json'), '{}');
    const { errors } = compileCatalog(root);
    expect(errors.join()).toContain('JSON illisible');
    expect(errors.join()).toContain('gpt-6-luna.json');
  });
});

describe('règles de l’Onglet 1', () => {
  it('rejette un effort déconseillé dans les recommandations et une issueRef sans issue', () => {
    const root = mkdtempSync(join(tmpdir(), 'takt-catalog-'));
    try {
      cpSync(join(ROOT, 'data'), join(root, 'data'), { recursive: true });
      cpSync(join(ROOT, 'research/registry.json'), join(root, 'research/registry.json'));
      cpSync(join(ROOT, 'src/data/governance.json'), join(root, 'src/data/governance.json'));
      const file = join(root, 'data/models/anthropic/claude-opus-5-5.json');
      const card = JSON.parse(readFileSync(file, 'utf8')) as ModelCard;
      card.engine!.avoidEfforts = [{ effort: 'max', reason: 'x' }];
      card.recommendedEffortByRole.lead = 'high ou max';
      card.engine!.pitfalls[0]!.issueRef = 'claude-code#1';
      writeFileSync(file, JSON.stringify(card));
      const errors = compileCatalog(root).errors.join('\n');
      expect(errors).toContain('recommendedEffortByRole.lead cite « max »');
      expect(errors).toContain('« claude-code#1 » doit être une issue de harnessBugs');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('engine.costlyEfforts', () => {
  const fable = () =>
    JSON.parse(readFileSync(join(ROOT, 'data/models/anthropic/claude-fable-5-2.json'), 'utf8')) as ModelCard;

  it('refuse un effort ou un repli non supporté, ou un repli identique', () => {
    expect(ModelCardSchema.safeParse(fable()).success).toBe(true);
    for (const patch of [{ effort: 'none' }, { fallbackEffort: 'minimal' }, { fallbackEffort: 'max' }] as const) {
      const card = fable();
      Object.assign(card.engine!.costlyEfforts![0]!, patch);
      const result = ModelCardSchema.safeParse(card);
      expect(result.error?.issues.map((i) => i.path.join('.'))).toEqual(['engine.costlyEfforts']);
    }
  });
});
