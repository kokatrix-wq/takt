import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cardHref } from '../cardLink';
import { MODELS } from '../data/ssot';
import { compileGuide } from '../engine/compiler';
import { DEFAULT_CONFIG } from '../engine/presets';
import { bestMeasuredScore, formatScore } from '../engine/ranking';
import type { ModelCard } from '../types/model-card.schema';
import { RoleIdSchema, type ModelSpec, type ScoreFlags } from '../types/schema';
import skeletonCard from './__fixtures__/skeleton-card.json';
import { ModelCardBody } from './card/ModelCardBody';
import { ChoiceAssistant } from './catalog/ChoiceAssistant';
import { ModelCardsView } from './catalog/ModelCardsView';
import { ModelCompareModal } from './catalog/ModelCompareModal';
import { ModelTableView } from './catalog/ModelTableView';
import { ROLE_COLUMNS } from './catalog/roles';
import { ScoreCell, ScoreText } from './catalog/ScoreCell';

// Catalogue figé et modèles inventés : ces tests jugent l'affichage, pas les notes du vrai catalogue.
vi.mock('../data/models.json', () => import('../test/models.frozen.json'));
// Le comparateur s'ouvre dans un portail, absent du rendu serveur.
vi.mock('react-dom', async (original) => ({
  ...(await original<typeof import('react-dom')>()),
  createPortal: (node: unknown) => node,
}));

afterEach(() => vi.unstubAllGlobals());

const noop = () => undefined;
const list = { enabledSet: new Set<string>(), compareIds: [], onToggleModelInConfig: noop, onToggleCompare: noop };

/** Modèle inventé : toutes les notes à `score`, avec les signalements donnés. */
const invented = (id: string, score: number, scoreFlags?: ModelSpec['scoreFlags']): ModelSpec => ({
  ...MODELS[0]!,
  id,
  shortId: id,
  scores: Object.fromEntries(RoleIdSchema.options.map((r) => [r, score])) as ModelSpec['scores'],
  scoreFlags,
});
const everyRole = (flags: ScoreFlags) => Object.fromEntries(RoleIdSchema.options.map((r) => [r, flags]));

/** Remplace des champs du catalogue figé le temps d'un rendu. */
function withPatchedModels<T>(patch: Partial<ModelSpec>, run: () => T): T {
  const originals = MODELS.map((m) => ({ model: m, copy: { ...m } }));
  try {
    for (const m of MODELS) Object.assign(m, patch);
    return run();
  } finally {
    for (const { model, copy } of originals) Object.assign(model, copy);
  }
}

/** Texte visible à l'écran : sans les compléments réservés aux lecteurs d'écran. */
const visible = (html: string) => {
  const $ = cheerio.load(html);
  $('.sr-only').remove();
  return $('body').text();
};

describe('ScoreCell', () => {
  it('écrit « n.m. » en pointillés, avec « Non mesuré » pour les lecteurs d’écran, jamais un chiffre', () => {
    const html = renderToStaticMarkup(<ScoreCell value={3} flags={{ unmeasured: true }} />);
    const cell = cheerio.load(html)('body > span');
    expect(cell.text()).toBe('n.m.Non mesuré');
    expect(cell.attr('class')).toContain('border-dashed');
    expect(cell.attr('class')).not.toContain('score-');
    expect(cell.attr('title')).toBe('Non mesuré');
  });

  it('garde le chiffre d’un cas limite et le signale par le titre et un texte accessible', () => {
    const cell = cheerio.load(renderToStaticMarkup(<ScoreCell value={3} flags={{ borderlineWith: [4] }} />))('body > span');
    expect(cell.attr('title')).toBe('Limite avec 4');
    expect(cell.text()).toBe('3, limite avec 4');
    expect(cell.find('.sr-only').text()).toBe(', limite avec 4');
  });

  it('ne change rien à une note sans signalement', () => {
    expect(renderToStaticMarkup(<ScoreCell value={4} />)).not.toMatch(/title=|sr-only/);
    expect(visible(renderToStaticMarkup(<ScoreText value={4} />))).toBe('4/5');
  });
});

