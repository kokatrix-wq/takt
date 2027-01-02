import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App, readInitialHashState } from '../App';
import { CARD_TABS, cardHref, parseCardTab } from '../cardLink';
import { BACKLOG_MODELS, CATALOG_COUNTS, DOCUMENTED_MODELS, getCardMeta, loadCard, type CardMeta } from '../data/cards';
import { ORCHESTRATORS } from '../data/ssot';
import { DEFAULT_CONFIG } from '../engine/presets';
import { encodeConfigToHash } from '../engine/urlState';
import { parseView } from '../navigation';
import { CARD_TO_ENGINE_HARNESS, ModelCardSchema } from '../types/model-card.schema';
import skeletonCard from './__fixtures__/skeleton-card.json';
import { cardTabId } from './card/CardTabs';
import { CARD_HARNESS } from './card/labels';
import { ModelCardBody } from './card/ModelCardBody';
import { BacklogSection } from './catalog/BacklogSection';
import { CatalogFilterBar } from './catalog/CatalogFilterBar';
import {
  NO_FILTERS,
  countAdvancedFilters,
  countPanelFilters,
  defaultSortDir,
  filterModels,
  sortModels,
} from './catalog/filters';
import {
  UNDOCUMENTED,
  formatApiPrice,
  formatDate,
  formatSpeed,
  formatStackButtonLabel,
  formatUsd,
} from './catalog/format';
import { StatusBadge } from './catalog/ModelBadges';
import { ModelCardsView } from './catalog/ModelCardsView';
import { ModelTableView } from './catalog/ModelTableView';
import { CAPABILITY_BADGES, computeQuickComparePresets } from './catalog/roles';
import { HARNESS_STYLES } from './harnessStyles';
import { ModelsCatalogTab } from './ModelsCatalogTab';
import type { ModelSpec } from '../types/schema';
import { OrchestratorsTab } from './OrchestratorsTab';
import { tabKeyDown } from './tabKeyDown';

// Catalogue figé : ces tests jugent le code, pas les notes (voir compiler.test.ts).
vi.mock('../data/models.json', () => import('../test/models.frozen.json'));

afterEach(() => vi.unstubAllGlobals());

const ids = (models: { id: string }[]) => models.map((m) => m.id);
const escapeHtml = (text: string) => renderToStaticMarkup(<>{text}</>);
function renderAppAt(address: string) {
  vi.stubGlobal('window', { location: new URL(address, 'https://takt.test') });
  return renderToStaticMarkup(<App />);
}

