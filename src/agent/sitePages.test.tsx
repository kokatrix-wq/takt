import { readFileSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { cardHref } from '../cardLink';
import skeletonCard from '../components/__fixtures__/skeleton-card.json';
import { DOCUMENTED_MODELS, loadCard } from '../data/cards';
import { MODEL_DOSSIERS, loadModelDossierMarkdown } from '../data/modelReportsLoader';
import { LOADED_REPORTS } from '../data/reportsLoader';
import { dossierHref, reportHref } from '../dossierLink';
import { formatStackButtonLabel } from '../components/catalog/format';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from '../engine/presets';
import { parseView } from '../navigation';
import { DEFAULT_TITLE, viewTitle } from '../pageTitle';
import type { ModelCard } from '../types/model-card.schema';
import { cardMarkdown, escapeMarkdown } from './cardMarkdown';
import { CATALOG_JSON_VERSION, buildCatalogJson } from './catalogJson';
import { renderPage } from './renderPage';
import { listSitePages } from './sitePages';

const ORIGIN = 'https://exemple.test';
const TEMPLATE = readFileSync('index.html', 'utf8');
const PAGES = listSitePages();
const pageAt = (path: string) => PAGES.find((p) => p.path === path)!;
const squash = (text: string) => text.replace(/\s+/g, ' ').trim();
const visible = (markdown: string) =>
  squash(cheerio.load(renderToStaticMarkup(<ReactMarkdown>{markdown}</ReactMarkdown>)).text());

const base = skeletonCard as unknown as ModelCard;
const card: ModelCard = {
  ...base,
  enrichment: 'enriched',
  roleScores: {
    ...base.roleScores!,
    lead: { score: 3, justification: 'J-lead.', confidence: 'high', borderlineWith: [4] },
    auditor: { score: 2, justification: 'J-auditor.', unmeasured: true },
  },
  harnessBugs: (['fixed', 'open'] as const).map((status, i) => ({
    id: `b${i}`, repo: 'acme/cli', issueNumber: i + 1, url: `https://github.com/acme/cli/issues/${i + 1}`,
    harness: 'claude', severity: 'high', status, symptom: `Symptôme ${status}.`, workaround: `Parade ${status}.`,
    lastCheckedAt: '2026-12-01',
  })),
};

describe('pages du site', () => {
  it('couvre chaque fiche, dossier et rapport, avec titre et description propres', () => {
    const paths = PAGES.map((p) => p.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(expect.arrayContaining([
      '/', '/orchestrateurs', '/notation', '/pieges', '/configurateur',
      ...DOCUMENTED_MODELS.map((m) => cardHref(m.id)),
      ...MODEL_DOSSIERS.map((d) => dossierHref(d.id)),
      ...LOADED_REPORTS.map((r) => reportHref(r.id)),
    ]));
    expect(new Set(PAGES.map((p) => p.title)).size).toBe(PAGES.length);
    expect(PAGES.filter((p) => !p.description).map((p) => p.path)).toEqual(['/']);
    for (const page of PAGES) expect(parseView(page.path)?.href).toBe(page.path);
  });

  it('garde le titre du site sur l’accueil et pour un id inconnu', () => {
    expect(TEMPLATE).toContain(`<title>${DEFAULT_TITLE}</title>`);
    for (const path of ['/', '/modeles/inconnu', '/dossiers/inconnu', '/rapports/inconnu']) {
      expect(viewTitle(parseView(path)!)).toBe(DEFAULT_TITLE);
    }
  });
});

describe('page HTML', () => {
  const dossier = MODEL_DOSSIERS[0]!;
  it.each(['/', '/orchestrateurs', '/notation', '/pieges', '/configurateur', cardHref(DOCUMENTED_MODELS[0]!.id), dossierHref(dossier.id), reportHref(LOADED_REPORTS[0]!.id)])(
    '%s : métadonnées propres et contenu dans #root',
    async (path) => {
      const page = pageAt(path);
      const $ = cheerio.load(await renderPage(TEMPLATE, page, ORIGIN));
      expect($('title').text()).toBe(page.title);
      expect($('link[rel="canonical"]').attr('href')).toBe(ORIGIN + path);
      expect($('meta[property="og:url"]').attr('content')).toBe(ORIGIN + path);
      for (const selector of ['meta[property="og:title"]', 'meta[name="twitter:title"]']) {
        expect($(selector).attr('content')).toBe(page.title);
      }
      if (page.description) {
        for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
          expect($(selector).attr('content')).toBe(page.description);
        }
      }
      expect($('#root h1')).toHaveLength(1);
      expect($('#root main h1').text().trim()).not.toBe('');
      expect($('#root header nav a[href="/configurateur"]')).toHaveLength(1);
      for (const href of ['/pieges', '/notation']) expect($(`#root main nav a[href="${href}"]`)).toHaveLength(1);
      expect($('#root main').text().length).toBeGreaterThan(200);
      expect($('#root main [role="status"]').text().includes('Chargement')).toBe(false);
      expect($('body > script[type="module"]')).toHaveLength(1);
      const internal = $('#root a[href^="/"]').toArray().map((a) => $(a).attr('href')!);
      for (const href of internal) expect(PAGES.some((p) => p.path === href), href).toBe(true);
    },
  );

  it('montre l’accueil comme le site : même en-tête, modèles du profil par défaut', async () => {
    const $ = cheerio.load(await renderPage(TEMPLATE, pageAt('/'), ORIGIN));
    const app = cheerio.load(renderToStaticMarkup(<App />));
    const links = (doc: cheerio.CheerioAPI) => doc('header a').toArray().map((a) => doc.html(a));
    expect(links($)).toEqual(links(app));
    expect($('#root > div').attr('class')).toContain(app('body > div').attr('class'));
    const stack = formatStackButtonLabel(CONFIG_PRESETS[0]!.shortLabel, DEFAULT_CONFIG.enabledModelIds.length);
    for (const doc of [$, app]) expect(doc('main').text()).toContain(stack);
  });

  it('reprend le texte du dossier et ses ancres natives', async () => {
    const $ = cheerio.load(await renderPage(TEMPLATE, pageAt(dossierHref(dossier.id)), ORIGIN));
    const heading = (await loadModelDossierMarkdown(dossier.id)).match(/^## ([\p{L}\d ]+)$/mu)?.[1];
    if (heading) expect($('main h2').toArray().map((h) => squash($(h).text()))).toContain(squash(heading));
    expect($('a[href^="#ancre="]')).toHaveLength(0);
    const target = $('.takt-cite-link').first().attr('href');
    if (target) expect($(`[id="${target.slice(1)}"]`)).toHaveLength(1);
  });

  it('se relance sur une page déjà remplie, et refuse un modèle sans balise attendue', async () => {
    const once = await renderPage(TEMPLATE, pageAt('/'), ORIGIN);
    expect(await renderPage(once, pageAt('/'), ORIGIN)).toBe(once);
    await expect(renderPage('<html></html>', pageAt('/'), ORIGIN)).rejects.toThrow(/balise attendue/);
  });
});

describe('fiche en Markdown', () => {
  it('échappe la syntaxe sans changer le texte lu', () => {
    for (const text of [
      '*gras* _souligné_ snake_case __init__', '<thinking> et a < b, >100K', '[lien](x) &amp; R&D', '# titre', '- tiret',
      '1. liste', '2.5 points', '~10 % à ~20 %, 5~6~7', '#12 | a\\b', '> citation', 'claude-opus* vers *x*',
    ]) {
      expect(visible(`- ${escapeMarkdown(text)}`), text).toBe(squash(text));
    }
    expect(escapeMarkdown('voir `a_b*c`')).toBe('voir `a_b*c`');
  });

  it('dit « Non mesuré » au lieu de la note, et place les bugs ouverts en tête', () => {
    const markdown = cardMarkdown(card, ORIGIN);
    expect(markdown).toContain('3/5 · Confiance forte · Limite avec 4');
    const auditor = markdown.split('\n').find((l) => l.includes('J-auditor.'))!;
    expect(auditor).toContain('Non mesuré · Exclu de la relecture');
    expect(auditor).not.toMatch(/\d\/5/);
    expect(markdown.indexOf('Symptôme open.')).toBeLessThan(markdown.indexOf('Symptôme fixed.'));
    expect(markdown).toContain(`](${ORIGIN}/modeles/${card.id})`);
  });

  it('reprend chaque texte de chaque fiche, sans rien perdre au rendu', async () => {
    // Codes traduits en libellés, dates mises en forme, et `costlyEfforts`, que la fiche du site n'affiche pas.
    const skip = new Set(['costlyEfforts', 'id', 'effort', 'defaultEffort', 'shortId', 'issueRef', 'category', 'harness', 'status', 'severity', 'type', 'kind', 'surface', 'taskFamily', 'origin', 'repo', 'enrichment', 'date', 'aliases', 'confidence', 'compatibleHarnesses', 'harnesses']);
    const texts = (value: unknown, key = ''): string[] => {
      if (skip.has(key) || /url$/i.test(key) || /(At|Date)$/.test(key)) return [];
      if (typeof value === 'string') return [value];
      if (value === null || typeof value !== 'object') return [];
      return Object.entries(value).flatMap(([k, v]) => texts(v, Array.isArray(value) ? key : k));
    };
    for (const model of DOCUMENTED_MODELS) {
      const real = await loadCard(model.id);
      const shown = visible(cardMarkdown(real)).replace(/`/g, '');
      const missing = texts(real).filter((text) => !shown.includes(squash(text).replace(/`/g, '')));
      expect(missing, model.id).toEqual([]);
    }
  });
});

