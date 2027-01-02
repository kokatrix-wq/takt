import { readFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain ESM script, no type declarations
import * as changelogModule from '../../scripts/changelog.mjs';
import { renderPage } from '../agent/renderPage';
import { listSitePages, renderSitemapXml } from '../agent/sitePages';
import { ChangelogTab } from '../components/ChangelogTab';
import { currentDocument } from '../components/Header';
import { CHANGELOG_PAGE, modernAddress, parseView } from '../navigation';
import { viewTitle } from '../pageTitle';
import { ChangelogDataSchema, ChangelogLatestSchema, type ChangelogEntry } from '../types/changelog.schema';
import changelogRaw from './changelog.json';
import changelogLatestRaw from './changelog-latest.json';

interface NormalizedCard {
  id: string;
  name: string;
  status: string | null;
  scores: Record<string, string> | null;
  bugs: Map<string, { id: string; ref: string; status: string }> | null;
}

const { diffSnapshots, mergeEntries, normalizeBacklog, normalizeCard } = changelogModule as unknown as {
  normalizeCard: (raw: unknown) => NormalizedCard | null;
  normalizeBacklog: (raw: { id: string; name?: string }) => NormalizedCard;
  diffSnapshots: (
    beforeMap: Map<string, NormalizedCard>,
    afterMap: Map<string, NormalizedCard>,
    date: string,
    options?: { scaleThreshold?: number },
  ) => ChangelogEntry[];
  mergeEntries: (
    existing: ChangelogEntry[],
    incoming: ChangelogEntry[],
    namesById?: Map<string, string>,
    options?: { deduplicateAcrossDates?: boolean },
  ) => ChangelogEntry[];
};

type SynthRole = 'lead' | 'builders' | 'ui_systems' | 'surgeons' | 'data_scouts' | 'joker' | 'auditor';

function synthCard(
  id: string,
  name: string,
  {
    status = 'active',
    scores = { lead: 4, builders: 4, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 },
    unmeasured = [] as SynthRole[],
    bugs = [] as { id: string; repo: string; issueNumber: number; status: 'open' | 'mitigated' | 'fixed' }[],
  }: {
    status?: 'active' | 'watch_j7' | 'legacy';
    scores?: Record<SynthRole, number> | null;
    unmeasured?: SynthRole[];
    bugs?: { id: string; repo: string; issueNumber: number; status: 'open' | 'mitigated' | 'fixed' }[];
  } = {},
) {
  const roleScores = scores
    ? Object.fromEntries(
        Object.entries(scores).map(([role, score]) => [
          role,
          unmeasured.includes(role as SynthRole) ? { score, unmeasured: true } : { score },
        ]),
      )
    : null;
  return normalizeCard({ id, name, status, roleScores, harnessBugs: bugs })!;
}

const snap = (...cards: ReturnType<typeof synthCard>[]) => new Map(cards.map((c) => [c.id, c]));

describe('scripts/changelog.mjs — comparaison pure sur fiches synthétiques', () => {
  it('détecte un nouveau modèle sans générer 7 changements de notes, et ignore les squelettes incomplets', () => {
    const empty = snap();
    const skeleton = snap(synthCard('alpha-1', 'Alpha 1', { status: 'watch_j7', scores: null }));
    expect(diffSnapshots(empty, skeleton, '2026-12-25')).toEqual([]);

    const ready = snap(synthCard('alpha-1', 'Alpha 1', { status: 'watch_j7' }));
    expect(diffSnapshots(skeleton, ready, '2026-12-25')).toEqual([
      {
        date: '2026-12-25',
        type: 'new_model',
        model: 'alpha-1',
        role: null,
        before: null,
        after: 'watch_j7',
        summary: 'Alpha 1 ajouté au catalogue (suivi de lancement).',
      },
    ]);
  });

  it('ne prend pas une migration V1 -> V2 pour un nouveau modèle, un changement de statut ou un bug corrigé', () => {
    const v1 = normalizeCard({
      id: 'beta-1',
      scores: { lead: 4, builders: 4, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 },
    })!;
    const v2 = synthCard('beta-1', 'Beta 1', {
      status: 'active',
      scores: { lead: 4, builders: 5, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 },
      bugs: [{ id: 'cli-1', repo: 'acme/cli', issueNumber: 1, status: 'fixed' }],
    });
    expect(diffSnapshots(new Map([[v1.id, v1]]), snap(v2), '2026-12-25')).toEqual([
      {
        date: '2026-12-25',
        type: 'score',
        model: 'beta-1',
        role: 'builders',
        before: '4',
        after: '5',
        summary: 'Beta 1 — Bâtisseurs : 4/5 → 5/5.',
      },
    ]);
  });

  it('ne compte que les bugs passés à corrigé, les changements de statut et les notes (dont n.m.)', () => {
    const before = snap(
      synthCard('gamma-1', 'Gamma 1', {
        status: 'watch_j7',
        bugs: [
          { id: 'cli-10', repo: 'acme/cli', issueNumber: 10, status: 'open' },
          { id: 'cli-11', repo: 'acme/cli', issueNumber: 11, status: 'open' },
        ],
      }),
    );
    const after = snap(
      synthCard('gamma-1', 'Gamma 1', {
        status: 'active',
        unmeasured: ['auditor'],
        bugs: [
          { id: 'cli-10', repo: 'acme/cli', issueNumber: 10, status: 'fixed' },
          { id: 'cli-11', repo: 'acme/cli', issueNumber: 11, status: 'mitigated' },
          { id: 'cli-12', repo: 'acme/cli', issueNumber: 12, status: 'open' },
          { id: 'cli-13', repo: 'acme/cli', issueNumber: 13, status: 'fixed' },
        ],
      }),
    );
    const events = diffSnapshots(before, after, '2026-12-28');
    expect(events.map((e) => [e.type, e.before, e.after, e.summary])).toEqual([
      ['status', 'watch_j7', 'active', 'Gamma 1 — statut : suivi de lancement → actif.'],
      ['bug_fixed', 'open', 'fixed', 'Gamma 1 — bug corrigé : cli#10.'],
      ['score', '4', 'n.m.', 'Gamma 1 — Auditeurs : 4/5 → n.m.'],
    ]);
  });

  it('annonce un modèle sans fiche à son ajout, puis quand il reçoit sa fiche', () => {
    const draft = new Map([['delta-1', normalizeBacklog({ id: 'delta-1', name: 'Delta 1' })]]);
    const added = diffSnapshots(snap(), draft, '2027-01-02');
    expect(added.map((e) => [e.type, e.after, e.summary])).toEqual([
      ['new_model', 'backlog', 'Delta 1 ajouté au catalogue, pas encore documenté.'],
    ]);
    expect(diffSnapshots(draft, draft, '2027-01-03')).toEqual([]);

    const documented = diffSnapshots(draft, snap(synthCard('delta-1', 'Delta 1')), '2027-02-15');
    expect(documented.map((e) => e.summary)).toEqual(['Delta 1 ajouté au catalogue.']);
    const merged = mergeEntries(added, documented, new Map(), { deduplicateAcrossDates: true });
    expect(merged.map((e) => e.date)).toEqual(['2027-02-15', '2027-01-02']);
    expect(mergeEntries(merged, documented, new Map(), { deduplicateAcrossDates: true })).toEqual(merged);
  });

  it('regroupe un changement d’échelle au-delà du seuil en une seule entrée', () => {
    const before = snap(synthCard('m1', 'M1'), synthCard('m2', 'M2'));
    const after = snap(
      synthCard('m1', 'M1', { scores: { lead: 5, builders: 5, ui_systems: 5, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
      synthCard('m2', 'M2', { scores: { lead: 3, builders: 3, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
    );
    expect(diffSnapshots(before, after, '2026-12-27', { scaleThreshold: 5 })).toEqual([
      {
        date: '2026-12-27',
        type: 'scale',
        model: null,
        role: null,
        before: null,
        after: null,
        summary: 'Nouvelle échelle de notation : 5 notes mises à jour sur 2 modèles.',
      },
    ]);
  });

  it('réduit les allers-retours du même jour et reste idempotent', () => {
    const s1 = snap(synthCard('m1', 'Modèle 1', { status: 'active' }));
    const s2 = snap(
      synthCard('m1', 'Modèle 1', {
        status: 'legacy',
        scores: { lead: 3, builders: 5, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 },
      }),
    );
    const s3 = snap(
      synthCard('m1', 'Modèle 1', {
        status: 'active',
        scores: { lead: 2, builders: 4, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 },
      }),
    );
    const step1 = diffSnapshots(s1, s2, '2026-12-25');
    const step2 = diffSnapshots(s2, s3, '2026-12-25');
    const merged = mergeEntries(step1, step2);
    // status active->legacy->active annulé ; builders 4->5->4 annulé ; lead 4->3->2 réduit à 4->2.
    expect(merged).toEqual([
      {
        date: '2026-12-25',
        type: 'score',
        model: 'm1',
        role: 'lead',
        before: '4',
        after: '2',
        summary: 'Modèle 1 — Lead : 4/5 → 2/5.',
      },
    ]);
    // Relancé à l'identique : aucun ajout.
    expect(mergeEntries(merged, merged)).toEqual(merged);
  });

  it('absorbe les notes antérieures du même jour qu’une nouvelle échelle et les retouches du jour d’ajout', () => {
    const base = snap(synthCard('m1', 'M1'), synthCard('m2', 'M2'));
    const early = snap(
      synthCard('m1', 'M1', { scores: { lead: 3, builders: 4, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
      synthCard('m2', 'M2'),
    );
    const scaled = snap(
      synthCard('m1', 'M1', { scores: { lead: 2, builders: 3, ui_systems: 2, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
      synthCard('m2', 'M2', { scores: { lead: 3, builders: 3, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
    );
    const afterScale = snap(
      synthCard('m1', 'M1', { scores: { lead: 2, builders: 3, ui_systems: 2, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
      synthCard('m2', 'M2', { scores: { lead: 5, builders: 3, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
    );

    let entries = diffSnapshots(base, early, '2026-12-27');
    entries = mergeEntries(entries, diffSnapshots(early, scaled, '2026-12-27', { scaleThreshold: 5 }));
    entries = mergeEntries(entries, diffSnapshots(scaled, afterScale, '2026-12-27'));
    expect(entries.map((e) => [e.type, e.model, e.before, e.after])).toEqual([
      ['scale', null, null, null],
      ['score', 'm2', '3', '5'],
    ]);

    // Modèle ajouté puis retouché le même jour : la retouche est absorbée par l'ajout.
    const added = snap(synthCard('m1', 'M1'), synthCard('m3', 'M3'));
    const tweaked = snap(
      synthCard('m1', 'M1'),
      synthCard('m3', 'M3', { scores: { lead: 5, builders: 4, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
    );
    const dayAdd = mergeEntries(
      diffSnapshots(snap(synthCard('m1', 'M1')), added, '2026-12-25'),
      diffSnapshots(added, tweaked, '2026-12-25'),
    );
    expect(dayAdd.map((e) => [e.type, e.model])).toEqual([['new_model', 'm3']]);
  });

  it('ignore un mouvement déjà connu lors d’une relance un autre jour (mode dossier de travail)', () => {
    const before = snap(
      synthCard('m1', 'M1', {
        status: 'watch_j7',
        bugs: [{ id: 'cli-1', repo: 'acme/cli', issueNumber: 1, status: 'open' }],
      }),
    );
    const after = snap(
      synthCard('m1', 'M1', {
        status: 'active',
        scores: { lead: 5, builders: 4, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 },
        bugs: [{ id: 'cli-1', repo: 'acme/cli', issueNumber: 1, status: 'fixed' }],
      }),
      synthCard('m2', 'M2', { status: 'active' }),
    );
    const day1 = mergeEntries([], [
      {
        date: '2026-12-27',
        type: 'scale',
        model: null,
        role: null,
        before: null,
        after: null,
        summary: 'Nouvelle échelle de notation : 20 notes mises à jour sur 5 modèles.',
      },
      ...diffSnapshots(before, after, '2026-12-28'),
    ]);
    const day2Same = [
      ...diffSnapshots(before, after, '2026-12-29'),
      {
        date: '2026-12-29',
        type: 'scale' as const,
        model: null,
        role: null,
        before: null,
        after: null,
        summary: 'Nouvelle échelle de notation : 20 notes mises à jour sur 5 modèles.',
      },
    ];
    expect(mergeEntries(day1, day2Same, new Map(), { deduplicateAcrossDates: true })).toEqual(day1);

    // Un nouveau mouvement réel le lendemain est bien ajouté.
    const day2Real = diffSnapshots(
      after,
      snap(
        synthCard('m1', 'M1', {
          status: 'active',
          scores: { lead: 3, builders: 4, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 },
          bugs: [{ id: 'cli-1', repo: 'acme/cli', issueNumber: 1, status: 'fixed' }],
        }),
        synthCard('m2', 'M2', { status: 'active' }),
      ),
      '2026-12-29',
    );
    const withNew = mergeEntries(day1, day2Real, new Map(), { deduplicateAcrossDates: true });
    expect(withNew).toHaveLength(day1.length + 1);
    expect(withNew[0]).toMatchObject({ date: '2026-12-29', type: 'score', model: 'm1', role: 'lead', before: '5', after: '3' });
  });

  it('ne bloque pas une note postérieure à un changement d’échelle à cause d’une ancienne note identique', () => {
    const pre4 = snap(synthCard('m1', 'M1'));
    const pre3 = snap(
      synthCard('m1', 'M1', { scores: { lead: 4, builders: 3, ui_systems: 3, surgeons: 4, data_scouts: 3, joker: 3, auditor: 4 } }),
    );
    const history = mergeEntries([], [
      ...diffSnapshots(pre4, pre3, '2026-12-25'),
      {
        date: '2026-12-27',
        type: 'scale',
        model: null,
        role: null,
        before: null,
        after: null,
        summary: 'Nouvelle échelle de notation : 63 notes mises à jour sur 20 modèles.',
      },
    ]);

    // Nouvelle baisse 4 -> 3 après le changement d'échelle : doit être ajoutée.
    const postMove = diffSnapshots(pre4, pre3, '2026-12-31');
    const afterAdd = mergeEntries(history, postMove, new Map(), { deduplicateAcrossDates: true });
    expect(afterAdd).toHaveLength(history.length + 1);
    expect(afterAdd[0]).toMatchObject({
      date: '2026-12-31',
      type: 'score',
      model: 'm1',
      role: 'builders',
      before: '4',
      after: '3',
    });

    // Relancement suivant (même jour ou lendemain) : rien n'est ajouté.
    expect(mergeEntries(afterAdd, postMove, new Map(), { deduplicateAcrossDates: true })).toEqual(afterAdd);
    const nextDayRepeat = diffSnapshots(pre4, pre3, '2027-01-01');
    expect(mergeEntries(afterAdd, nextDayRepeat, new Map(), { deduplicateAcrossDates: true })).toEqual(afterAdd);
  });
});

describe('données versionnées et page /nouveautes', () => {
  it('valide changelog.json et sa synchronisation avec changelog-latest.json', () => {
    const data = ChangelogDataSchema.parse(changelogRaw);
    const latest = ChangelogLatestSchema.parse(changelogLatestRaw);
    expect(data.entries.length).toBeGreaterThan(0);
    expect(latest).toEqual({
      updatedAt: data.updatedAt,
      totalCount: data.entries.length,
      latest: data.entries[0] ?? null,
    });
  });

  it('route, titre, sitemap et prérendu de /nouveautes', async () => {
    expect(parseView(CHANGELOG_PAGE)?.href).toBe(CHANGELOG_PAGE);
    expect(modernAddress('/#section=nouveautes')).toBe(CHANGELOG_PAGE);
    expect(viewTitle(parseView(CHANGELOG_PAGE)!)).toContain('Nouveautés');
    expect(currentDocument(parseView(CHANGELOG_PAGE)!, [], [])).toEqual({
      label: 'Nouveautés',
      date: changelogLatestRaw.updatedAt,
    });

    const pages = listSitePages();
    const page = pages.find((p) => p.path === CHANGELOG_PAGE)!;
    expect(page).toBeDefined();
    expect(renderSitemapXml('https://exemple.test')).toContain('https://exemple.test/nouveautes');

    const template = readFileSync('index.html', 'utf8');
    const $ = cheerio.load(await renderPage(template, page, 'https://exemple.test'));
    expect($('#root h1')).toHaveLength(1);
    expect($('#root main h1').text()).toContain('Nouveautés');
    expect($('#root main').text().length).toBeGreaterThan(200);
  });

  it('rend la page Nouveautés sur données synthétiques, marque les notes d’ancienne échelle et gère la liste vide', () => {
    const sample: ChangelogEntry[] = [
      {
        date: '2026-12-28',
        type: 'status',
        model: 'claude-opus-5-6',
        role: null,
        before: 'watch_j7',
        after: 'active',
        summary: 'Claude Opus 5.6 — statut : suivi de lancement → actif.',
      },
      {
        date: '2026-12-27',
        type: 'scale',
        model: null,
        role: null,
        before: null,
        after: null,
        summary: 'Nouvelle échelle de notation : 63 notes mises à jour sur 20 modèles.',
      },
      {
        date: '2026-12-27',
        type: 'score',
        model: 'claude-opus-5-6',
        role: 'lead',
        before: '4',
        after: '5',
        summary: 'Claude Opus 5.6 — Lead : 4/5 → 5/5.',
      },
      {
        date: '2026-12-26',
        type: 'score',
        model: 'grok-4.7',
        role: 'lead',
        before: '2',
        after: '1',
        summary: 'Grok 4.7 — Lead : 2/5 → 1/5.',
      },
      {
        date: '2026-12-25',
        type: 'new_model',
        model: 'claude-opus-5-6',
        role: null,
        before: null,
        after: 'watch_j7',
        summary: 'Claude Opus 5.6 ajouté au catalogue (suivi de lancement).',
      },
    ];
    const html = renderToStaticMarkup(<ChangelogTab entries={sample} />);
    const $ = cheerio.load(html);
    expect(html).toContain('Claude Opus 5.6 — statut : suivi de lancement → actif.');
    expect(html).toContain('href="/modeles/claude-opus-5-6"');
    expect(html).toContain('href="/notation"');
    const items = $('main, section li').toArray().map((el) => $(el).text());
    expect(items.find((t) => t.includes('Grok 4.7'))).toContain('ancienne échelle');
    expect(items.find((t) => t.includes('Lead : 4/5 → 5/5'))).not.toContain('ancienne échelle');
    expect(items.find((t) => t.includes('ajouté au catalogue'))).not.toContain('ancienne échelle');
    expect(renderToStaticMarkup(<ChangelogTab entries={[]} />)).toContain('Aucun mouvement pour ce filtre.');
  });
});