describe('filtres du catalogue', () => {
  const undocumented = DOCUMENTED_MODELS.filter((m) => m.reliableContextK === null);

  it('filtre par chaque option du sélecteur Contexte sans inventer de valeur zéro', () => {
    const all = filterModels(DOCUMENTED_MODELS, { ...NO_FILTERS, context: 'all' });
    expect(all).toHaveLength(DOCUMENTED_MODELS.length);

    const documented = filterModels(DOCUMENTED_MODELS, { ...NO_FILTERS, context: 'reliable-documented' });
    expect(documented.length).toBeGreaterThan(0);
    expect(documented.length).toBeLessThan(DOCUMENTED_MODELS.length);
    expect(documented.every((m) => m.reliableContextK !== null)).toBe(true);
    expect(ids(documented)).toEqual(ids(DOCUMENTED_MODELS.filter((m) => m.reliableContextK !== null)));

    const noCliff = filterModels(DOCUMENTED_MODELS, { ...NO_FILTERS, context: 'no-pricing-cliff' });
    expect(noCliff.length).toBeGreaterThan(0);
    expect(noCliff.length).toBeLessThan(DOCUMENTED_MODELS.length);
    expect(noCliff.every((m) => m.pricingCliffK === null)).toBe(true);
    expect(ids(noCliff)).toEqual(ids(DOCUMENTED_MODELS.filter((m) => m.pricingCliffK === null)));

    const announced1M = filterModels(DOCUMENTED_MODELS, { ...NO_FILTERS, context: 'announced-1m-plus' });
    expect(announced1M.length).toBeGreaterThan(0);
    expect(announced1M.every((m) => m.announcedContextK >= 1000)).toBe(true);
    expect(ids(announced1M)).toEqual(ids(DOCUMENTED_MODELS.filter((m) => m.announcedContextK >= 1000)));
  });

  it('affiche les quatre options exactes du sélecteur « Contexte » dans la barre de filtres', () => {
    const html = renderToStaticMarkup(
      <CatalogFilterBar
        filters={NO_FILTERS}
        onChange={() => undefined}
        onReset={null}
        resultText="20/20 modèles"
        panelOpen
        onTogglePanel={() => undefined}
        panelIds={['p1', 'p2']}
      />,
    );
    expect(html).toContain('>Contexte</span>');
    expect(html).not.toContain('Contexte fiable min.');
    expect(html).toContain('<option value="all" selected="">Tous</option>');
    expect(html).toContain('<option value="reliable-documented">Seuil fiable documenté</option>');
    expect(html).toContain('<option value="no-pricing-cliff">Aucun palier de prix connu</option>');
    expect(html).toContain('<option value="announced-1m-plus">Annoncé ≥ 1M</option>');
  });

  it('trie par contexte fiable en gardant les seuils non documentés à la fin dans les deux sens', () => {
    for (const dir of ['desc', 'asc'] as const) {
      const sorted = sortModels(DOCUMENTED_MODELS, 'reliableContext', dir);
      expect(sorted.slice(-undocumented.length).every((m) => m.reliableContextK === null)).toBe(true);
      const known = sorted.slice(0, -undocumented.length).map((m) => m.reliableContextK!);
      expect(known).toEqual([...known].sort((a, b) => (dir === 'desc' ? b - a : a - b)));
    }
  });

  it('combine fournisseur, harnais compatible, famille, statut et bugs ouverts', () => {
    const matches = filterModels(DOCUMENTED_MODELS, {
      ...NO_FILTERS,
      provider: 'Anthropic',
      harness: 'copilot',
      status: 'watch',
      role: 'builders',
      openBugs: 'with',
    });
    expect(matches.length).toBeGreaterThan(0);
    for (const m of matches) {
      expect(m.provider).toBe('Anthropic');
      expect(m.compatibleHarnesses).toContain('copilot');
      expect(getCardMeta(m.id)!.reviewedAt).toBeNull();
      expect(m.scores.builders).toBeGreaterThanOrEqual(4);
      expect(getCardMeta(m.id)!.openBugs).toBeGreaterThan(0);
    }
    const without = filterModels(DOCUMENTED_MODELS, { ...NO_FILTERS, openBugs: 'without' });
    expect(without.every((m) => getCardMeta(m.id)!.openBugs === 0)).toBe(true);
  });

  it('sépare les modèles revus des modèles en observation, avec un badge chacun', () => {
    const reviewed = filterModels(DOCUMENTED_MODELS, { ...NO_FILTERS, status: 'reviewed' });
    const watch = filterModels(DOCUMENTED_MODELS, { ...NO_FILTERS, status: 'watch' });
    expect(ids([...reviewed, ...watch]).sort()).toEqual(ids([...DOCUMENTED_MODELS]).sort());

    const meta = getCardMeta(DOCUMENTED_MODELS[0]!.id)!;
    const badge = (over: Partial<CardMeta>) =>
      renderToStaticMarkup(<StatusBadge meta={{ ...meta, status: 'active', ...over }} />);
    expect(badge({ reviewedAt: '2026-12-26' })).toContain('Revue croisée');
    expect(badge({ reviewedAt: '2026-12-26' })).not.toContain('En observation');
    expect(badge({ reviewedAt: null })).toContain('En observation');
    expect(badge({ reviewedAt: null, observation: 'Pas encore public' })).toContain('title="Pas encore public"');
    // Le suivi J+7 du radar ne masque pas une revue déjà faite.
    expect(badge({ reviewedAt: '2026-12-26', status: 'watch_j7' })).toContain('Revue croisée');
    expect(badge({ reviewedAt: null, status: 'legacy' })).toContain('Ancienne génération');
  });

  it('compte les filtres que le panneau replié cache, sans la recherche', () => {
    expect(countPanelFilters(NO_FILTERS)).toBe(0);
    expect(countPanelFilters({ ...NO_FILTERS, search: 'opus' })).toBe(0);
    expect(
      countPanelFilters({
        ...NO_FILTERS,
        provider: 'Google',
        context: 'reliable-documented',
        capabilities: [CAPABILITY_BADGES[0]!.key, CAPABILITY_BADGES[1]!.key],
      }),
    ).toBe(4);
  });

  it('compte uniquement les filtres avancés et les signale quand le panneau est replié', () => {
    expect(countAdvancedFilters(NO_FILTERS)).toBe(0);
    expect(countAdvancedFilters({ ...NO_FILTERS, search: 'a', role: 'lead', provider: 'Anthropic', harness: 'claude' })).toBe(0);

    const withAdvanced = {
      ...NO_FILTERS,
      provider: 'Anthropic',
      status: 'reviewed' as const,
      context: 'reliable-documented' as const,
      openBugs: 'without' as const,
      effort: 'high' as const,
      capabilities: [CAPABILITY_BADGES[0]!.key],
    };
    expect(countAdvancedFilters(withAdvanced)).toBe(5);

    const html = renderToStaticMarkup(
      <CatalogFilterBar
        filters={withAdvanced}
        onChange={() => undefined}
        onReset={() => undefined}
        resultText="1/20 modèles"
        panelOpen={false}
        onTogglePanel={() => undefined}
        panelIds={['p1', 'p2']}
      />,
    );
    const $ = cheerio.load(html);
    expect(html).toContain('Filtres avancés (5)');
    const activeSummary = $('[role="group"][aria-label="Filtres avancés actifs"]').text();
    expect(activeSummary).toContain('Statut : Revue croisée');
    expect(activeSummary).toContain(CAPABILITY_BADGES[0]!.label);
    const toggles = $('button[aria-expanded]').toArray();
    expect(toggles).toHaveLength(2);
    expect($(toggles.find((el) => $(el).text().startsWith('Filtres avancés'))).attr('class')).toContain('hidden');
    expect($(toggles.find((el) => $(el).text().startsWith('Filtres avancés'))).attr('class')).toContain('md:inline-flex');
    expect($(toggles.find((el) => $(el).text().startsWith('Filtres ('))).attr('class')).toContain('md:hidden');
  });

  it('trie par prix API (entrée) et par vitesse en gardant les valeurs inconnues à la fin', () => {
    expect(defaultSortDir('apiInput')).toBe('asc');
    expect(defaultSortDir('speed')).toBe('desc');
    expect(defaultSortDir('reliableContext')).toBe('desc');
    expect(defaultSortDir('lead')).toBe('desc');

    const base = DOCUMENTED_MODELS[0]!;
    const mk = (id: string): ModelSpec => ({ ...base, id, shortId: id });
    const sample = [mk('m-cher'), mk('m-null'), mk('m-gratuit'), mk('m-moyen-b'), mk('m-moyen-a'), mk('m-absent')];
    const meta = new Map<string, { apiInputPerM: number | null; speedTokPerSec: number | null }>([
      ['m-cher', { apiInputPerM: 8, speedTokPerSec: 40 }],
      ['m-null', { apiInputPerM: null, speedTokPerSec: null }],
      ['m-gratuit', { apiInputPerM: 0, speedTokPerSec: 210 }],
      ['m-moyen-b', { apiInputPerM: 2, speedTokPerSec: 120 }],
      ['m-moyen-a', { apiInputPerM: 2, speedTokPerSec: 120 }],
    ]);
    const lookup = (id: string) => meta.get(id);

    expect(ids(sortModels(sample, 'apiInput', 'asc', lookup))).toEqual(['m-gratuit', 'm-moyen-a', 'm-moyen-b', 'm-cher', 'm-null', 'm-absent']);
    expect(ids(sortModels(sample, 'apiInput', 'desc', lookup))).toEqual(['m-cher', 'm-moyen-a', 'm-moyen-b', 'm-gratuit', 'm-null', 'm-absent']);
    expect(ids(sortModels(sample, 'speed', 'desc', lookup))).toEqual(['m-gratuit', 'm-moyen-a', 'm-moyen-b', 'm-cher', 'm-null', 'm-absent']);
    expect(ids(sortModels(sample, 'speed', 'asc', lookup))).toEqual(['m-cher', 'm-moyen-a', 'm-moyen-b', 'm-gratuit', 'm-null', 'm-absent']);
  });

  it('calcule les duels Lead et UI & Systèmes sur données synthétiques sans legacy, sans n.m. ni doublons', () => {
    const base = DOCUMENTED_MODELS[0]!;
    const mk = (id: string, provider: string, lead: number, ui: number, extra: Partial<ModelSpec> = {}): ModelSpec => ({
      ...base,
      id,
      shortId: id,
      provider,
      status: 'recommended',
      inReferencePreset: false,
      cardStatus: 'active',
      scores: { ...base.scores, lead, ui_systems: ui },
      scoreFlags: undefined,
      capabilities: { ...base.capabilities, uiGreenfield: false },
      ...extra,
    });
    const names: Record<string, string> = {
      'alpha-1': 'Alpha One', 'alpha-2': 'Alpha Two', 'beta-1': 'Beta Prime',
      'gamma-1': 'Gamma Core', 'delta-1': 'Delta UI', 'old-1': 'Old King', 'unm-1': 'Unmeasured Star',
    };
    const pool = [
      mk('old-1', 'LegacyCorp', 5, 5, { cardStatus: 'legacy' }),
      mk('unm-1', 'MysteryCorp', 5, 5, { scoreFlags: { lead: { unmeasured: true }, ui_systems: { unmeasured: true } } }),
      mk('alpha-1', 'Alpha', 5, 3), mk('alpha-2', 'Alpha', 5, 5),
      mk('beta-1', 'Beta', 4, 4), mk('gamma-1', 'Gamma', 3, 2), mk('delta-1', 'Delta', 2, 5),
    ];

    expect(computeQuickComparePresets(pool, (m) => names[m.id] ?? m.id)).toEqual([
      { label: 'Duel Lead (Alpha One vs Beta Prime vs Gamma Core)', ids: ['alpha-1', 'beta-1', 'gamma-1'] },
      { label: 'Duel UI & Systèmes (Alpha Two vs Delta UI vs Beta Prime)', ids: ['alpha-2', 'delta-1', 'beta-1'] },
    ]);
    // Même trio gagnant (dans un autre ordre) -> doublon supprimé ; 1 seul fournisseur -> aucun duel.
    expect(computeQuickComparePresets([mk('alpha-1', 'Alpha', 5, 3), mk('beta-1', 'Beta', 4, 5), mk('gamma-1', 'Gamma', 3, 4)])).toHaveLength(1);
    expect(computeQuickComparePresets([mk('alpha-1', 'Alpha', 5, 5), mk('alpha-2', 'Alpha', 4, 4)])).toEqual([]);
  });

  it('affiche le profil actif ou « Ma pile » avec infobulle et affiche prix API et vitesse', () => {
    expect(formatStackButtonLabel('Référence Traycer', 11)).toBe('Pile : Référence Traycer (11)');
    expect(formatStackButtonLabel(null, 4)).toBe('Ma pile (4)');
    expect(formatApiPrice(1.5, 7.5)).toBe('1,5 $ / 7,5 $ par M');
    expect(formatApiPrice(1.5, 7.5, true)).toBe('1,5 $ / 7,5 $');
    expect(formatApiPrice(null, null)).toBe(UNDOCUMENTED);
    expect(formatSpeed(107.6)).toBe('107,6 tokens/s');
    expect(formatSpeed(107.6, true)).toBe('107,6 tok/s');
    expect(formatSpeed(null)).toBe(UNDOCUMENTED);

    const homeHtml = renderAppAt('');
    expect(homeHtml).toContain('Pile : Référence Traycer (11)');
    expect(homeHtml).toContain('profil « Référence Traycer »');
    expect(homeHtml).toContain('Configurateur .md');

    const customHtml = renderToStaticMarkup(
      <ModelsCatalogTab enabledModelIds={[DOCUMENTED_MODELS[0]!.id, DOCUMENTED_MODELS[1]!.id]} activePresetLabel={null} onToggleModelInConfig={() => undefined} />,
    );
    expect(customHtml).toContain('Ma pile (2)');
    expect(customHtml).toContain('Sélection personnalisée');
    expect(customHtml).toContain('Tri : prix API (entrée)');
    expect(customHtml).toContain('Tri : vitesse');

    const tableHtml = renderToStaticMarkup(
      <ModelTableView
        models={DOCUMENTED_MODELS.slice(0, 2)} highlightedRole={null} sortKey="apiInput" sortDir="asc"
        onSort={() => undefined} enabledSet={new Set()} onToggleModelInConfig={() => undefined}
        compareIds={[]} onToggleCompare={() => undefined}
      />,
    );
    expect(tableHtml).toContain('Prix API');
    expect(tableHtml).toContain('Vitesse');
    expect(tableHtml).toContain('aria-sort="ascending"');
  });

  it('cherche sans tenir compte des accents ni de l’ordre des mots, jusqu’aux issues', () => {
    const search = (text: string) => ids(filterModels(DOCUMENTED_MODELS, { ...NO_FILTERS, search: text }));
    expect(search('ASTRA gpt')).toContain('gpt-6.3-astra');
    expect(search('antigravity-cli#2010')).toContain('gemini-4-hydrogen');
    expect(search('dépôt')).toEqual(search('depot'));
    expect(search('zzz-introuvable')).toEqual([]);
  });
});

