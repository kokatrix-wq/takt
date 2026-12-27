import { parseAnchor } from '../hashLink';
import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import notationRaw from '../data/notation.md?raw';
import { MODELS, governanceData } from '../data/ssot';
import { compileGuide, computeCrossReviewMatrix, selectModelsForFamily } from '../engine/compiler';
import { DEFAULT_CONFIG } from '../engine/presets';
import {
  CHECK_PLAN_LEAD_SCORE,
  WEAK_LEAD_MAX_SCORE,
  handlesMassiveContext,
  isWeakLead,
  needsPlanCheck,
} from '../engine/ranking';
import type { ModelSpec, RoleId, TaskFamilyId } from '../types/schema';
import { KnowledgeBaseTab, type KnowledgeSubView } from './KnowledgeBaseTab';

const doc = notationRaw.replace(/\r\n?/g, '\n');
const render = (view: KnowledgeSubView) => renderToStaticMarkup(<KnowledgeBaseTab initialSubView={view} />);
const model = (id: string) => MODELS.find((m) => m.id === id)!;
const withScore = (m: ModelSpec, role: RoleId, score: number): ModelSpec => ({
  ...m,
  scores: { ...m.scores, [role]: score },
});
/** Seuil cité par la page : la phrase doit exister, sinon le test échoue. */
const cited = (pattern: RegExp) => {
  const match = doc.match(pattern);
  expect(match, String(pattern)).not.toBeNull();
  return Number(match![1]!.replace(/\s/g, ''));
};

