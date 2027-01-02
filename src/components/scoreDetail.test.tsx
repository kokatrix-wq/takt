import * as cheerio from 'cheerio';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- Script ESM sans déclaration de types.
import { construireDetailsNotation } from '../../scripts/notation.mjs';
import { cardHref } from '../cardLink';
import { DOCUMENTED_MODELS, createDetailLoader, loadCard, loadScoreDetails } from '../data/cards';
import type { ModelCard } from '../types/model-card.schema';
import { RoleIdSchema, type RoleId } from '../types/schema';
import type { ModelScoreDetails } from '../types/score-detail';
import skeletonCard from './__fixtures__/skeleton-card.json';
import * as ModelCardBodyModule from './card/ModelCardBody';
import { ModelCardBody } from './card/ModelCardBody';
import { loadCardPageData } from './card/ModelCardPage';

type Effort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
const ALL_ROLES = RoleIdSchema.options;

const SYNTHETIC_TESTS = Object.fromEntries(
  ['ii', 'steer', 'cai', 'outcome', 'elo', 'vibe', 'fc', 'cwe', 'mm', 'tbs', 'hle', 'atlas', 'prix', 'kodus', 'macro', 'ironbee', 'coderabbit', 'qodex'].map(
    (id) => [
      id,
      {
        nom: `Test ${id}`,
        unite: id === 'prix' ? 'USD / million de tokens' : id === 'elo' ? 'Elo' : '%',
        source: `https://example.test/${id}`,
      },
    ],
  ),
);

function synthModel(valeurs: Record<string, number | Partial<Record<Effort | 'nc', number>>>, effort: Effort = 'high') {
  return {
    effortsConseilles: Object.fromEntries(ALL_ROLES.map((r) => [r, effort])),
    valeurs: Object.fromEntries(Object.entries(valeurs).map(([k, v]) => [k, typeof v === 'number' ? { nc: v } : v])),
  };
}

const buildDetails = (modeles: Record<string, ReturnType<typeof synthModel>>) =>
  construireDetailsNotation({ dateReleve: '2026-12-27', tests: SYNTHETIC_TESTS, modeles }) as Record<string, ModelScoreDetails>;

afterEach(() => vi.unstubAllGlobals());

describe('détail de calcul (données synthétiques)', () => {
  const details = buildDetails({
    chef: synthModel({
      ii: 60, steer: 18,
      cai: 58, outcome: 20,
      elo: 1850, vibe: 85,
      fc: 50, cwe: 75, mm: 70,
      tbs: 72, hle: 68,
      atlas: 60, prix: 0.5,
      kodus: 50, macro: 78,
    }),
    casLimites: synthModel({
      ii: { low: 35, max: 47 }, // interpolé entre low et max pour high
      steer: { max: 8 }, // plus haut que high
      cai: { medium: 46.5 }, // plus bas que high, limite avec 2
      outcome: 10,
      vibe: 86, // sans mesure principale elo -> repli + plafond à 3
      fc: 35.5, cwe: 72, mm: 42, // bonus +1 et malus -1 simultanés
      tbs: 50, // sans secondaire hle
      atlas: 62, // sans prix -> plafond à 3
      kodus: 48, coderabbit: 25, qodex: 15, // malus de bruit -1
    }),
    nonMesure: synthModel({ prix: 1.2 }),
  });

  it('produit les étapes d’une grille, d’une moyenne, de la règle du 5 et des cas limites', () => {
    const chef = details.chef!.roles;
    expect(chef.lead).toMatchObject({ mode: 'moyenne', note: 5, arrondi: 4, regleDu5: { obtenu: true } });
    expect(chef.builders).toMatchObject({ mode: 'grille', note: 5, base: 4, regleDu5: { obtenu: true, confirme: true } });

    const cas = details.casLimites!.roles;
    expect(cas.lead.nonMesure).toBe(false);
    if (!cas.lead.nonMesure && cas.lead.mode === 'moyenne') {
      expect(cas.lead.mesures[0]).toMatchObject({
        test: 'ii',
        lecture: 'interpolé',
        effort: 'low–max',
        bornes: { bas: { effort: 'low', valeur: 35 }, haut: { effort: 'max', valeur: 47 } },
      });
      expect(cas.lead.mesures[1]).toMatchObject({ test: 'steer', lecture: 'plus haut', effort: 'max' });
    }
    expect(cas.builders).toMatchObject({
      mode: 'grille',
      note: 3,
      principale: { lecture: 'plus bas', effort: 'medium' },
      sensibilite: [{ test: 'cai', sens: 'bas', note: 2 }],
    });
    expect(cas.ui_systems).toMatchObject({
      mode: 'grille',
      principale: null,
      base: 4,
      plafond: { max: 3, applique: true, noteAvant: 4, testManquant: 'elo' },
      note: 3,
    });
    expect(cas.surgeons).toMatchObject({
      mode: 'grille',
      base: 3,
      ajustementTotal: 0,
      noteApresAjustement: 3,
      note: 3,
    });
    expect(cas.data_scouts).toMatchObject({
      mode: 'moyenne',
      plafond: { max: 3, applique: true, noteAvant: 4, testManquant: 'prix' },
      note: 3,
    });
    expect(cas.auditor).toMatchObject({
      mode: 'moyenne',
      bruit: { applique: true, delta: -1, noteAvant: 4 },
      note: 3,
    });
  });

  it('marque correctement les rôles non mesurés (y compris prix seul en Data et auditeur à 2)', () => {
    const nm = details.nonMesure!.roles;
    expect(nm.data_scouts).toMatchObject({ nonMesure: true, note: 3, testRequisAbsent: 'atlas' });
    expect(nm.auditor).toMatchObject({ nonMesure: true, note: 2 });
    expect(nm.builders).toMatchObject({ nonMesure: true, note: 3, mesures: [] });
  });
});