describe('fiches', () => {
  it('ouvre uniquement l’Essentiel par défaut et relie chaque onglet à sa rubrique', async () => {
    const card = await loadCard('grok-4.7');
    const $ = cheerio.load(renderToStaticMarkup(<ModelCardBody card={card} />));
    expect($('[role=tab]')).toHaveLength(7);
    expect($('[role=tab][tabindex="0"]').text()).toBe('Essentiel');
    expect($('[role=tabpanel]:not([hidden])')).toHaveLength(1);
    expect($('#card-panel-essentiel').text()).toContain(card.engine!.rationale);
    expect($('#card-panel-essentiel li').length).toBeGreaterThanOrEqual(7);
    expect($('#card-panel-essentiel').text()).toContain(card.economics.realCostPerTask!.value);
    expect($('#card-panel-essentiel').text()).toContain(card.engine!.pitfalls[0]!.rule);
    expect($('#card-panel-sources').text()).toBe('');
    for (const tab of CARD_TABS) {
      expect($(`#card-tab-${tab}`).attr('aria-controls')).toBe(`card-panel-${tab}`);
      expect($(`#card-panel-${tab}`).attr('aria-labelledby')).toBe(`card-tab-${tab}`);
      vi.stubGlobal('window', { location: new URL(cardHref(card.id, tab), 'https://takt.test') });
      const view = cheerio.load(renderToStaticMarkup(<ModelCardBody card={card} />));
      expect(view('[aria-selected=true]').attr('id')).toBe(`card-tab-${tab}`);
      expect(view('[role=tabpanel]:not([hidden])').text()).not.toBe('');
    }
  });

  it('suit les flèches, Début et Fin et déplace le focus avec la sélection', async () => {
    const card = await loadCard('grok-4.7');
    const $ = cheerio.load(renderToStaticMarkup(<ModelCardBody card={card} />));
    const focus = vi.fn();
    vi.stubGlobal('document', {
      getElementById: (id: string) => ({ focus: () => focus($('#' + id).attr('id')) }),
    });
    let active: (typeof CARD_TABS)[number] = 'essentiel';
    for (const [key, expected] of [
      ['ArrowLeft', 'tout'],
      ['ArrowRight', 'essentiel'],
      ['ArrowRight', 'notes'],
      ['End', 'tout'],
      ['Home', 'essentiel'],
    ] as const) {
      const event = { key, preventDefault: vi.fn() } as unknown as React.KeyboardEvent<HTMLElement>;
      tabKeyDown(event, CARD_TABS, active, (tab) => { active = tab; }, cardTabId);
      expect(active).toBe(expected);
      expect(focus).toHaveBeenLastCalledWith(`card-tab-${expected}`);
      expect(event.preventDefault).toHaveBeenCalledOnce();
    }
  });

  it('chaque modèle documenté a une fiche chargeable, les modèles du backlog n’en ont pas', async () => {
    expect(DOCUMENTED_MODELS.length).toBe(CATALOG_COUNTS.cards);
    // Modèles figés ici : le compte réel du backlog est vérifié dans catalog.test.ts.
    expect(BACKLOG_MODELS.length).toBeGreaterThan(0);
    for (const m of DOCUMENTED_MODELS) expect((await loadCard(m.id)).id).toBe(m.id);
    for (const m of BACKLOG_MODELS) await expect(loadCard(m.id)).rejects.toThrow();
  });

  it.each(ids([...DOCUMENTED_MODELS]))('%s : règle, bugs, mesures et sources affichés tels quels', async (id) => {
    const card = await loadCard(id);
    vi.stubGlobal('window', { location: new URL(cardHref(card.id, 'tout'), 'https://takt.test') });
    const html = renderToStaticMarkup(<ModelCardBody card={card} />);
    expect(html).toContain(escapeHtml(card.injectableRule!));
    for (const bug of card.harnessBugs) {
      expect(html).toContain(`href="${bug.url}"`);
      expect(html).toContain(escapeHtml(bug.workaround));
    }
    for (const b of [...card.benchmarks.independent, ...card.benchmarks.vendor]) {
      expect(html).toContain(escapeHtml(b.score));
    }
    for (const s of card.sources) expect(html).toContain(escapeHtml(s.url));
    expect(html).not.toMatch(/\bnull\b|undefined|NaN|Invalid Date/);
  });

  it('conserve le token violet dédié pour le bloc « Notes de terrain » (hors brand-1)', async () => {
    const card = await loadCard('gpt-6.3-astra');
    vi.stubGlobal('window', { location: new URL(cardHref(card.id, 'mesures'), 'https://takt.test') });
    const html = renderToStaticMarkup(<ModelCardBody card={card} />);
    expect(html).toContain('border-evidence-field/60 bg-evidence-field/[0.06]');
    expect(html).not.toContain('brand-1');
  });

  it('un squelette affiche « Non documenté » et prévient qu’il n’est pas enquêté', () => {
    // Toutes les fiches sont enquêtées : ancienne fiche vide de qwen4-max, pour les futurs modèles entrants.
    const card = ModelCardSchema.parse(skeletonCard);
    vi.stubGlobal('window', { location: new URL(cardHref(card.id, 'tout'), 'https://takt.test') });
    const html = renderToStaticMarkup(<ModelCardBody card={card} />);
    expect(card.enrichment).toBe('skeleton');
    expect(html).toContain('Fiche pas encore enquêtée');
    expect(html.split(UNDOCUMENTED).length).toBeGreaterThan(10);
  });

  it('ne montre le contre-audit et l’effort par rôle que s’ils existent', async () => {
    const card = await loadCard('gpt-6.3-astra');
    vi.stubGlobal('window', { location: new URL(cardHref(card.id, 'notes'), 'https://takt.test') });
    const roles = Object.keys(card.roleScores!) as (keyof typeof card.recommendedEffortByRole)[];
    const render = (auditorModel: string | null, effort: 'high' | null) =>
      renderToStaticMarkup(
        <ModelCardBody
          card={{
            ...card,
            verifiedBy: { ...card.verifiedBy, auditorModel },
            recommendedEffortByRole: Object.fromEntries(
              roles.map((r) => [r, effort]),
            ) as typeof card.recommendedEffortByRole,
          }}
        />,
      );
    const without = render(null, null);
    expect(without).not.toContain('Contre-audit');
    expect(without).not.toContain('· effort');
    const withBoth = render('auditeur-test', 'high');
    expect(withBoth).toContain('Contre-audit : auditeur-test');
    expect(withBoth.split('· effort high')).toHaveLength(roles.length + 1);
  });

  it('reprend la table de correspondance des harnais du schéma', () => {
    expect(CARD_HARNESS).toEqual(CARD_TO_ENGINE_HARNESS);
  });

  it('n’arrondit aucun prix et n’invente aucune date', () => {
    expect(formatUsd(0.075)).toBe('0,075 $');
    expect(formatUsd(0)).toBe('0 $');
    expect(formatUsd(null)).toBe(UNDOCUMENTED);
    expect(formatDate('2026-12')).toBe('décembre 2026');
    expect(formatDate('2026-12-25')).toBe('25 décembre 2026');
    expect(formatDate(null)).toBe(UNDOCUMENTED);
  });
});