describe('catalog.json', () => {
  it('ne sort jamais une note non mesurée ni un bug fermé', () => {
    const [model] = buildCatalogJson([card], ORIGIN).models;
    expect(model!.roles.auditor).toEqual({
      score: null, measured: false, confidence: null, borderlineWith: [],
      recommendedEffort: card.recommendedEffortByRole.auditor ?? null,
    });
    expect(model!.roles.lead).toMatchObject({ score: 3, measured: true, confidence: 'high', borderlineWith: [4] });
    expect(model!.openBugs!.map((b) => [b.ref, b.symptom, b.workaround])).toEqual([['acme/cli#2', 'Symptôme open.', 'Parade open.']]);
    expect(buildCatalogJson([base], ORIGIN).models[0]!.openBugs).toBeNull();
  });

  it('est un JSON complet : toutes les fiches, les 7 rôles et des adresses qui existent', async () => {
    const cards = await Promise.all(DOCUMENTED_MODELS.map((m) => loadCard(m.id)));
    const catalog = JSON.parse(JSON.stringify(buildCatalogJson(cards, ORIGIN))) as ReturnType<typeof buildCatalogJson>;
    expect(catalog.version).toBe(CATALOG_JSON_VERSION);
    expect(catalog.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(catalog.models.map((m) => m.id)).toEqual(DOCUMENTED_MODELS.map((m) => m.id));
    const known = new Set(PAGES.map((p) => ORIGIN + p.path));
    for (const model of catalog.models) {
      expect(Object.keys(model.roles)).toEqual(Object.keys(catalog.roles));
      expect(known.has(model.urls.page)).toBe(true);
      expect(model.urls.dossier === null || known.has(model.urls.dossier)).toBe(true);
      for (const role of Object.values(model.roles)) expect(role.score === null).toBe(!role.measured);
    }
  });
});