describe('cohérence des 140 notes du catalogue', () => {
  it('chaque détail généré redonne exactement la note, le statut non mesuré et les cas limites de la fiche', async () => {
    let checked = 0;
    for (const model of DOCUMENTED_MODELS) {
      const [card, detail] = await Promise.all([loadCard(model.id), loadScoreDetails(model.id)]);
      expect(detail, model.id).not.toBeNull();
      for (const role of ALL_ROLES) {
        const expected = card.roleScores![role];
        const actual = detail!.roles[role];
        expect(actual.note, `${model.id}/${role}`).toBe(expected.score);
        expect(actual.nonMesure, `${model.id}/${role}`).toBe(Boolean(expected.unmeasured));
        const lim = [...new Set(actual.sensibilite.map((s) => s.note))].sort((a, b) => a - b);
        expect(lim, `${model.id}/${role} limites`).toEqual(expected.borderlineWith ?? []);
        checked += 1;
      }
    }
    expect(checked).toBe(DOCUMENTED_MODELS.length * ALL_ROLES.length);
  });
});

describe('rendu et accessibilité de ScoreDetail', () => {
  const synthDetails = buildDetails({
    synth: synthModel({
      ii: { low: 35, max: 47 },
      steer: { max: 8 },
      vibe: 86,
      fc: 35.5, cwe: 72, mm: 42,
      atlas: 62,
      kodus: 48, coderabbit: 25, qodex: 15,
    }),
  }).synth!;

  function renderNotesTab(scoreDetails: ModelScoreDetails) {
    const base = skeletonCard as unknown as ModelCard;
    const card: ModelCard = {
      ...base,
      roleScores: Object.fromEntries(
        ALL_ROLES.map((r: RoleId) => [
          r,
          {
            score: scoreDetails.roles[r].note,
            justification: `Justification ${r}.`,
            ...(scoreDetails.roles[r].nonMesure ? { unmeasured: true as const } : {}),
          },
        ]),
      ) as ModelCard['roleScores'],
    };
    vi.stubGlobal('window', { location: new URL(cardHref(card.id, 'notes'), 'https://takt.test') });
    return cheerio.load(renderToStaticMarkup(<ModelCardBody card={card} scoreDetails={scoreDetails} />));
  }

  it('affiche un détail dépliable par rôle, sans jauge pour les non mesurés, et explicite chaque règle', () => {
    const $ = renderNotesTab(synthDetails);
    const items = $('details');
    expect(items).toHaveLength(ALL_ROLES.length);

    // Rôles non mesurés (builders, joker) : « Non mesuré », aucune jauge.
    const unmeasuredText = items.filter((_, el) => $(el).text().includes('Non mesuré'));
    expect(unmeasuredText).toHaveLength(2);
    unmeasuredText.each((_, el) => expect($(el).find('[data-gauge]')).toHaveLength(0));

    const body = $('body').text();
    expect(body).toContain('Interpolé');
    expect(body).toContain('Autre effort');
    expect(body).toContain('Mesure principale absente');
    expect(body).toContain('Plafond preuve incomplète');
    expect(body).toContain('Bonus et malus');
    expect(body).toContain('Malus de bruit');
    expect(body).toContain('donnerait');
  });

  it('exprime en points les marges et écarts entre pourcentages, tout en gardant valeurs et seuils en %', () => {
    const pair = buildDetails({
      premier: synthModel({ tbs: 79, hle: 68, fc: 52, cwe: 75 }),
      suivant: synthModel({ tbs: 73.3, hle: 68, fc: 50.8, cwe: 75 }),
    });
    const text = renderNotesTab(pair.suivant!)('body').text();
    expect(text).toContain('(± 4 points)');
    expect(text).toContain('écart de 5,7 points au premier (79 %, max 4 points)');
    expect(text).toContain('+4 points sur Test tbs donnerait 5.');
    expect(text).toContain('à 1,2 point du premier (52 %, tolérance 2 points)');
    expect(text).not.toMatch(/± \d+(?:,\d+)? %|max \d+(?:,\d+)? %|tolérance \d+(?:,\d+)? %/);
  });

  it('isole une panne du détail de calcul et ne mémorise pas l’échec en cache', async () => {
    const card = skeletonCard as unknown as ModelCard;
    let calls = 0;
    const readDetails = createDetailLoader(new Map([['synth', () => (++calls === 1 ? Promise.reject(new Error('offline')) : Promise.resolve(synthDetails))]]));
    const deps = { readCard: () => Promise.resolve(card), readDetails, readBody: () => Promise.resolve(ModelCardBodyModule) };
    expect(await loadCardPageData('synth', deps)).toEqual({ card, scoreDetails: null, body: ModelCardBodyModule });
    expect((await loadCardPageData('synth', deps)).scoreDetails).toBe(synthDetails);
    await loadCardPageData('synth', deps);
    expect(calls).toBe(2);
  });

  it('ne pose aucun aria-label sur un div sans rôle et reste chargé à la demande', () => {
    const $ = renderNotesTab(synthDetails);
    expect($('div[aria-label]:not([role])')).toHaveLength(0);

    const cardsSource = readFileSync(resolve(process.cwd(), 'src/data/cards.ts'), 'utf8');
    expect(cardsSource).toContain("import.meta.glob<ModelScoreDetails>('./notation-details/*.json'");
    expect(cardsSource).not.toMatch(/\beager\s*:\s*true\b/);
  });
});