describe('cartes modèles et teintes par harnais', () => {
  const noop = () => undefined;

  it('teinte chaque carte documentée selon son harnais et passe en vert en comparaison', () => {
    const sample = DOCUMENTED_MODELS.slice(0, 3);
    const comparedId = sample[0]!.id;
    const html = renderToStaticMarkup(
      <ModelCardsView
        models={sample}
        highlightedRole={null}
        enabledSet={new Set()}
        onToggleModelInConfig={noop}
        compareIds={[comparedId]}
        onToggleCompare={noop}
      />,
    );
    const $ = cheerio.load(html);
    const articles = $('article');
    expect(articles.length).toBe(sample.length);
    // Carte sélectionnée pour la comparaison : mise en valeur verte.
    expect($(articles[0]).attr('class')).toContain('border-action/65');
    expect($(articles[0]).attr('class')).not.toContain(HARNESS_STYLES[sample[0]!.harness].catalogCard);
    // Cartes non sélectionnées : teinte de harnais dédiée.
    for (let i = 1; i < sample.length; i += 1) {
      expect($(articles[i]).attr('class')).toContain(HARNESS_STYLES[sample[i]!.harness].catalogCard);
    }
  });

  it('teinte aussi les cartes sans fiche selon leur harnais', () => {
    const html = renderToStaticMarkup(
      <BacklogSection
        enabledSet={new Set()}
        onToggleModelInConfig={noop}
        compareIds={[]}
        onToggleCompare={noop}
      />,
    );
    const $ = cheerio.load(html);
    const articles = $('article');
    expect(articles.length).toBe(BACKLOG_MODELS.length);
    BACKLOG_MODELS.forEach((model, i) => {
      expect($(articles[i]).attr('class')).toContain(HARNESS_STYLES[model.harness].catalogCard);
    });
  });
});

