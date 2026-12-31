import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MODELS, ORCHESTRATORS, getModelById, getTargetById, governanceData } from '../data/ssot';
import { assertMarkdownWellFormed, assertRoutingInvariants } from '../test/guideInvariants';
import { compileGuide } from './compiler';
import { CONFIG_PRESETS, REFERENCE_TRAYCER_MODEL_IDS } from './presets';
import { getEffectiveHarness } from './ranking';

// Catalogue réel : seulement ce qui doit rester vrai après n'importe quelle revue de notes.
// Ne figez ici ni note, ni classement, ni libellé d'effort (voir compiler.test.ts, sur catalogue figé).

describe('catalogue réel — guides compilés', () => {
  for (const orch of ORCHESTRATORS) {
    it.each(CONFIG_PRESETS)(`${orch.id} · $id : Markdown bien formé et invariants de routage`, (preset) => {
      for (const density of ['token-golf', 'documented'] as const) {
        const config = { ...preset.config, orchestratorId: orch.id, density };
        const name = `${orch.id} · ${preset.id} · ${density}`;
        const { markdown } = compileGuide(config);
        assertMarkdownWellFormed(markdown, name);
        assertRoutingInvariants(config, name);
        if (config.includeCrossReview) {
          expect(markdown, name).toContain('**PR critique**');
        } else {
          expect(markdown, name).not.toContain('**PR critique**');
        }
      }
    });
  }
});

describe('catalogue réel — références de modèles', () => {
  it('ne référence que des modèles existants dans rolePreferences', () => {
    const ids = new Set(MODELS.map((m) => m.id));
    const prefs = governanceData.rolePreferences;
    const all = [
      ...Object.values(prefs.families).flat(),
      ...prefs.auditor,
      ...prefs.lead,
      ...Object.values(prefs.auditorByProducer).flat(),
      prefs.criticalPr.primary,
      ...prefs.criticalPr.fallbackDoubleReview,
    ];
    for (const id of all) expect(ids.has(id), id).toBe(true);
  });

  it('ne code plus aucun ID de modèle en dur dans compiler.ts', () => {
    const source = readFileSync(fileURLToPath(new URL('./compiler.ts', import.meta.url)), 'utf8');
    for (const m of MODELS) {
      expect(source.includes(`'${m.id}'`), m.id).toBe(false);
      expect(source.includes(`"${m.id}"`), m.id).toBe(false);
    }
  });

  it.each(CONFIG_PRESETS)('$id : modèles existants, Lead autorisé, aucune alerte critique', ({ config }) => {
    for (const id of config.enabledModelIds) expect(getModelById(id), id).toBeDefined();
    expect(config.enabledModelIds).not.toContain('claude-opus-5-5');
    expect(config.enabledModelIds).not.toContain('claude-sonnet-5-5');
    expect(config.enabledModelIds).toContain(config.leadModelId);
    const result = compileGuide(config);
    const orch = getTargetById(config.orchestratorId)!;
    const leadHarness = getEffectiveHarness(result.leadModel!, orch)!;
    expect(orch.forbiddenLeadHarnesses.map((f) => f.harness)).not.toContain(leadHarness);
    expect(result.alerts.filter((a) => a.severity === 'critical')).toEqual([]);
  });

  it('le marqueur inReferencePreset désigne exactement les modèles du preset de référence', () => {
    const marked = MODELS.filter((m) => m.inReferencePreset).map((m) => m.id);
    expect(marked.sort()).toEqual([...REFERENCE_TRAYCER_MODEL_IDS].sort());
  });
});
