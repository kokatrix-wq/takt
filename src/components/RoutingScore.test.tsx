import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { MODELS, governanceData } from '../data/ssot';
import { compileGuide, type CompiledGuideResult } from '../engine/compiler';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from '../engine/presets';
import { getEffectiveHarness } from '../engine/ranking';
import type { GeneratorConfig, HarnessId } from '../types/schema';
import { HARNESS_STYLES } from './harnessStyles';
import { RoutingScore } from './RoutingScore';
import { RoutingSummary } from './RoutingSummary';

// Catalogue figé : ces tests jugent l'affichage, pas les notes (voir compiler.test.ts).
vi.mock('../data/models.json', () => import('../test/models.frozen.json'));

const HARNESS_NAMES = new Map(governanceData.harnesses.map((h) => [h.id, h.name]));

function renderScore(compiled: CompiledGuideResult) {
  const html = renderToStaticMarkup(<RoutingScore compiled={compiled} />);
  return { html, $: cheerio.load(html) };
}

function makeConfig(patch: Partial<GeneratorConfig>): GeneratorConfig {
  return { ...DEFAULT_CONFIG, ...patch };
}

describe('RoutingScore — partition par harnais', () => {
  it('rend un vrai tableau fixe accessible (h3, caption, scope, région défilante clavier, colonne harnais collante, blocs pleine largeur)', () => {
    const compiled = compileGuide(DEFAULT_CONFIG);
    const { html, $ } = renderScore(compiled);

    const h3 = $('h3');
    expect(h3.length).toBe(1);
    const headingId = h3.attr('id');
    expect(headingId).toBeTruthy();

    const scrollRegion = $('[role="region"]');
    expect(scrollRegion.length).toBe(1);
    expect(scrollRegion.attr('tabindex')).toBe('0');
    expect(scrollRegion.attr('aria-labelledby')).toBe(headingId);
    expect(scrollRegion.attr('class')).toContain('overflow-x-auto');

    const table = $('table');
    expect(table.attr('class')).toContain('table-fixed');
    expect($('table colgroup col').length).toBe(1 + compiled.routing.length);
    expect($('table caption').text()).toContain(compiled.orchestrator.shortName);

    const colHeaders = $('thead th[scope="col"]');
    expect(colHeaders.length).toBe(1 + compiled.routing.length);
    expect(colHeaders.eq(0).text().trim()).toBe('Harnais');
    expect(colHeaders.eq(0).attr('class')).toContain('sticky');
    expect(colHeaders.eq(0).attr('class')).toContain('left-0');

    compiled.routing.forEach((row, idx) => {
      expect(colHeaders.eq(idx + 1).text()).toContain(row.familyLabel);
    });

    const rowHeaders = $('tbody th[scope="row"]');
    expect(rowHeaders.length).toBe(3);
    rowHeaders.each((_, el) => {
      const cls = $(el).attr('class') ?? '';
      expect(cls).toContain('sticky');
      expect(cls).toContain('left-0');
    });

    // Vérifie le placement de chaque modèle principal sur son harnais effectif et la pleine largeur du bloc
    const rowsByHarness = new Map<string, ReturnType<typeof $>>();
    $('tbody tr').each((_, tr) => {
      const name = $(tr).find('th[scope="row"]').text().trim();
      rowsByHarness.set(name, $(tr));
    });

    compiled.routing.forEach((row, colIdx) => {
      expect(row.primary).not.toBeNull();
      const primary = row.primary!;
      const eff = getEffectiveHarness(primary, compiled.orchestrator)!;
      const harnessName = HARNESS_NAMES.get(eff)!;
      const tr = rowsByHarness.get(harnessName);
      expect(tr).toBeDefined();

      const cell = tr!.find('td').eq(colIdx);
      expect(cell.text()).toContain(primary.id);
      expect(cell.html()).toContain('font-mono');
      expect(cell.html()).toContain(HARNESS_STYLES[primary.harness].dot);
      expect(cell.find('> div').attr('class')).toContain('w-full');
    });

    // Pas de vert, pas d'animation ni de transition
    expect(html).not.toMatch(/\b(bg|text|border)-action\b|\bscore-5\b|\bemerald\b|\bgreen\b/);
    expect(html).not.toMatch(/\btransition\b|\banimate-/);
  });

  it('gère le cas 1 seul harnais actif', () => {
    const compiled = compileGuide(
      makeConfig({
        enabledHarnesses: ['claude'],
        enabledModelIds: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
      }),
    );
    const { $ } = renderScore(compiled);

    const rows = $('tbody tr');
    expect(rows.length).toBe(1);
    expect(rows.eq(0).find('th[scope="row"]').text().trim()).toBe('Claude Code');

    compiled.routing.forEach((row, idx) => {
      expect(rows.eq(0).find('td').eq(idx).text()).toContain(row.primary!.id);
    });
  });

  it('gère le cas 10 harnais actifs et exécutables (tous les noms affichés)', () => {
    // OpenCode, multi-modèles, n'a aucun modèle natif : il n'a pas de ligne à lui.
    const withModels = governanceData.harnesses.filter((h) => MODELS.some((m) => m.harness === h.id));
    const allHarnesses: HarnessId[] = withModels.map((h) => h.id);
    const oneModelPerHarness = allHarnesses.map(
      (h) => MODELS.find((m) => m.harness === h)!.id,
    );
    const compiled = compileGuide(
      makeConfig({
        orchestratorId: 'orca',
        enabledHarnesses: allHarnesses,
        enabledModelIds: oneModelPerHarness,
      }),
    );
    const { $ } = renderScore(compiled);

    const rowHeaders = $('tbody th[scope="row"]');
    expect(rowHeaders.length).toBe(10);
    const renderedNames = rowHeaders.map((_, el) => $(el).text().trim()).get();
    expect(renderedNames).toEqual(withModels.map((h) => h.name));
  });

  it('place un modèle sur son harnais effectif différent du harnais natif et garde son point fournisseur et son identifiant long entier', () => {
    // Sur Conductor (comme sur Traycer), deepseek n'est pas supporté en natif :
    // deepseek-v4.1-flash-1214 s'exécute via claude.
    const compiled = compileGuide(
      makeConfig({
        orchestratorId: 'conductor',
        enabledHarnesses: ['deepseek'],
        enabledModelIds: ['deepseek-v4.1-flash-1214'],
        leadModelId: 'deepseek-v4.1-flash-1214',
      }),
    );
    const deepseek = MODELS.find((m) => m.id === 'deepseek-v4.1-flash-1214')!;
    expect(deepseek.harness).toBe('deepseek');
    expect(getEffectiveHarness(deepseek, compiled.orchestrator)).toBe('claude');

    const { html, $ } = renderScore(compiled);

    // Une seule ligne : le harnais effectif Claude Code (jamais DeepSeek Harness en ligne)
    const rowHeaders = $('tbody th[scope="row"]');
    expect(rowHeaders.length).toBe(1);
    expect(rowHeaders.eq(0).text().trim()).toBe('Claude Code');
    expect(rowHeaders.text()).not.toContain('DeepSeek Harness');

    // Le bloc est dans la ligne Claude Code avec le point couleur deepseek, une mention textuelle
    // native et des points de césure <wbr> après tiret sans altérer le texte copié
    const firstCell = $('tbody tr').eq(0).find('td').eq(0);
    const idNode = firstCell.find('.font-mono');
    expect(idNode.text()).toBe('deepseek-v4.1-flash-1214');
    expect(idNode.find('wbr').length).toBeGreaterThanOrEqual(3);
    expect(firstCell.text()).toContain('Natif : DeepSeek Harness');
    expect(firstCell.html()).toContain(HARNESS_STYLES.deepseek.dot);

    // Aucune troncature sur l'identifiant long
    expect(html).not.toMatch(/\btruncate\b|\btext-ellipsis\b|\bline-clamp-/);
  });

  it('signale une famille sans modèle directement dans sa colonne (partiel et total)', () => {
    // Cas A : une famille sans modèle alors que d'autres harnais sont actifs
    const base = compileGuide(DEFAULT_CONFIG);
    const partial: CompiledGuideResult = {
      ...base,
      routing: base.routing.map((row) =>
        row.familyId === 'joker'
          ? {
              ...row,
              primary: null,
              primaryEffort: '—',
              fallbacks: [],
              degraded: true,
              degradationNote: 'Aucun modèle actif',
            }
          : row,
      ),
    };
    const { $: $partial } = renderScore(partial);
    const jokerColIdx = partial.routing.findIndex((r) => r.familyId === 'joker');
    const jokerHeader = $partial('thead th[scope="col"]').eq(jokerColIdx + 1);
    expect(jokerHeader.text()).toContain('Joker Haute Capacité');
    expect(jokerHeader.text()).toContain('Aucun modèle');
    expect(jokerHeader.find('svg').length).toBeGreaterThan(0);

    // Les autres colonnes ne portent pas la mention « Aucun modèle »
    const buildersHeader = $partial('thead th[scope="col"]').eq(1);
    expect(buildersHeader.text()).not.toContain('Aucun modèle');

    // Cas B : aucun modèle routable (0 harnais exécutable)
    const empty = compileGuide(
      makeConfig({
        enabledHarnesses: [],
        enabledModelIds: [],
      }),
    );
    const { $: $empty } = renderScore(empty);
    expect($empty('tbody th[scope="row"]').text().trim()).toBe('Aucun harnais exécutable');
    empty.routing.forEach((_, idx) => {
      const th = $empty('thead th[scope="col"]').eq(idx + 1);
      expect(th.text()).toContain('Aucun modèle');
      expect(th.find('svg').length).toBeGreaterThan(0);
    });
  });

  it('affiche le Joker >250K dans la ligne de son harnais, sous la colonne Joker', () => {
    const compiled = compileGuide(CONFIG_PRESETS.find((p) => p.id === 'traycer-reference')!.config);
    const jokerIdx = compiled.routing.findIndex((r) => r.familyId === 'joker');
    const massive = compiled.routing[jokerIdx]!.massiveContext!.model;
    const { $ } = renderScore(compiled);
    const harnessName = HARNESS_NAMES.get(getEffectiveHarness(massive, compiled.orchestrator)!)!;
    const cell = $('tbody tr')
      .filter((_, el) => $(el).find('th[scope="row"]').text().trim() === harnessName)
      .first()
      .find('td')
      .eq(jokerIdx);
    expect(cell.text()).toContain(massive.id);
    expect(cell.text()).toContain('>250K');
  });

  it('Résumé : place le repli sous le modèle principal, avant le Joker >250K', () => {
    const { config } = CONFIG_PRESETS.find((p) => p.id === 'traycer-reference')!;
    const html = renderToStaticMarkup(
      <RoutingSummary compiled={compileGuide(config)} leadEffort={config.leadEffort} includeCrossReview />,
    );
    const $ = cheerio.load(html);
    const joker = $('li')
      .filter((_, el) => $(el).text().includes('Joker Haute Capacité'))
      .first()
      .text();
    expect(joker).toContain('Repli :');
    expect(joker.indexOf('Repli :')).toBeLessThan(joker.indexOf('Au-delà de 250K'));
  });

  it('signale une famille dégradée par une icône et une mention textuelle (pas seulement une couleur)', () => {
    const duoPreset = CONFIG_PRESETS.find((p) => p.id === 'duo-claude-codex')!;
    const compiled = compileGuide(duoPreset.config);
    const jokerIdx = compiled.routing.findIndex((r) => r.familyId === 'joker');
    const buildersIdx = compiled.routing.findIndex((r) => r.familyId === 'builders');
    expect(compiled.routing[jokerIdx]!.degraded).toBe(true);
    expect(compiled.routing[buildersIdx]!.degraded).toBe(false);

    const { $ } = renderScore(compiled);

    const jokerPrimary = compiled.routing[jokerIdx]!.primary!;
    const jokerHarness = HARNESS_NAMES.get(
      getEffectiveHarness(jokerPrimary, compiled.orchestrator)!,
    )!;
    const jokerRow = $('tbody tr')
      .filter((_, el) => $(el).find('th[scope="row"]').text().trim() === jokerHarness)
      .first();
    const jokerCell = jokerRow.find('td').eq(jokerIdx);

    expect(jokerCell.text()).toContain(jokerPrimary.id);
    expect(jokerCell.text()).toContain('Dégradé');
    expect(jokerCell.find('svg').length).toBeGreaterThan(0);

    const buildersPrimary = compiled.routing[buildersIdx]!.primary!;
    const buildersHarness = HARNESS_NAMES.get(
      getEffectiveHarness(buildersPrimary, compiled.orchestrator)!,
    )!;
    const buildersRow = $('tbody tr')
      .filter((_, el) => $(el).find('th[scope="row"]').text().trim() === buildersHarness)
      .first();
    const buildersCell = buildersRow.find('td').eq(buildersIdx);

    expect(buildersCell.text()).toContain(buildersPrimary.id);
    expect(buildersCell.text()).not.toContain('Dégradé');
  });

  it('est présente dans RoutingSummary juste après « Qui relit » et suit directement la configuration', () => {
    const compiledRef = compileGuide(DEFAULT_CONFIG);
    const htmlRef = renderToStaticMarkup(
      <RoutingSummary
        compiled={compiledRef}
        leadEffort={DEFAULT_CONFIG.leadEffort}
        includeCrossReview
      />,
    );

    const coordIdx = htmlRef.indexOf('Qui coordonne');
    const tasksIdx = htmlRef.indexOf('Quelle tâche va à quel modèle');
    const reviewIdx = htmlRef.indexOf('Qui relit');
    const scoreIdx = htmlRef.indexOf('Partition par harnais');
    const tableIdx = htmlRef.indexOf('<table', scoreIdx);

    expect(coordIdx).toBeGreaterThan(-1);
    expect(tasksIdx).toBeGreaterThan(coordIdx);
    expect(reviewIdx).toBeGreaterThan(tasksIdx);
    expect(scoreIdx).toBeGreaterThan(reviewIdx);
    expect(tableIdx).toBeGreaterThan(scoreIdx);

    // Changement de configuration -> mise à jour directe de la partition
    const duoPreset = CONFIG_PRESETS.find((p) => p.id === 'duo-claude-codex')!;
    const compiledDuo = compileGuide(duoPreset.config);
    const htmlDuo = renderToStaticMarkup(
      <RoutingSummary
        compiled={compiledDuo}
        leadEffort={duoPreset.config.leadEffort}
        includeCrossReview
      />,
    );
    const $ref = cheerio.load(htmlRef);
    const $duo = cheerio.load(htmlDuo);

    expect($ref('table tbody th[scope="row"]').length).toBe(3);
    expect($duo('table tbody th[scope="row"]').length).toBe(2);
    expect($duo('table tbody th[scope="row"]').text()).not.toContain('Antigravity');
  });
});