describe('Dossiers de fond — sous-onglet Notation', () => {
  it('nomme le lecteur sans sélecteur de sous-onglets', () => {
    const $ = cheerio.load(render('notation'));
    expect($('[role="tablist"]')).toHaveLength(0);
    const title = $('h3.sr-only');
    expect(title.text()).toBe('Notation');
    expect($('[aria-labelledby]').first().attr('aria-labelledby')).toBe(title.attr('id'));
  });

  it('offre recherche et sommaire dont chaque lien mène à un titre, sans en-tête de source', () => {
    const $ = cheerio.load(render('notation'));
    expect($('label').text()).toContain('Recherche dans Notation');
    const links = $('nav[aria-label="Sommaire de la notation"] a').toArray();
    expect(links).toHaveLength(doc.match(/^#{2,3} /gm)!.length);
    const ids = new Set($('article [id]').toArray().map((el) => $(el).attr('id')));
    for (const link of links) expect(ids).toContain(parseAnchor($(link).attr('href')!));
    expect($('article').text()).not.toContain('Source archivée');
  });

  it('n’affiche plus « Fraîcheur SSOT » ni « Ingestion » dans aucun sous-onglet', () => {
    for (const view of ['reports', 'models', 'pitfalls', 'notation'] as const) {
      const bar = cheerio.load(render(view))('[aria-label="Dossiers de fond"]').parent().text();
      expect(bar).not.toMatch(/Fraîcheur|Ingestion/);
      expect(render(view)).not.toMatch(/Fraîcheur SSOT|Ingestion : /);
    }
  });
});

describe('Notation — la page dit la même chose que le code', () => {
  it('Lead trop faible', () => {
    const max = cited(/Lead noté (\d)\/5 ou moins/);
    expect(max).toBe(WEAK_LEAD_MAX_SCORE);
    const lead = model('claude-opus-5-6');
    expect(isWeakLead(withScore(lead, 'lead', max))).toBe(true);
    expect(isWeakLead(withScore(lead, 'lead', max + 1))).toBe(false);
  });

  it('plan à vérifier', () => {
    const score = cited(/Lead noté exactement (\d)\/5/);
    expect(score).toBe(CHECK_PLAN_LEAD_SCORE);
    const lead = model('claude-opus-5-6');
    expect(needsPlanCheck(withScore(lead, 'lead', score))).toBe(true);
    expect(needsPlanCheck(withScore(lead, 'lead', score - 1))).toBe(false);
    expect(needsPlanCheck(withScore(lead, 'lead', score + 1))).toBe(false);
  });

  it('auditeur minimum', () => {
    const min = cited(/Auditeur noté moins de (\d)\/5/);
    expect(min).toBe(governanceData.rolePreferences.minAuditorScore);
    expect(cited(/s'il est actif et noté au moins (\d)\/5/)).toBe(min);
    const auditorsAt = (score: number) =>
      computeCrossReviewMatrix(
        ['claude-opus-5-6', 'gpt-6.3-astra'].map((id) => withScore(model(id), 'auditor', score)),
      ).pairs.length;
    expect(auditorsAt(min)).toBe(2);
    expect(auditorsAt(min - 1)).toBe(0);
  });

  it('mention « Dégradé », pour les 5 familles et le Joker des très grands contextes', () => {
    const max = cited(/Modèle principal noté (\d)\/5 ou moins, hors Lead et Auditeurs/);
    const carbon = model('gemini-4-carbon');
    const capable = { ...carbon, capabilities: { ...carbon.capabilities, uiGreenfield: true } };
    expect(handlesMassiveContext(capable)).toBe(true);
    for (const { id } of governanceData.taskFamilies) {
      const at = (score: number) => selectModelsForFamily(id as TaskFamilyId, [withScore(capable, id, score)]);
      expect(at(max).degraded, id).toBe(true);
      expect(at(max + 1).degraded, id).toBe(false);
    }

    const massiveMax = cited(/ou si celui-ci est noté (\d)\/5 ou moins/);
    const inapt = {
      ...withScore(model('claude-opus-5-6'), 'joker', 5),
      capabilities: { ...model('claude-opus-5-6').capabilities, massiveContext250kPlus: false },
    };
    const jokerAt = (score: number) => selectModelsForFamily('joker', [inapt, withScore(carbon, 'joker', score)]);
    expect(jokerAt(massiveMax).degraded).toBe(true);
    expect(jokerAt(massiveMax + 1).degraded).toBe(false);
  });

  it('contexte fiable minimal du filtre et alerte sur les interfaces', () => {
    const minK = cited(/contexte fiable d'au moins ([\d ]+) tokens/) / 1000;
    const carbon = model('gemini-4-carbon');
    expect(handlesMassiveContext({ ...carbon, reliableContextK: minK })).toBe(true);
    expect(handlesMassiveContext({ ...carbon, reliableContextK: minK - 1 })).toBe(false);
    expect(handlesMassiveContext({ ...carbon, reliableContextK: null })).toBe(true);

    const min = cited(/noté au moins (\d)\/5 en Architectes UI & Systèmes/);
    for (const m of MODELS.filter((x) => x.capabilities.uiGreenfield)) {
      const { alerts } = compileGuide({ ...DEFAULT_CONFIG, enabledModelIds: [m.id], leadModelId: m.id });
      if (alerts.some((a) => a.code === 'MODEL_INCOMPATIBLE')) continue;
      expect(alerts.some((a) => a.code === 'NO_UI_ARCHITECT'), m.id).toBe(m.scores.ui_systems < min);
    }
  });

  it('l’exemple reprend les notes de la fiche GPT-6.1 Terra', () => {
    const example = doc.slice(doc.indexOf('## Un exemple calculé'), doc.indexOf('## Ce que Takt fait'));
    const rows: [string, RoleId][] = [
      ['Lead', 'lead'],
      ['Bâtisseurs', 'builders'],
      ['Architectes UI & Systèmes', 'ui_systems'],
      ['Chirurgiens', 'surgeons'],
      ['Data & Éclaireurs', 'data_scouts'],
      ['Joker', 'joker'],
      ['Auditeurs', 'auditor'],
    ];
    for (const [label, role] of rows) {
      const row = example.split('\n').find((line) => line.startsWith(`| ${label} |`));
      expect(row, label).toMatch(new RegExp(`\\*\\*${model('gpt-6.1-terra').scores[role]}\\*\\* \\|$`));
    }
  });
});