describe('vues du catalogue', () => {
  const models = [invented('invente-a', 3, everyRole({ unmeasured: true })), invented('invente-b', 2)];

  it.each([
    ['cartes', <ModelCardsView key="c" models={models} highlightedRole={null} {...list} />],
    [
      'tableau',
      <ModelTableView
        key="t"
        models={models}
        highlightedRole={null}
        sortKey="default"
        sortDir="desc"
        onSort={noop}
        {...list}
      />,
    ],
  ])('%s : « n.m. » à la place des 7 notes non mesurées', (_name, view) => {
    const $ = cheerio.load(renderToStaticMarkup(view));
    expect($('[title="Non mesuré"]')).toHaveLength(ROLE_COLUMNS.length);
    $('[title="Non mesuré"]').each((_, el) => expect($(el).text()).toBe('n.m.Non mesuré'));
  });

  it('comparateur : une note non mesurée n’est jamais mise en avant, même si son nombre est le plus haut', () => {
    const compared = [invented('invente-a', 5, everyRole({ unmeasured: true })), invented('invente-b', 4)];
    expect(bestMeasuredScore(compared, 'lead')).toBe(4);
    expect(bestMeasuredScore(compared.slice(0, 1), 'lead')).toBe(0);

    vi.stubGlobal('document', { body: null });
    const $ = cheerio.load(
      renderToStaticMarkup(
        <ModelCompareModal models={compared} enabledSet={new Set()} onClose={noop} onRemoveModel={noop} onToggleInConfig={noop} />,
      ),
    );
    const winners = $('td span').filter((_, el) => $(el).text() === 'Top');
    expect(winners).toHaveLength(ROLE_COLUMNS.length);
    winners.each((_, el) => {
      const cell = $(el).closest('td');
      expect(cell.index()).toBe(2);
      expect(cell.text()).not.toContain('n.m.');
    });
  });

  it('assistant : aucun « x/5 » quand les notes ne sont pas mesurées', () => {
    withPatchedModels({ scoreFlags: everyRole({ unmeasured: true }) }, () => {
      for (const { id } of ROLE_COLUMNS) {
        const text = visible(
          renderToStaticMarkup(
            <ChoiceAssistant
              id="assistant"
              selectedTaskRole={id}
              onSelectRole={noop}
              onlyActiveFromConfig={false}
              onQuickCompare={noop}
              {...list}
            />,
          ),
        );
        expect(text, id).toContain('n.m.');
        expect(text, id).not.toMatch(/n\.m\.\s*\/5|[1-5]\/5/);
        expect(text, id).not.toContain('À note égale');
      }
    });
  });
});

describe('textes du moteur', () => {
  it('écrit « n.m. » au lieu du nombre', () => {
    const model = invented('invente-a', 3, { auditor: { unmeasured: true } });
    expect(formatScore(model, 'auditor')).toBe('n.m.');
    expect(formatScore(model, 'lead')).toBe('3/5');
  });

  it('plan à vérifier : aucun chiffre pour un Lead non mesuré', () => {
    const scores = invented('x', 3).scores;
    const { alerts } = withPatchedModels({ scores, scoreFlags: everyRole({ unmeasured: true }) }, () =>
      compileGuide(DEFAULT_CONFIG),
    );
    const check = alerts.find((a) => a.code === 'LEAD_CHECK_PLAN')!;
    expect(check.title).toContain('n.m. en Lead');
    expect(`${check.title} ${check.detail} ${check.remediation}`).not.toMatch(/[1-5]\/5/);
  });

  it('mention « Dégradé » : « non mesuré », sans chiffre, dans le routage et le guide', () => {
    const scores = invented('x', 3).scores;
    const { routing, markdown } = withPatchedModels({ scores, scoreFlags: everyRole({ unmeasured: true }) }, () =>
      compileGuide(DEFAULT_CONFIG),
    );
    const degraded = routing.filter((r) => r.primary);
    expect(degraded.length).toBeGreaterThan(0);
    for (const row of degraded) expect(row.degradationNote, row.familyId).toMatch(/^Dégradé( >250K)? \(non mesuré\)$/);
    expect(markdown).toContain('Dégradé (non mesuré)');
    expect(markdown).not.toMatch(/Dégradé[^(\n]*\(score/);
  });
});

describe('fiche — détail par rôle', () => {
  const card = {
    ...(skeletonCard as unknown as ModelCard),
    roleScores: {
      ...(skeletonCard as unknown as ModelCard).roleScores!,
      lead: { score: 3, justification: 'J-lead.', confidence: 'high', borderlineWith: [4] },
      builders: { score: 4, justification: 'J-builders.', confidence: 'medium' },
      surgeons: { score: 2, justification: 'J-surgeons.', confidence: 'low', borderlineWith: [1, 3] },
      data_scouts: { score: 3, justification: 'J-data.', unmeasured: true },
      auditor: { score: 2, justification: 'J-auditor.', unmeasured: true },
    } satisfies ModelCard['roleScores'],
  };
  const render = (tab: 'essentiel' | 'notes') => {
    vi.stubGlobal('window', { location: new URL(cardHref(card.id, tab), 'https://takt.test') });
    return cheerio.load(renderToStaticMarkup(<ModelCardBody card={card} />));
  };

  it('étiquette la confiance, le cas limite et l’absence de mesure', () => {
    const $ = render('notes');
    const tags = (justification: string) =>
      $('li')
        .filter((_, el) => $(el).find('> div > p').last().text() === justification)
        .find('ul li')
        .toArray()
        .map((el) => $(el).text());
    expect(tags('J-lead.')).toEqual(['Confiance forte', 'Limite avec 4']);
    expect(tags('J-builders.')).toEqual(['Confiance moyenne']);
    expect(tags('J-surgeons.')).toEqual(['Confiance faible', 'Limite avec 1 et 3']);
    expect(tags('J-data.')).toEqual(['Non mesuré']);
    expect(tags('J-auditor.')).toEqual(['Non mesuré', 'Exclu de la relecture']);
  });

  it('résumé : la case seule, sans étiquette', () => {
    const $ = render('essentiel');
    const text = $('body').text();
    expect($('[title="Non mesuré"]')).toHaveLength(2);
    expect($('[title="Limite avec 4"]')).toHaveLength(1);
    expect(text).not.toMatch(/Confiance (forte|moyenne|faible)|Exclu de la relecture/);
  });
});