describe('adresse /modeles/<id>', () => {
  it('ouvre la fiche au chargement, sur le Répertoire', () => {
    const html = renderAppAt(cardHref('gpt-6.3-astra'));
    expect(html).toContain('id="takt-panel-models"');
    expect(html).not.toContain('role="dialog"');
    const $ = cheerio.load(html);
    expect($('#card-heading').closest('article').find('button').first().text()).toContain('Modèles');
    const trigger = '[id="card-trigger-gpt-6.3-astra"]';
    expect($(trigger).closest('[hidden]')).toHaveLength(1);
    expect(cheerio.load(renderAppAt(''))(trigger).closest('[hidden]')).toHaveLength(0);
    const index = DOCUMENTED_MODELS.findIndex((model) => model.id === 'gpt-6.3-astra');
    expect($('[aria-label^="Modèle suivant"]').attr('href')).toBe(cardHref(DOCUMENTED_MODELS[index + 1]!.id));
    expect(html).toContain('GPT-6.3 Astra</h2>');
  });

  it('normalise la vue /modeles/<id>#onglet=… sans perdre l’onglet demandé', () => {
    const address = cardHref('gpt-6.3-astra', 'mesures');
    expect(parseView(address)).toEqual({
      initialTab: 'models',
      initialSection: 'models',
      cardId: 'gpt-6.3-astra',
      dossierId: null,
      reportId: null,
      href: '/modeles/gpt-6.3-astra',
    });
    expect(parseCardTab(new URL(address, 'https://takt.test').hash)).toBe('mesures');
    const initial = readInitialHashState(address);
    expect(initial.cardId).toBe('gpt-6.3-astra');
    expect(initial.href).toBe('/modeles/gpt-6.3-astra');
  });

  it('compte tous les modèles dans le menu, avec ou sans fiche', () => {
    const nav = cheerio.load(renderAppAt(''))('nav, header').text();
    expect(nav).toContain(`Modèles (${CATALOG_COUNTS.cards + CATALOG_COUNTS.backlog})`);
  });

  it('un id inconnu ou sans fiche ouvre la liste avec un message', () => {
    const unknown = renderAppAt('/modeles/modele-inconnu');
    expect(unknown).not.toContain('role="dialog"');
    expect(unknown).toContain('Aucune fiche « modele-inconnu »');
    const backlog = renderAppAt(cardHref(BACKLOG_MODELS[0]!.id));
    expect(backlog).not.toContain('role="dialog"');
    expect(backlog).toContain('n’est pas encore documenté');
  });

  it('laisse la priorité à #config=', () => {
    const state = readInitialHashState(`${encodeConfigToHash(DEFAULT_CONFIG)}&fiche=gpt-6.3-astra`);
    expect(state.initialTab).toBe('configurator');
    expect(state.cardId).toBeNull();
  });
});

describe('orchestrateurs', () => {
  it('affiche fichiers, worktrees, primitives, plafonds et pièges de chacun', () => {
    const html = renderToStaticMarkup(<OrchestratorsTab />);
    for (const o of ORCHESTRATORS) {
      expect(html).toContain(escapeHtml(o.targetFile.bundlePath));
      expect(html).toContain(escapeHtml(o.worktreeSupport.pathPattern));
      expect(html).toContain(escapeHtml(o.targetFile.limitNote));
      for (const p of o.nativePrimitives) expect(html).toContain(escapeHtml(p));
      for (const p of o.knownPitfalls) expect(html).toContain(escapeHtml(p.workaround));
    }
  });
});
