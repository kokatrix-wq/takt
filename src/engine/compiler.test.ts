import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { MODELS, ORCHESTRATORS, getModelById, getOrchestratorById, governanceData } from '../data/ssot';
import {
  DEFAULT_DONE_CHECKS_CMD,
  MAX_DONE_CHECKS_CMD_LENGTH,
  compileGuide,
  computeCrossReviewMatrix,
  normalizeConfig,
  parseConfigJson,
  parseConfigJsonWithWarnings,
  sanitizeDoneChecksCmd,
  selectModelsForFamily,
  serializeConfig,
  toInlineCode,
} from './compiler';
import { DEFAULT_PROJECT_CONTEXT, type ProjectContextInput } from './companion';
import { CONFIG_PRESETS, DEFAULT_CONFIG, REFERENCE_TRAYCER_MODEL_IDS } from './presets';
import {
  compareAuditors,
  compareModelsForFamily,
  getEffectiveHarness,
  getRecommendedEffort,
  rankModelsForRole,
  isWeakLead,
  handlesMassiveContext,
  selectMassiveContextJoker,
  rankLeadCandidates,
  selectLeadFallbacks,
} from './ranking';
import {
  MAX_CONFIG_HASH_LENGTH,
  buildShareableUrl,
  decodeConfigFromHash,
  encodeConfigToHash,
} from './urlState';
import {
  GeneratorConfigSchema,
  ProjectContextSchema,
  type EffortLevel,
  type GeneratorConfig,
  type HarnessId,
  type ModelSpec,
  type Orchestrator,
  type ProjectContext,
} from '../types/schema';

describe('Takt deterministic compiler engine', () => {
  it('compiles a valid guide for every supported orchestrator with native filename and review command', () => {
    for (const orch of ORCHESTRATORS) {
      const cfg: GeneratorConfig = {
        ...DEFAULT_CONFIG,
        orchestratorId: orch.id,
      };
      const result = compileGuide(cfg);
      expect(result.orchestrator.id).toBe(orch.id);
      expect(result.fileName).toBe(orch.targetFile.fileName);
      expect(result.markdown).toContain(orch.nativeReview.command);
      expect(result.markdown).toContain(orch.shortName);
      expect(result.markdown).toContain('<!-- AUTO-MODELS-START');
      expect(result.markdown.trimEnd().endsWith('<!-- AUTO-MODELS-END -->')).toBe(true);
    }
  });

  it('reproduces the Reference Traycer workflow accurately in Token-Golf mode', () => {
    const preset = CONFIG_PRESETS.find((p) => p.id === 'traycer-reference')!;
    const result = compileGuide(preset.config);

    expect(result.fileName).toBe('agent-selection-guide.md');
    expect(result.leadModel?.id).toBe('claude-opus-5-6');
    expect(result.routing.find((r) => r.familyId === 'builders')?.primary?.id).toBe('gemini-4-neon');
    expect(result.routing.find((r) => r.familyId === 'ui_systems')?.primary?.id).toBe('gpt-6.3-astra');
    expect(result.routing.find((r) => r.familyId === 'surgeons')?.primary?.id).toBe('claude-sonnet-5-6');
    expect(result.routing.find((r) => r.familyId === 'data_scouts')?.primary?.id).toBe('gemini-helium');
    const joker = result.routing.find((r) => r.familyId === 'joker');
    expect(joker?.primary?.id).toBe('claude-opus-5-6');
    expect(joker?.massiveContext?.model.id).toBe('gemini-4-carbon');

    expect(result.markdown).toContain('$traycer-review');
    expect(result.markdown).toContain('accord explicite utilisateur obligatoire');
    expect(result.metrics.lineCount).toBeLessThanOrEqual(60);
    expect(result.metrics.healthLevel).toBe('green');
  });

  it('enforces strict inter-harness auditor separation (harnais_auditeur != harnais_worker) when multi-harness', () => {
    const active = MODELS.filter((m) =>
      ['claude-opus-5-5', 'claude-sonnet-5-5', 'gpt-6.3-astra', 'gemini-4-neon', 'kimi-k3.1-pro'].includes(
        m.id,
      ),
    );
    const matrix = computeCrossReviewMatrix(active);
    expect(matrix.possible).toBe(true);
    expect(matrix.pairs.length).toBe(4);

    for (const pair of matrix.pairs) {
      expect(pair.auditor.harness).not.toBe(pair.producerHarness);
      if (pair.fallbackAuditor) {
        expect(pair.fallbackAuditor.harness).not.toBe(pair.producerHarness);
      }
    }
  });

  it('triggers a critical blind-spot alert when only 1 harness is active and degrades cross-review explicitly', () => {
    const claudeOnly: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      enabledHarnesses: ['claude'],
      enabledModelIds: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
      leadModelId: 'claude-opus-5-5',
      includeCrossReview: true,
    };

    const result = compileGuide(claudeOnly);
    expect(result.crossReview.possible).toBe(false);
    expect(result.alerts.some((a) => a.code === 'MONO_HARNESS' && a.severity === 'critical')).toBe(
      true,
    );
    expect(result.markdown).toContain('Revue inter-harnais impossible');
  });

  it('strictly excludes limits of unchecked models when selectiveLimitsOnly is enabled', () => {
    const subsetCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      enabledHarnesses: ['claude', 'codex'],
      enabledModelIds: ['claude-opus-5-5', 'gpt-6.3-astra'],
      leadModelId: 'claude-opus-5-5',
      selectiveLimitsOnly: true,
      density: 'token-golf',
    };

    const result = compileGuide(subsetCfg);
    // Checked models' limits must be present
    expect(result.markdown).toContain('opus-5-5 :');
    expect(result.markdown).toContain('astra :');
    // Unchecked models' limits must NEVER appear
    expect(result.markdown).not.toContain('sonnet-5-5 :');
    expect(result.markdown).not.toContain('hydrogen :');
    expect(result.markdown).not.toContain('carbon :');
    expect(result.markdown).not.toContain('kimi-k3.1-pro :');
    expect(result.markdown).not.toContain('grok-4.7 :');
    expect(result.markdown).not.toContain('deepseek-flash :');
  });

  it('detects incompatible Lead on Traycer (Antigravity #5466/#5174) and invalid effort (Carbon xhigh)', () => {
    const badLeadCfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      orchestratorId: 'traycer',
      leadModelId: 'gemini-4-carbon',
      leadEffort: 'xhigh',
    };

    const result = compileGuide(badLeadCfg);
    const leadAlert = result.alerts.find((a) => a.code === 'LEAD_INCOMPATIBLE');
    expect(leadAlert).toBeDefined();
    expect(leadAlert?.severity).toBe('critical');
    expect(leadAlert?.issueRef).toContain('#5466');

    const effortAlert = result.alerts.find((a) => a.code === 'EFFORT_HTTP_400');
    expect(effortAlert).toBeDefined();
    expect(effortAlert?.severity).toBe('critical');
  });

  it('detects blind spots for >250K Joker and visual UI debug on screenshots (Codex-only)', () => {
    const codexOnly: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      enabledHarnesses: ['codex'],
      enabledModelIds: ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6-luna'],
      leadModelId: 'gpt-6.3-astra',
      leadEffort: 'high',
    };

    const result = compileGuide(codexOnly);
    expect(result.alerts.some((a) => a.code === 'NO_JOKER_250K')).toBe(true);
    expect(result.alerts.some((a) => a.code === 'NO_VISUAL_DEBUG')).toBe(true);
    const joker = result.routing.find((r) => r.familyId === 'joker');
    expect(joker?.degraded).toBe(true);
    expect(joker?.massiveContext).toBeNull();
    expect(joker?.degradationNote).toBe('Dégradé (<250K uniquement)');
  });

  describe('Joker : le grand contexte est un filtre', () => {
    const pick = (...ids: string[]) => ids.map((id) => getModelById(id)!);

    it('réserve le >250K au meilleur modèle apte quand le premier choix ne l’est pas', () => {
      const row = selectModelsForFamily('joker', pick('claude-opus-5-6', 'gemini-4-carbon', 'gemini-helium'));
      expect(row.primary?.id).toBe('claude-opus-5-6');
      expect(row.massiveContext?.model.id).toBe('gemini-4-carbon');
      expect(row.degraded).toBe(false);
    });

    it('n’ajoute rien quand le premier choix est déjà apte', () => {
      const row = selectModelsForFamily('joker', pick('claude-fable-5-2', 'claude-opus-5-6', 'gemini-4-carbon'));
      expect(row.primary?.id).toBe('claude-fable-5-2');
      expect(row.massiveContext).toBeNull();
      expect(row.degraded).toBe(false);
    });

    it('signale un modèle >250K noté 3 ou moins', () => {
      const row = selectModelsForFamily('joker', pick('claude-opus-5-6', 'gemini-helium'));
      expect(row.massiveContext?.model.id).toBe('gemini-helium');
      expect(row.degradationNote).toBe('Dégradé >250K (score 3/5)');
    });

    it('ne propose jamais un modèle inapte, même mieux noté', () => {
      expect(selectMassiveContextJoker(pick('claude-opus-5-6', 'gpt-6.3-astra'))).toBeNull();
    });

    it('n’ajoute de ligne >250K qu’au Joker', () => {
      const models = pick('claude-opus-5-6', 'gemini-4-carbon');
      for (const f of ['builders', 'ui_systems', 'surgeons', 'data_scouts'] as const) {
        expect(selectModelsForFamily(f, models).massiveContext).toBeNull();
      }
    });
  });

  it('NO_UI_ARCHITECT dépend de l’UI (greenfield et score ≥ 4), pas du grand contexte', () => {
    const alertFor = (...enabledModelIds: string[]) =>
      compileGuide({ ...DEFAULT_CONFIG, enabledModelIds }).alerts.some((a) => a.code === 'NO_UI_ARCHITECT');
    // Grand contexte sans UI greenfield : l'alerte doit apparaître.
    expect(alertFor('gemini-4-carbon', 'gemini-helium')).toBe(true);
    // UI greenfield sans grand contexte : pas d'alerte.
    expect(alertFor('gpt-6.3-astra')).toBe(false);
    // UI greenfield mais score 3/5 : l'alerte reste.
    expect(alertFor('gpt-6.2-sol')).toBe(true);
  });

  it('produces significantly more compact output in Token-Golf mode than Documented mode', () => {
    const compactRes = compileGuide({ ...DEFAULT_CONFIG, density: 'token-golf' });
    const docRes = compileGuide({ ...DEFAULT_CONFIG, density: 'documented' });

    expect(compactRes.metrics.lineCount).toBeLessThan(docRes.metrics.lineCount);
    expect(compactRes.metrics.estimatedTokensO200k).toBeLessThan(docRes.metrics.estimatedTokensO200k);
    expect(compactRes.metrics.lineCount).toBeLessThanOrEqual(60);
    expect(docRes.metrics.lineCount).toBeGreaterThan(50);
  });

  it('exports and imports GeneratorConfig JSON without data loss and rejects invalid payloads', () => {
    const original = CONFIG_PRESETS[1]!.config;
    const json = serializeConfig(original);
    const restored = parseConfigJson(json);

    expect(restored).toEqual(original);
    expect(() => parseConfigJson('{"version":"9.9"}')).toThrow();
    expect(() => parseConfigJson('not-valid-json')).toThrow();
  });
});

// ---------------------------------------------------------------------------
// C3 — Propriétés structurelles du Markdown
// ---------------------------------------------------------------------------

const EFFORT_WORD_RE = /\b(none|minimal|low|medium|med|high|xhigh|max)\b/g;

/** Niveaux d'effort cités dans un texte d'effort (`med` = `medium`). */
function effortWords(text: string): EffortLevel[] {
  return Array.from(text.matchAll(EFFORT_WORD_RE), (m) => (m[1] === 'med' ? 'medium' : m[1]) as EffortLevel);
}

/** Retire les code spans d'une ligne ; renvoie null si un délimiteur reste ouvert. */
function stripCodeSpans(line: string): string | null {
  let out = '';
  let i = 0;
  while (i < line.length) {
    if (line[i] !== '`') {
      out += line[i];
      i += 1;
      continue;
    }
    let n = 0;
    while (line[i + n] === '`') n += 1;
    const fence = '`'.repeat(n);
    let j = i + n;
    let close = -1;
    while (j < line.length) {
      const k = line.indexOf(fence, j);
      if (k === -1) break;
      if (line[k + n] !== '`' && line[k - 1] !== '`') {
        close = k;
        break;
      }
      j = k + 1;
      while (line[j] === '`') j += 1;
    }
    if (close === -1) return null;
    out += 'CODE';
    i = close + n;
  }
  return out;
}

function assertMarkdownWellFormed(markdown: string, context: string): void {
  const lines = markdown.split('\n');
  let tableCols: number | null = null;
  for (const [idx, line] of lines.entries()) {
    const where = `${context} l.${idx + 1}: ${line}`;
    const stripped = stripCodeSpans(line);
    expect(stripped, `backticks déséquilibrés — ${where}`).not.toBeNull();
    const boldCount = (stripped!.match(/\*\*/g) ?? []).length;
    expect(boldCount % 2, `gras déséquilibré — ${where}`).toBe(0);
    if (line.startsWith('|')) {
      const cols = stripped!.split(/(?<!\\)\|/).length - 2;
      if (tableCols === null) tableCols = cols;
      expect(cols, `colonnes de tableau — ${where}`).toBe(tableCols);
    } else {
      tableCols = null;
    }
  }
  expect(markdown, `placeholder restant — ${context}`).not.toMatch(/\{[A-Za-z_]+\}/);
  expect(markdown, `undefined/null — ${context}`).not.toMatch(/\bundefined\b|\bnull\b|\bNaN\b/);
}

function assertRoutingInvariants(config: GeneratorConfig, context: string): void {
  const r = compileGuide(config);
  const orch = r.orchestrator;
  expect(r.fileName, context).not.toBe(orch.sopFile);

  const routed: ModelSpec[] = [
    ...r.routing.flatMap((row) => (row.primary ? [row.primary, ...row.fallbacks] : [])),
    ...r.crossReview.pairs.flatMap((p) => (p.fallbackAuditor ? [p.auditor, p.fallbackAuditor] : [p.auditor])),
    ...r.leadFallbacks,
    ...(r.crossReview.criticalPrAuditor ? [r.crossReview.criticalPrAuditor] : []),
    ...r.crossReview.criticalPrOverrides.flatMap((o) => o.reviewers.map((rv) => rv.model)),
  ];
  for (const m of routed) {
    expect(getEffectiveHarness(m, orch), `${context}: ${m.id} non routable`).not.toBeNull();
    expect(r.routableModels.map((x) => x.id), context).toContain(m.id);
  }

  // Efforts affichés ⊂ supportedEfforts
  const efforts: [ModelSpec, string][] = [
    ...r.routing.flatMap((row) =>
      row.primary
        ? [
            [row.primary, row.primaryEffort] as [ModelSpec, string],
            ...row.fallbacks.map((fb) => [fb, getRecommendedEffort(fb, row.familyId)] as [ModelSpec, string]),
          ]
        : [],
    ),
    ...r.crossReview.pairs.flatMap((p) => {
      const list: [ModelSpec, string][] = [[p.auditor, p.auditorEffort]];
      if (p.fallbackAuditor && p.fallbackEffort) list.push([p.fallbackAuditor, p.fallbackEffort]);
      return list;
    }),
    ...r.leadFallbacks.map((m) => [m, getRecommendedEffort(m, 'lead')] as [ModelSpec, string]),
    ...r.crossReview.criticalPrOverrides.flatMap((o) =>
      o.reviewers.map((rv) => [rv.model, rv.effort] as [ModelSpec, string]),
    ),
  ];
  if (r.crossReview.criticalPrAuditor && r.crossReview.criticalPrEffort) {
    efforts.push([r.crossReview.criticalPrAuditor, r.crossReview.criticalPrEffort]);
  }
  if (r.leadModel) efforts.push([r.leadModel, config.leadEffort]);
  for (const [model, text] of efforts) {
    const words = effortWords(text);
    expect(words.length, `${context}: effort illisible « ${text} » (${model.id})`).toBeGreaterThan(0);
    for (const w of words) {
      expect(model.supportedEfforts, `${context}: ${model.id} effort ${w}`).toContain(w);
    }
  }

  // Auditeur jamais sur le harnais (ni la famille) du producteur — standard et critique
  const producers = new Set(r.routableModels.map((m) => getEffectiveHarness(m, orch)!));
  const providersOf = (h: HarnessId) =>
    new Set(r.routableModels.filter((m) => getEffectiveHarness(m, orch) === h).map((m) => m.provider));
  for (const p of r.crossReview.pairs) {
    for (const a of [p.auditor, p.fallbackAuditor].filter((x): x is ModelSpec => x !== null)) {
      expect(getEffectiveHarness(a, orch), context).not.toBe(p.producerHarness);
      expect(providersOf(p.producerHarness).has(a.provider), context).toBe(false);
      expect(a.scores.auditor, context).toBeGreaterThanOrEqual(governanceData.rolePreferences.minAuditorScore);
    }
  }
  const critical = r.crossReview.criticalPrAuditor;
  if (critical) {
    for (const producer of producers) {
      const override = r.crossReview.criticalPrOverrides.find((o) => o.producerHarness === producer);
      const reviewers = override ? override.reviewers.map((rv) => rv.model) : [critical];
      for (const a of reviewers) {
        expect(getEffectiveHarness(a, orch), `${context}: critique ${a.id} / ${producer}`).not.toBe(producer);
        expect(providersOf(producer).has(a.provider), context).toBe(false);
      }
    }
  }
}

describe('C3 — matrice 8 orchestrateurs × 4 presets × 2 densités', () => {
  const cases = ORCHESTRATORS.flatMap((orch) =>
    CONFIG_PRESETS.flatMap((preset) =>
      (['token-golf', 'documented'] as const).map((density) => ({
        name: `${orch.id} · ${preset.id} · ${density}`,
        config: { ...preset.config, orchestratorId: orch.id, density } satisfies GeneratorConfig,
      })),
    ),
  );

  it('couvre exactement 64 cas', () => {
    expect(ORCHESTRATORS.length).toBe(8);
    expect(CONFIG_PRESETS.length).toBe(4);
    expect(cases.length).toBe(64);
  });

  for (const { name, config } of cases) {
    it(`${name} : Markdown bien formé, invariants de routage, snapshot`, () => {
      const result = compileGuide(config);
      assertMarkdownWellFormed(result.markdown, name);
      assertRoutingInvariants(config, name);
      expect(result.markdown).toContain('**PR critique**');
      expect(result.markdown).toMatchSnapshot();
    });
  }
});

describe('C3 — ranking.ts (M-12, m-17)', () => {
  const traycer = CONFIG_PRESETS.find((p) => p.id === 'traycer-reference')!.config;
  const traycerModels = MODELS.filter((m) => traycer.enabledModelIds.includes(m.id));

  it('fige les 4 premiers des 7 rôles parmi les modèles de la V1 (hors règle d’orchestrateur)', () => {
    // Les modèles ajoutés en V3 s'insèrent dans le classement sans changer l'ordre relatif arbitré ci-dessous.
    const v1Models = MODELS.filter((m) => !['claude-opus-5-6', 'claude-sonnet-5-6'].includes(m.id));
    // Lead, Bâtisseurs, UI, Chirurgiens et Data suivent la matrice §2 du Rapport 02.
    // Joker et Auditeurs s'écartent VOLONTAIREMENT du Rapport 02 (décision utilisateur du 2026-12-22) :
    // Takt garde son ordre (Joker : Neon avant Astra ; Auditeurs : Neon en 2e).
    const top4 = Object.fromEntries(
      (['lead', 'builders', 'ui_systems', 'surgeons', 'data_scouts', 'joker', 'auditor'] as const).map((role) => [
        role,
        rankModelsForRole(role, v1Models).slice(0, 4).map((m) => m.id),
      ]),
    );
    expect(top4).toEqual({
      lead: ['claude-opus-5-5', 'claude-fable-5-2', 'gemini-4-neon', 'gpt-6.3-astra'],
      // Sol 4 -> 3 (décision utilisateur du 2026-12-26) : arrêts avant la fin du plan. DeepSeek V4.1 Flash 1214 prend la 4e place.
      builders: ['gemini-4-neon', 'gpt-6.3-astra', 'claude-sonnet-5-5', 'deepseek-v4.1-flash-1214'],
      ui_systems: ['gpt-6.3-astra', 'claude-fable-5-2', 'gemini-4-neon', 'claude-opus-5-5'],
      // Fable 5.2 : chirurgiens 4 -> 5 (fiche V2 : FrontierCode 2.0, FrontierSWE v2, CWE-bench v2).
      surgeons: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-fable-5-2', 'gemini-4-neon'],
      // Hydrogen : éclaireur 5 -> 3 (fiche V2 : Helium lui succède au même prix, GraphWalks 58,5 % contre 86,8 %).
      // DeepSeek 5 -> 4 (décision utilisateur du 2026-12-25) : 64 % d’hallucinations, aucun seuil de contexte mesuré.
      data_scouts: ['gemini-helium', 'claude-haiku-5-5', 'gpt-6-luna', 'muse-ember-1-1'],
      // Carbon 5 -> 4 (décision utilisateur du 2026-12-25) : Terminal-Bench-Science 65,7 %, derrière Fable 5.2.
      // Kimi 4 -> 2 (décision utilisateur du 2026-12-26) : Terminal-Bench-Science 34,3 %. Astra prend la 4e place.
      joker: ['claude-fable-5-2', 'gemini-4-carbon', 'gemini-4-neon', 'gpt-6.3-astra'],
      // Kimi reste à 4 (décision utilisateur du 2026-12-26) : F2 54,3 sur Kodus ; malus écarté, l'incident Vals est isolé et hors relecture.
      auditor: ['gpt-6.3-astra', 'gemini-4-neon', 'claude-opus-5-5', 'kimi-k3.1-pro'],
    });
  });

  it('Terra : UI à 2, Joker à 3 réservé à l’effort max (décision utilisateur du 2026-12-25)', () => {
    // WebDev 1694 Elo (22e sur 178) ; Terminal-Bench-Science 58,1 % à max mais 41,9 % à xhigh.
    const terra = getModelById('gpt-6.1-terra')!;
    expect(terra.scores).toMatchObject({ ui_systems: 2, joker: 3 });
    expect(getRecommendedEffort(terra, 'joker')).toBe('max (uniquement)');
  });

  it('Bâtisseurs : rolePreferences avant le contexte fiable, contexte fiable ensuite pour les non listés', () => {
    const builders = governanceData.rolePreferences.families.builders;
    const sonnet = getModelById('claude-sonnet-5-5')!;
    // Score et contexte imposés : le test porte sur la règle de départage, pas sur les notes des fiches.
    const withTie = (id: string, reliableContextK: number) => {
      const model = getModelById(id)!;
      return { ...model, reliableContextK, scores: { ...model.scores, builders: sonnet.scores.builders } };
    };
    const carbon = withTie('gemini-4-carbon', 750);
    const helium = withTie('gemini-helium', 512);
    expect(builders).toContain(sonnet.id);
    expect(builders).not.toContain(carbon.id);
    expect(carbon.reliableContextK).toBeGreaterThan(sonnet.reliableContextK ?? 0);
    expect(compareModelsForFamily('builders', sonnet, carbon)).toBeLessThan(0);
    // Deux non listés de même score : contexte fiable (Carbon 750K) avant Helium (512K)
    expect(builders).not.toContain(helium.id);
    expect(compareModelsForFamily('builders', carbon, helium)).toBeLessThan(0);
  });

  it('un seuil de contexte non documenté ne dégrade pas un modèle apte au contexte massif', () => {
    const carbon = getModelById('gemini-4-carbon')!;
    expect(handlesMassiveContext({ ...carbon, reliableContextK: null })).toBe(true);
    expect(handlesMassiveContext({ ...carbon, reliableContextK: 250 })).toBe(false);
    const incapable = { ...carbon.capabilities, massiveContext250kPlus: false };
    expect(handlesMassiveContext({ ...carbon, capabilities: incapable })).toBe(false);
  });

  it('garde les primaires du preset Traycer', () => {
    const primaries = Object.fromEntries(
      (['builders', 'ui_systems', 'surgeons', 'data_scouts', 'joker'] as const).map((f) => [
        f,
        rankModelsForRole(f, traycerModels)[0]!.id,
      ]),
    );
    expect(primaries).toEqual({
      builders: 'gemini-4-neon',
      ui_systems: 'gpt-6.3-astra',
      surgeons: 'claude-sonnet-5-6',
      data_scouts: 'gemini-helium',
      joker: 'claude-opus-5-6',
    });
    expect(selectMassiveContextJoker(traycerModels)?.id).toBe('gemini-4-carbon');
    expect(rankModelsForRole('lead', traycerModels)[0]!.id).toBe('claude-opus-5-6');
    expect(rankModelsForRole('auditor', traycerModels)[0]!.id).toBe('gpt-6.3-astra');
  });

  it('classe les 7 rôles par score décroissant, puis rolePreferences, sans muter l’entrée', () => {
    const input = [...MODELS];
    for (const role of ['lead', 'builders', 'ui_systems', 'surgeons', 'data_scouts', 'joker', 'auditor'] as const) {
      const ranked = rankModelsForRole(role, input);
      expect(ranked.length).toBe(MODELS.length);
      for (let i = 1; i < ranked.length; i += 1) {
        expect(ranked[i - 1]!.scores[role]).toBeGreaterThanOrEqual(ranked[i]!.scores[role]);
      }
    }
    expect(input.map((m) => m.id)).toEqual(MODELS.map((m) => m.id));
    // Égalité de score et de capacités -> rolePreferences.surgeons (sonnet avant opus)
    const surgeons = rankModelsForRole('surgeons', MODELS.filter((m) => ['claude-opus-5-5', 'claude-sonnet-5-5'].includes(m.id)));
    expect(surgeons.map((m) => m.id)).toEqual(['claude-sonnet-5-5', 'claude-opus-5-5']);
    expect([...MODELS].sort(compareAuditors)[0]!.scores.auditor).toBe(5);
    expect(
      compareModelsForFamily('builders', getModelById('gemini-4-neon')!, getModelById('gpt-6.3-astra')!),
    ).toBeLessThan(0);
  });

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

  it('selectLeadFallbacks : routables, hors Lead et hors harnais bloqué, effort réel affiché', () => {
    const traycerOrch = getOrchestratorById('traycer')!;
    const fallbacks = selectLeadFallbacks(traycerModels, getModelById('claude-opus-5-6'), traycerOrch);
    expect(fallbacks.map((m) => m.id)).toEqual(['gpt-6.3-astra', 'claude-sonnet-5-6']);
    for (const m of fallbacks) expect(m.harness).not.toBe('antigravity');

    const res = compileGuide({ ...traycer, singleLeadStrict: false });
    expect(res.markdown).toContain('Repli : gpt-6.3-astra (med–high) -> sonnet (high (basculer Opus 5.6 si complexe)).');
    expect(res.markdown).not.toMatch(/gpt-6\.3-astra \(high\) ->/);
  });
});

describe('C3 — Handoff (M-03)', () => {
  it('construit un gras valide pour le Lead unique', () => {
    const res = compileGuide({ ...DEFAULT_CONFIG, singleLeadStrict: true });
    const line = res.markdown.split('\n').find((l) => l.includes('Handoff'))!;
    expect(line.startsWith('- **Handoff (Lead unique — jamais délégué) :** si bloqué')).toBe(true);
    expect((line.match(/\*\*/g) ?? []).length).toBe(2);
  });

  it('construit un gras valide pour le repli autorisé (« : » dans la parenthèse)', () => {
    const res = compileGuide({ ...DEFAULT_CONFIG, singleLeadStrict: false });
    const line = res.markdown.split('\n').find((l) => l.includes('Handoff'))!;
    expect(line).toBe(
      '- **Handoff (repli autorisé : gpt-6.3-astra (med–high) -> sonnet (high (basculer Opus 5.6 si complexe))) :** avant seuil contexte ou 80 % quota, figer état en HANDOFF.md (objectif, Non-Goals, fichiers + SHA, pistes invalidées, tests, prochaine étape) puis basculer proprement sans /compact sur session corrompue.',
    );
  });
});

describe('C3 — compatibilité orchestrateur (M-04)', () => {
  it('écarte les modèles non exécutables, alerte MODEL_INCOMPATIBLE, et les retire du bloc Actifs', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      enabledModelIds: [...DEFAULT_CONFIG.enabledModelIds, 'muse-wonder-full-1.0', 'muse-ember-1-1'],
    };
    const res = compileGuide(cfg);
    expect(res.activeModels.map((m) => m.id)).toContain('muse-wonder-full-1.0');
    expect(res.routableModels.map((m) => m.id)).not.toContain('muse-wonder-full-1.0');
    expect(res.incompatibleModels.map((m) => m.id)).toEqual(['muse-wonder-full-1.0', 'muse-ember-1-1']);
    const alert = res.alerts.find((a) => a.code === 'MODEL_INCOMPATIBLE')!;
    expect(alert.severity).toBe('warning');
    expect(alert.detail).toContain('muse-wonder-full-1.0');
    expect(alert.detail).toContain('muse-ember-1-1');
    expect(res.markdown).not.toContain('muse-');
  });

  it('Grok 4.7 relit à low, en lecture seule et sans droit d’approbation (décision utilisateur du 2026-12-26)', () => {
    const duo = CONFIG_PRESETS.find((p) => p.id === 'duo-claude-codex')!.config;
    for (const density of ['token-golf', 'documented'] as const) {
      const rule = "effort high (relecture : low, en lecture seule), jamais de droit d'approbation ni de fusion";
      // Repli derrière Astra pour le code de Claude : l'effort et la consigne viennent de sa règle.
      const added = compileGuide({
        ...duo,
        density,
        enabledHarnesses: [...duo.enabledHarnesses, 'grok'],
        enabledModelIds: [...duo.enabledModelIds, 'grok-4.7'],
      });
      const pair = added.crossReview.pairs.find((p) => p.producerHarness === 'claude')!;
      expect(pair.auditor.id).toBe('gpt-6.3-astra');
      expect(pair.fallbackAuditor?.id).toBe('grok-4.7');
      expect(pair.fallbackEffort).toBe('low');
      expect(added.markdown).toContain(rule);

      // Seul relecteur possible : l'effort apparaît aussi dans la ligne Auditeurs.
      const alone = compileGuide({
        ...duo,
        density,
        enabledHarnesses: ['claude', 'grok'],
        enabledModelIds: ['claude-opus-5-6', 'grok-4.7'],
      });
      expect(alone.markdown).toContain('claude->`grok-4.7`(low)');
      expect(alone.markdown).toContain(rule);
    }
  });

  it('route via le premier harnais compatible supporté (kimi -> claude sur Conductor)', () => {
    const conductor = getOrchestratorById('conductor')!;
    const kimi = getModelById('kimi-k3.1-pro')!;
    expect(getEffectiveHarness(kimi, conductor)).toBe('claude');
    expect(getEffectiveHarness(getModelById('grok-4.7')!, conductor)).toBeNull();
    const res = compileGuide({
      ...DEFAULT_CONFIG,
      orchestratorId: 'conductor',
      density: 'documented',
      enabledModelIds: ['claude-opus-5-5', 'kimi-k3.1-pro', 'gpt-6.3-astra', 'grok-4.7'],
    });
    expect(res.markdown).toContain('- claude: claude-opus-5-5, kimi-k3.1-pro');
    expect(res.markdown).not.toContain('grok-4.7');
    // kimi tourne sous Claude Code : l'auditeur du producteur claude n'est ni claude ni Moonshot
    const claudePair = res.crossReview.pairs.find((p) => p.producerHarness === 'claude')!;
    expect(claudePair.auditor.id).toBe('gpt-6.3-astra');
  });

  it('gère le cas où plus rien n’est routable', () => {
    const res = compileGuide({
      ...DEFAULT_CONFIG,
      enabledModelIds: ['muse-wonder-full-1.0', 'muse-ember-1-1'],
      leadModelId: 'muse-wonder-full-1.0',
    });
    expect(res.routableModels).toEqual([]);
    expect(res.routing.every((r) => r.primary === null)).toBe(true);
    expect(res.leadFallbacks).toEqual([]);
    expect(res.crossReview.possible).toBe(false);
    const alert = res.alerts.find((a) => a.code === 'MODEL_INCOMPATIBLE')!;
    expect(alert.severity).toBe('critical');
    expect(res.markdown).toContain('Aucun modèle routable sur Traycer');
    assertMarkdownWellFormed(res.markdown, 'aucun routable');
    expect(res.markdown.trimEnd().endsWith('<!-- AUTO-MODELS-END -->')).toBe(true);
  });
});

describe('C3 — auditeurs (M-05, M-06)', () => {
  it('suit auditorByProducer avec la pile complète', () => {
    const res = compileGuide(DEFAULT_CONFIG);
    const byProducer = Object.fromEntries(
      res.crossReview.pairs.map((p) => [p.producerHarness, [p.auditor.id, p.auditorEffort.split(' ')[0]]]),
    );
    expect(byProducer).toEqual({
      claude: ['gemini-4-neon', 'medium–high'],
      codex: ['claude-opus-5-6', 'high'],
      antigravity: ['gpt-6.3-astra', 'high'],
    });
  });

  it('affiche l’auditeur PR critique et le double avis §3.3 dans les deux densités', () => {
    for (const density of ['token-golf', 'documented'] as const) {
      const res = compileGuide({ ...DEFAULT_CONFIG, density });
      expect(res.crossReview.criticalPrAuditor?.id).toBe(governanceData.rolePreferences.criticalPr.primary);
      expect(res.crossReview.criticalPrHarness).toBe('codex');
      expect(res.crossReview.criticalPrOverrides).toHaveLength(1);
      const override = res.crossReview.criticalPrOverrides[0]!;
      expect(override.producerHarness).toBe('codex');
      expect(override.reviewers.map((r) => r.model.id)).toEqual(['claude-opus-5-6', 'gemini-4-neon']);
      const row = res.markdown.split('\n').find((l) => l.includes('**PR critique**'))!;
      expect(row).toContain('gpt-6.3-astra');
      expect(row).toContain('codex->double avis');
    }
  });

  it('remplace l’auditeur critique absent par le meilleur auditeur et protège son harnais', () => {
    const res = compileGuide({
      ...DEFAULT_CONFIG,
      enabledHarnesses: ['claude', 'antigravity'],
      enabledModelIds: ['claude-opus-5-5', 'claude-sonnet-5-5', 'gemini-4-neon', 'gemini-4-carbon'],
    });
    expect(res.crossReview.criticalPrAuditor?.id).toBe('gemini-4-neon');
    expect(res.crossReview.criticalPrOverrides).toEqual([
      {
        producerHarness: 'antigravity',
        reviewers: [{ model: getModelById('claude-opus-5-5'), effort: getModelById('claude-opus-5-5')!.recommendedEfforts.auditor }],
        humanReviewOnly: false,
      },
    ]);
  });

  it('refuse un auditeur sous minAuditorScore : revue humaine + CI et alerte WEAK_AUDITOR', () => {
    const weakOnly = compileGuide({
      ...DEFAULT_CONFIG,
      enabledHarnesses: ['claude', 'codex'],
      enabledModelIds: ['claude-haiku-5-5', 'gpt-6-luna'],
      leadModelId: 'claude-haiku-5-5',
    });
    expect(weakOnly.crossReview.possible).toBe(false);
    expect(weakOnly.crossReview.humanReviewProducers.map((p) => p.reason)).toEqual(['weak-auditor', 'weak-auditor']);
    expect(weakOnly.alerts.some((a) => a.code === 'WEAK_AUDITOR')).toBe(true);
    expect(weakOnly.markdown).toContain('Aucun auditeur ≥ 3/5');
    expect(weakOnly.crossReview.criticalPrAuditor).toBeNull();

    const mixed = compileGuide({
      ...DEFAULT_CONFIG,
      enabledHarnesses: ['claude', 'codex'],
      enabledModelIds: ['claude-opus-5-5', 'gpt-6-luna'],
    });
    expect(mixed.crossReview.pairs.map((p) => [p.producerHarness, p.auditor.id])).toEqual([['codex', 'claude-opus-5-5']]);
    expect(mixed.markdown).toContain('claude->revue humaine + CI');
    const weak = mixed.alerts.find((a) => a.code === 'WEAK_AUDITOR')!;
    expect(weak.title).toContain('claude');
    expect(weak.detail).toContain('gpt-6-luna (1/5)');
  });

  it('garde computeCrossReviewMatrix(activeModels) valide sans orchestrateur', () => {
    const matrix = computeCrossReviewMatrix(MODELS.filter((m) => m.harness === 'claude'));
    expect(matrix.possible).toBe(false);
    expect(matrix.criticalPrAuditor).toBeNull();
  });
});

describe('C3 — commande Done Checks et chaînes libres (M-08, m-02)', () => {
  it.each([
    ['vide', ''],
    ['espaces', '   '],
    ['retour ligne', 'npm test\nrm -rf /'],
    ['CR', 'npm test\rrm'],
    ['séparateur de ligne Unicode', 'npm test\u2028rm'],
    ['séparateur de paragraphe', 'npm test\u2029rm'],
    ['NEL', 'npm test\u0085rm'],
    ['tabulation', 'npm\ttest'],
    ['NUL', 'npm\u0000test'],
    ['bidi RLO', 'npm test \u202Eesrever'],
    ['isolat bidi', 'npm \u2066test\u2069'],
    ['largeur nulle', 'npm\u200Btest'],
    ['triple backtick', 'echo ```js'],
    ['trop longue', `npm run ${'x'.repeat(MAX_DONE_CHECKS_CMD_LENGTH)}`],
    ['non textuelle', 42],
  ])('remplace une commande invalide (%s) par la commande par défaut', (_label, raw) => {
    const res = sanitizeDoneChecksCmd(raw);
    expect(res.value).toBe(DEFAULT_DONE_CHECKS_CMD);
    expect(res.warnings).toHaveLength(1);
    expect(res.warnings[0]).toMatch(/^Commande Done Checks /);
  });

  it('conserve une commande valide (Unicode, backticks simples, $&)', () => {
    for (const cmd of ['npm run vérif && npm test', 'echo `date`', 'echo $& $1 $$ $\'', 'x'.repeat(MAX_DONE_CHECKS_CMD_LENGTH)]) {
      expect(sanitizeDoneChecksCmd(`  ${cmd}  `)).toEqual({ value: cmd, warnings: [] });
    }
  });

  it('toInlineCode choisit un délimiteur plus long que le contenu', () => {
    expect(toInlineCode('abc')).toBe('`abc`');
    expect(toInlineCode('a`b')).toBe('``a`b``');
    expect(toInlineCode('`a')).toBe('`` `a ``');
    expect(toInlineCode('a``b```c')).toBe('````a``b```c````');
    expect(toInlineCode(' a ')).toBe('`  a  `');
    expect(toInlineCode('a\nb')).toBe('`a b`');
    expect(toInlineCode('')).toBe('` `');
  });

  it('compileGuide assainit toujours, même sans normalizeConfig', () => {
    for (const density of ['token-golf', 'documented'] as const) {
      const res = compileGuide({ ...DEFAULT_CONFIG, density, customDoneChecksCmd: 'npm test\n```\n# injecté' });
      expect(res.markdown).toContain(toInlineCode(DEFAULT_DONE_CHECKS_CMD));
      expect(res.markdown).not.toContain('injecté');
      expect(res.configWarnings).toHaveLength(1);
      expect(res.alerts.some((a) => a.code === 'DONE_CMD_INVALID')).toBe(true);
      assertMarkdownWellFormed(res.markdown, `cmd hostile ${density}`);
    }
  });

  it('insère $&, $1 et les backticks littéralement (fonction de remplacement)', () => {
    for (const density of ['token-golf', 'documented'] as const) {
      const cmd = 'echo $& $1 $` $\' $$';
      const special = compileGuide({ ...DEFAULT_CONFIG, density, customDoneChecksCmd: cmd });
      expect(toInlineCode(cmd)).toBe('``echo $& $1 $` $\' $$``');
      expect(special.markdown).toContain('``echo $& $1 $` $\' $$``');
      assertMarkdownWellFormed(special.markdown, `dollar ${density}`);

      const ticks = compileGuide({ ...DEFAULT_CONFIG, density, customDoneChecksCmd: 'echo `date`' });
      expect(ticks.markdown).toContain('`` echo `date` ``');
      assertMarkdownWellFormed(ticks.markdown, `backticks ${density}`);
    }
  });

  it('neutralise un leadModelId inconnu et hostile', () => {
    for (const density of ['token-golf', 'documented'] as const) {
      const res = compileGuide({ ...DEFAULT_CONFIG, density, leadModelId: 'evil`**|\n# injecté [x](javascript:alert(1))' });
      expect(res.markdown.split('\n').some((l) => l.startsWith('# injecté'))).toBe(false);
      expect(res.markdown).not.toContain('[x](');
      expect(res.alerts.find((a) => a.code === 'LEAD_DISABLED')!.detail).not.toContain('\n');
      assertMarkdownWellFormed(res.markdown, `lead hostile ${density}`);
    }
  });
});

describe('C3 — corrections (efforts, updatedAt, métriques)', () => {
  it('ne perd plus les consignes d’effort entre parenthèses en Token-Golf', () => {
    const res = compileGuide(DEFAULT_CONFIG);
    expect(res.markdown).toContain('opus (high (low/med triage ; xhigh non monotone en review))');
    expect(res.markdown).toContain('`gemini-neon` (high (med si tâche cadrée))');
  });

  it('retire updatedAt de l’en-tête documenté et le place en pied de document', () => {
    const date = governanceData.updatedAt;
    const withBlock = compileGuide({ ...DEFAULT_CONFIG, density: 'documented' });
    const header = withBlock.markdown.split('\n').slice(0, 3).join('\n');
    expect(header).not.toContain(date);
    expect(withBlock.markdown.indexOf(date)).toBeGreaterThan(withBlock.markdown.indexOf('<!-- AUTO-MODELS-START'));
    expect(withBlock.markdown.trimEnd().endsWith('<!-- AUTO-MODELS-END -->')).toBe(true);

    const noBlock = compileGuide({ ...DEFAULT_CONFIG, density: 'documented', includeAutoModelsBlock: false });
    expect(noBlock.markdown).not.toContain('AUTO-MODELS');
    expect(noBlock.markdown.trimEnd().endsWith(`*Données SSOT : ${date}*`)).toBe(true);
    expect(noBlock.markdown.split(date).length).toBe(2);
  });
});

describe('C3 — config v1.1, normalizeConfig (M-10)', () => {
  const ctx: ProjectContext = {
    projectName: 'Demo',
    stackSummary: 'TS',
    keyPaths: 'src/',
    nonGoals: 'aucun',
    sopTarget: 'CLAUDE.md',
  };

  it('aligne ProjectContext sur ProjectContextInput de companion.ts', () => {
    expectTypeOf<ProjectContext>().toEqualTypeOf<ProjectContextInput>();
    expect(ProjectContextSchema.parse(DEFAULT_PROJECT_CONTEXT)).toEqual(DEFAULT_PROJECT_CONTEXT);
  });

  it('accepte 1.0 et 1.1, garde les presets en 1.0', () => {
    for (const p of CONFIG_PRESETS) expect(p.config.version).toBe('1.0');
    expect(GeneratorConfigSchema.parse({ ...DEFAULT_CONFIG, version: '1.1', projectContext: ctx }).version).toBe('1.1');
    expect(() => GeneratorConfigSchema.parse({ ...DEFAULT_CONFIG, version: '2.0' })).toThrow();
  });

  it('borne projectContext et impose sopTarget en enum', () => {
    expect(() =>
      GeneratorConfigSchema.parse({ ...DEFAULT_CONFIG, projectContext: { ...ctx, projectName: 'x'.repeat(121) } }),
    ).toThrow();
    expect(() =>
      GeneratorConfigSchema.parse({ ...DEFAULT_CONFIG, projectContext: { ...ctx, nonGoals: 'x'.repeat(2001) } }),
    ).toThrow();
    expect(() =>
      GeneratorConfigSchema.parse({ ...DEFAULT_CONFIG, projectContext: { ...ctx, sopTarget: 'README.md' } }),
    ).toThrow();
  });

  it('préserve 1.0 sans projectContext et produit 1.1 avec', () => {
    const plain = normalizeConfig(DEFAULT_CONFIG);
    expect(plain).toEqual({ config: DEFAULT_CONFIG, warnings: [] });
    const withCtx = normalizeConfig({ ...DEFAULT_CONFIG, projectContext: ctx });
    expect(withCtx.config.version).toBe('1.1');
    expect(withCtx.config.projectContext).toEqual(ctx);
    expect(normalizeConfig({ ...DEFAULT_CONFIG, version: '1.1' }).config.version).toBe('1.0');
  });

  it('lève une erreur si la structure est invalide', () => {
    expect(() => normalizeConfig(null)).toThrow();
    expect(() => normalizeConfig({ ...DEFAULT_CONFIG, enabledModelIds: 'x' })).toThrow();
    expect(() => normalizeConfig({ ...DEFAULT_CONFIG, leadEffort: 'ultra' })).toThrow();
  });

  it('signale et retire les modèles inconnus et les doublons', () => {
    const { config, warnings } = normalizeConfig({
      ...DEFAULT_CONFIG,
      enabledModelIds: ['claude-opus-5-5', 'ghost-model', 'claude-opus-5-5', 'gpt-6.3-astra'],
    });
    expect(config.enabledModelIds).toEqual(['claude-opus-5-5', 'gpt-6.3-astra']);
    expect(warnings).toEqual([
      'Modèle(s) inconnu(s) retiré(s) : « ghost-model ».',
      'Modèle(s) en double retiré(s) : « claude-opus-5-5 ».',
    ]);
  });

  it('remplace orchestrateur et Lead inconnus par un défaut explicite', () => {
    const { config, warnings } = normalizeConfig({
      ...DEFAULT_CONFIG,
      orchestratorId: 'nope',
      leadModelId: 'ghost-lead',
      enabledModelIds: ['gemini-4-neon', 'gpt-6.3-astra'],
    });
    expect(config.orchestratorId).toBe(ORCHESTRATORS[0]!.id);
    // Neon (antigravity) est bloqué en Lead sur Traycer -> Astra
    expect(config.leadModelId).toBe('gpt-6.3-astra');
    expect(warnings).toContain('Orchestrateur inconnu « nope » : remplacé par « traycer » (Traycer).');
    expect(warnings).toContain('Modèle Lead inconnu « ghost-lead » : remplacé par « gpt-6.3-astra ».');
  });

  it('assainit la commande et les libellés hostiles dans les avertissements', () => {
    const { config, warnings } = normalizeConfig({
      ...DEFAULT_CONFIG,
      leadModelId: 'x\n**bold**`',
      customDoneChecksCmd: 'a\u202Eb',
    });
    expect(config.customDoneChecksCmd).toBe(DEFAULT_DONE_CHECKS_CMD);
    expect(warnings.join('\n')).not.toMatch(/\*\*|`x|\u202E/);
    expect(warnings.some((w) => w.includes('bidirectionnel'))).toBe(true);
  });

  it('parseConfigJsonWithWarnings renvoie config et avertissements', () => {
    const json = JSON.stringify({ ...DEFAULT_CONFIG, enabledModelIds: [...DEFAULT_CONFIG.enabledModelIds, 'ghost'] });
    const res = parseConfigJsonWithWarnings(json);
    expect(res.config.enabledModelIds).toEqual(DEFAULT_CONFIG.enabledModelIds);
    expect(res.warnings).toHaveLength(1);
    expect(parseConfigJson(json)).toEqual(res.config);
  });
});

describe('C3 — état URL (M-11)', () => {
  const ctx: ProjectContext = {
    projectName: 'Secret Corp',
    stackSummary: 'TS',
    keyPaths: 'src/',
    nonGoals: 'ne rien fuiter',
    sopTarget: 'AGENTS.md',
  };
  const withCtx: GeneratorConfig = { ...DEFAULT_CONFIG, version: '1.1', projectContext: ctx };
  const rawJsonOf = (hash: string) =>
    new TextDecoder().decode(
      Uint8Array.from(
        atob(hash.replace('#config=', '').replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil((hash.length - 8) / 4) * 4, '=')),
        (c) => c.charCodeAt(0),
      ),
    );

  it('n’inclut JAMAIS projectContext sans opt-in', () => {
    const hash = encodeConfigToHash(withCtx);
    expect(rawJsonOf(hash)).not.toContain('projectContext');
    expect(rawJsonOf(hash)).not.toContain('Secret Corp');
    const decoded = decodeConfigFromHash(hash);
    expect(decoded.config?.projectContext).toBeUndefined();
    expect(decoded.config?.version).toBe('1.0');

    const url = buildShareableUrl(withCtx, 'https://takt.example/app#x');
    expect(url.startsWith('https://takt.example/app#config=')).toBe(true);
    expect(rawJsonOf(url.slice(url.indexOf('#')))).not.toContain('Secret Corp');
  });

  it('inclut projectContext avec opt-in explicite (v1.1)', () => {
    const decoded = decodeConfigFromHash(encodeConfigToHash(withCtx, true));
    expect(decoded.error).toBeNull();
    expect(decoded.config).toEqual(withCtx);
    const url = buildShareableUrl(withCtx, 'https://takt.example/', true);
    expect(decodeConfigFromHash(url.slice(url.indexOf('#'))).config?.projectContext).toEqual(ctx);
  });

  it('normalise le lien et renvoie des avertissements', () => {
    const hostile = { ...DEFAULT_CONFIG, enabledModelIds: ['ghost', 'claude-opus-5-5'], customDoneChecksCmd: 'x\ny' };
    const json = JSON.stringify(hostile);
    const hash = `#config=${btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
    const decoded = decodeConfigFromHash(hash);
    expect(decoded.error).toBeNull();
    expect(decoded.config?.enabledModelIds).toEqual(['claude-opus-5-5']);
    expect(decoded.config?.customDoneChecksCmd).toBe(DEFAULT_DONE_CHECKS_CMD);
    expect(decoded.warnings).toHaveLength(2);
    expect(decodeConfigFromHash(encodeConfigToHash(DEFAULT_CONFIG)).warnings).toEqual([]);
  });

  it('borne la taille du hash et distingue les erreurs', () => {
    const huge = decodeConfigFromHash(`#config=${'A'.repeat(MAX_CONFIG_HASH_LENGTH + 1)}`);
    expect(huge.config).toBeNull();
    expect(huge.error).toContain('trop volumineux');
    expect('warnings' in huge).toBe(false);

    const badSchema = decodeConfigFromHash(`#config=${btoa('{"version":"9.9"}')}`);
    expect(badSchema.error).toContain('schéma');
    expect(decodeConfigFromHash('#other=1')).toEqual({ config: null, error: null });
  });
});

describe('C3 — harnais déconseillés en Lead : rétrogradés, pas exclus', () => {
  const paseo = getOrchestratorById('paseo')!;
  const opus = getModelById('claude-opus-5-6')!;
  const pick = (ids: readonly string[]) => MODELS.filter((m) => ids.includes(m.id));
  const discouragedOn = (orch: Orchestrator) =>
    new Set(orch.forbiddenLeadHarnesses.filter((f) => f.severity === 'warning').map((f) => f.harness));
  /** Ancienne règle (avant rétrogradation) : seuls les harnais bloqués sont exclus. */
  const legacyFallbacks = (models: readonly ModelSpec[], orch: Orchestrator) => {
    const blocked = new Set(orch.forbiddenLeadHarnesses.filter((f) => f.severity === 'block').map((f) => f.harness));
    return rankModelsForRole(
      'lead',
      models.filter((m) => {
        const h = getEffectiveHarness(m, orch);
        return m.id !== opus.id && h !== null && !blocked.has(h);
      }),
    ).slice(0, 2);
  };

  it('la règle est portée par les données (Codex en warning sur Paseo)', () => {
    expect(Array.from(discouragedOn(paseo))).toEqual(['codex']);
  });

  it('Paseo, Claude + Codex + Antigravity : Codex passe après les autres, ordre interne inchangé', () => {
    const models = pick(CONFIG_PRESETS.find((p) => p.id === 'paseo-team-documented')!.config.enabledModelIds);
    expect(legacyFallbacks(models, paseo).map((m) => m.id)).toEqual(['gemini-4-neon', 'gpt-6.3-astra']);
    expect(selectLeadFallbacks(models, opus, paseo).map((m) => m.id)).toEqual(['gemini-4-neon', 'claude-sonnet-5-6']);

    const ranked = rankLeadCandidates(models, paseo);
    const isCodex = (m: ModelSpec) => getEffectiveHarness(m, paseo) === 'codex';
    // Parmi les Leads non faibles, Codex passe après tous les autres (les faibles suivent, cf. isWeakLead).
    const strong = ranked.filter((m) => !isWeakLead(m));
    const firstCodex = strong.findIndex(isCodex);
    expect(firstCodex).toBeGreaterThan(0);
    expect(strong.slice(firstCodex).every(isCodex)).toBe(true);
    const byLead = rankModelsForRole('lead', models);
    expect(ranked.filter((m) => !isCodex(m))).toEqual(byLead.filter((m) => !isCodex(m)));
    expect(ranked.filter(isCodex)).toEqual(byLead.filter(isCodex));
  });

  it('Paseo, Claude + Codex seulement : Codex reste proposé faute d’autres candidats', () => {
    expect(selectLeadFallbacks(pick(['claude-opus-5-6', 'claude-sonnet-5-6', 'gpt-6.3-astra', 'gpt-6.2-sol']), opus, paseo).map((m) => m.id)).toEqual([
      'claude-sonnet-5-6',
      'gpt-6.3-astra',
    ]);
    expect(selectLeadFallbacks(pick(['claude-opus-5-6', 'gpt-6.3-astra', 'gpt-6.2-sol']), opus, paseo).map((m) => m.id)).toEqual([
      'gpt-6.3-astra',
      'gpt-6.2-sol',
    ]);
    const guide = compileGuide({
      ...DEFAULT_CONFIG,
      orchestratorId: 'paseo',
      singleLeadStrict: false,
      enabledHarnesses: ['claude', 'codex'],
      enabledModelIds: ['claude-opus-5-6', 'gpt-6.3-astra', 'gpt-6.2-sol'],
    });
    expect(guide.markdown).toContain('Repli : gpt-6.3-astra (med–high) -> gpt-6.2-sol (high (xhigh arbitrage multi-étapes)).');
  });

  it('ne change rien sur les orchestrateurs sans harnais déconseillé', () => {
    const stacks = [MODELS, ...CONFIG_PRESETS.map((p) => pick(p.config.enabledModelIds))];
    const unaffected = ORCHESTRATORS.filter((o) => discouragedOn(o).size === 0);
    expect(unaffected.map((o) => o.id)).not.toContain('paseo');
    expect(unaffected.length).toBe(ORCHESTRATORS.length - 1);
    for (const orch of unaffected) {
      for (const models of stacks) {
        expect(selectLeadFallbacks(models, opus, orch).map((m) => m.id), orch.id).toEqual(
          legacyFallbacks(models, orch).map((m) => m.id),
        );
      }
    }
  });

  it('applique la même règle au Lead par défaut de normalizeConfig', () => {
    const { config } = normalizeConfig({
      ...DEFAULT_CONFIG,
      orchestratorId: 'paseo',
      leadModelId: 'ghost-lead',
      enabledModelIds: ['gpt-6.3-astra', 'gemini-4-neon'],
    });
    expect(config.leadModelId).toBe('gemini-4-neon');
    const codexOnly = normalizeConfig({
      ...DEFAULT_CONFIG,
      orchestratorId: 'paseo',
      leadModelId: 'ghost-lead',
      enabledModelIds: ['gpt-6.3-astra'],
    });
    expect(codexOnly.config.leadModelId).toBe('gpt-6.3-astra');
  });

  it('ne place jamais un Lead faible (isWeakLead) devant un Lead non faible : Paseo × preset duo', () => {
    const duo = pick(CONFIG_PRESETS.find((p) => p.id === 'duo-claude-codex')!.config.enabledModelIds);
    expect(selectLeadFallbacks(duo, opus, paseo).map((m) => m.id)).toEqual(['claude-sonnet-5-6', 'gpt-6.3-astra']);

    // 4 groupes : non faible autorisé, non faible déconseillé, faible autorisé, faible déconseillé
    const ranked = rankLeadCandidates(duo, paseo);
    expect(ranked.map((m) => m.id)).toEqual([
      'claude-opus-5-6',
      'claude-sonnet-5-6',
      'gpt-6.3-astra',
      'claude-haiku-5-5',
      // Sol 3 -> 2 en Lead (décision utilisateur du 2026-12-26) : il rejoint les Leads faibles.
      'gpt-6.2-sol',
      'gpt-6-luna',
    ]);
    const group = (m: ModelSpec) =>
      (isWeakLead(m) ? 2 : 0) + (getEffectiveHarness(m, paseo) === 'codex' ? 1 : 0);
    const groups = ranked.map(group);
    expect(groups).toEqual([...groups].sort((a, b) => a - b));
    const byLead = rankModelsForRole('lead', duo);
    for (const g of [0, 1, 2, 3]) {
      expect(ranked.filter((m) => group(m) === g)).toEqual(byLead.filter((m) => group(m) === g));
    }
    // Rien n'est exclu
    expect(ranked).toHaveLength(duo.length);
  });

  it('isWeakLead est le seuil de LEAD_WEAK_ROLE', () => {
    for (const m of MODELS) {
      const alerts = compileGuide({
        ...DEFAULT_CONFIG,
        enabledModelIds: [...DEFAULT_CONFIG.enabledModelIds, m.id],
        leadModelId: m.id,
        leadEffort: m.defaultEffort,
      }).alerts;
      expect(alerts.some((a) => a.code === 'LEAD_WEAK_ROLE'), m.id).toBe(isWeakLead(m));
    }
    const source = readFileSync(fileURLToPath(new URL('./analyzer.ts', import.meta.url)), 'utf8');
    expect(source).not.toMatch(/scores\.lead\s*<=/);
  });

  it('normalizeConfig sur Paseo avec haiku + astra et Lead inconnu -> gpt-6.3-astra', () => {
    const { config } = normalizeConfig({
      ...DEFAULT_CONFIG,
      orchestratorId: 'paseo',
      leadModelId: 'ghost-lead',
      enabledModelIds: ['claude-haiku-5-5', 'gpt-6.3-astra'],
    });
    expect(config.leadModelId).toBe('gpt-6.3-astra');
  });

  it('applique la même règle à la remédiation LEAD_WEAK_ROLE', () => {
    const base = CONFIG_PRESETS.find((p) => p.id === 'paseo-team-documented')!.config;
    const onPaseo = compileGuide({ ...base, leadModelId: 'claude-haiku-5-5' }).alerts.find((a) => a.code === 'LEAD_WEAK_ROLE')!;
    expect(onPaseo.remediation).toBe(
      'Privilégiez claude-opus-5-6 (medium (high archi/ambigu)), gemini-4-neon (high) ou claude-sonnet-5-6 (high (basculer Opus 5.6 si complexe)).',
    );
    const onTraycer = compileGuide({ ...DEFAULT_CONFIG, leadModelId: 'gpt-6-luna', leadEffort: 'high' }).alerts.find(
      (a) => a.code === 'LEAD_WEAK_ROLE',
    )!;
    expect(onTraycer.remediation).toBe(
      'Privilégiez claude-opus-5-6 (medium (high archi/ambigu)), gpt-6.3-astra (medium–high) ou claude-sonnet-5-6 (high (basculer Opus 5.6 si complexe)).',
    );
  });
});

/** Exécute `run` avec des champs de modèles remplacés (données construites), puis restaure. */
function withPatchedModels<T>(patch: (model: ModelSpec) => Partial<ModelSpec>, run: () => T): T {
  const originals = MODELS.map((m) => ({ model: m, copy: { ...m } }));
  try {
    for (const m of MODELS) Object.assign(m, patch(m));
    return run();
  } finally {
    for (const { model, copy } of originals) Object.assign(model, copy);
  }
}

const DENSITIES = ['token-golf', 'documented'] as const;
const count = (text: string, needle: string) => text.split(needle).length - 1;

describe('règles injectables (`compactLimit` = `injectableRule`)', () => {
  const marker = (m: ModelSpec) => `REGLE<${m.id}>`;
  const marked = (run: () => void) => withPatchedModels((m) => ({ compactLimit: marker(m) }), run);

  it.each(DENSITIES)('%s : chaque modèle actif et routable une seule fois, les autres aucune', (density) => {
    marked(() => {
      for (const preset of CONFIG_PRESETS) {
        // Tout modèle non supporté par l'orchestrateur est aussi coché : il ne doit rien apporter.
        const orchestrator = getOrchestratorById(preset.config.orchestratorId)!;
        const incompatible = MODELS.filter((m) => getEffectiveHarness(m, orchestrator) === null);
        const config = {
          ...preset.config,
          density,
          selectiveLimitsOnly: true,
          enabledModelIds: [...preset.config.enabledModelIds, ...incompatible.map((m) => m.id)],
        };
        const res = compileGuide(config);
        const routable = new Set(res.routableModels.map((m) => m.id));
        expect(routable.size).toBeGreaterThan(0);
        for (const m of MODELS) {
          expect(count(res.markdown, marker(m)), `${preset.id} ${m.id}`).toBe(routable.has(m.id) ? 1 : 0);
        }
      }
    });
  });

  it.each(DENSITIES)('%s : Lead en tête, limites après la matrice, AUTO-MODELS en queue', (density) => {
    marked(() => {
      const { markdown, routableModels } = compileGuide({ ...DEFAULT_CONFIG, density });
      const matrix = markdown.indexOf('| Famille & Tâches |');
      const autoModels = markdown.indexOf('<!-- AUTO-MODELS-START');
      const leadSection = markdown.indexOf(density === 'token-golf' ? '## Lead & règles' : '## 1. Souveraineté Lead');
      expect(leadSection).toBeGreaterThan(-1);
      expect(leadSection).toBeLessThan(matrix);
      for (const m of routableModels) {
        expect(markdown.indexOf(marker(m))).toBeGreaterThan(matrix);
        expect(markdown.indexOf(marker(m))).toBeLessThan(autoModels);
      }
      expect(markdown.trimEnd().endsWith('<!-- AUTO-MODELS-END -->')).toBe(true);
    });
  });

  it('token-golf : budget tenu même avec des règles à la longueur maximale du schéma (220)', () => {
    const compileWithRules = (length: number) =>
      withPatchedModels(
        () => ({ compactLimit: 'r'.repeat(length) }),
        () => compileGuide(DEFAULT_CONFIG),
      );
    const short = compileWithRules(1);
    const long = compileWithRules(220);
    const rules = long.routableModels.length;
    // Aucune ligne ni enveloppe en plus : seules les règles elles-mêmes pèsent, une fois chacune.
    expect(long.metrics.lineCount).toBe(short.metrics.lineCount);
    expect(long.metrics.byteSize - short.metrics.byteSize).toBe(rules * 219);
    expect(long.metrics.estimatedTokensO200k).toBeLessThanOrEqual(
      governanceData.healthThresholds.orchestratorTokens.amberMax,
    );
  });
});

describe('alertes de bugs hors `.md`', () => {
  const bug = (m: ModelSpec, harness: HarnessId) => ({
    id: `test-${m.id}`,
    ref: `acme/cli#${MODELS.indexOf(m) + 1}`,
    url: 'https://github.com/acme/cli/issues/1',
    harness,
    severity: 'critical' as const,
    status: 'open' as const,
    symptom: `SYMPTOME<${m.id}>`,
    workaround: `CONTOURNEMENT<${m.id}>`,
    lastCheckedAt: '2026-12-25',
  });

  it('le guide compilé est identique avec et sans bugs ouverts, pour chaque preset et densité', () => {
    for (const preset of CONFIG_PRESETS) {
      for (const density of DENSITIES) {
        const config = { ...preset.config, density };
        const orchestrator = getOrchestratorById(config.orchestratorId)!;
        const without = withPatchedModels(
          () => ({ harnessBugs: [] }),
          () => compileGuide(config),
        );
        const withBugs = withPatchedModels(
          (m) => {
            const harness = getEffectiveHarness(m, orchestrator);
            return { harnessBugs: harness ? [bug(m, harness)] : [] };
          },
          () => compileGuide(config),
        );
        expect(withBugs.alerts.some((a) => a.code === 'HARNESS_BUG_OPEN')).toBe(true);
        expect(withBugs.alerts.some((a) => a.code === 'HARNESS_BUG_OPEN' && a.severity === 'critical')).toBe(false);
        expect(withBugs.markdown).toBe(without.markdown);
      }
    }
  });
});

describe('Presets sur Opus 5.6 et Sonnet 5.6', () => {
  /** Configuration d’un preset telle qu’elle était partagée avant le passage aux 5.6. */
  const before56 = (config: (typeof CONFIG_PRESETS)[number]['config']) =>
    JSON.parse(JSON.stringify(config).replaceAll('opus-5-6', 'opus-5-5').replaceAll('sonnet-5-6', 'sonnet-5-5')) as typeof config;

  it.each(CONFIG_PRESETS)('$id : modèles existants, Lead autorisé, aucune alerte critique', ({ config }) => {
    for (const id of config.enabledModelIds) expect(getModelById(id), id).toBeDefined();
    expect(config.enabledModelIds).not.toContain('claude-opus-5-5');
    expect(config.enabledModelIds).not.toContain('claude-sonnet-5-5');
    expect(config.enabledModelIds).toContain(config.leadModelId);
    const result = compileGuide(config);
    const orch = getOrchestratorById(config.orchestratorId)!;
    const leadHarness = getEffectiveHarness(result.leadModel!, orch)!;
    expect(orch.forbiddenLeadHarnesses.map((f) => f.harness)).not.toContain(leadHarness);
    expect(result.alerts.filter((a) => a.severity === 'critical')).toEqual([]);
  });

  it('le marqueur inReferencePreset désigne exactement les modèles du preset de référence', () => {
    const marked = MODELS.filter((m) => m.inReferencePreset).map((m) => m.id);
    expect(marked.sort()).toEqual([...REFERENCE_TRAYCER_MODEL_IDS].sort());
  });

  it.each(CONFIG_PRESETS)('$id : un ancien lien ou export en 5.5 garde exactement ses modèles et son Lead', ({ config }) => {
    const old = before56(config);
    expect(old.leadModelId).toBe('claude-opus-5-5');
    const fromLink = decodeConfigFromHash(encodeConfigToHash(old));
    expect(fromLink.warnings).toEqual([]);
    expect(fromLink.config).toEqual(old);
    expect(parseConfigJson(serializeConfig(old))).toEqual(old);
    expect(compileGuide(fromLink.config!).activeModels.map((m) => m.id).sort()).toEqual([...old.enabledModelIds].sort());
  });

  // Valeurs relevées sur les presets 5.5, avant le passage aux 5.6 ; dans Paseo, Astra remplace Kimi en 2e repli du Joker
  // depuis que Kimi y est noté 2 ; dans le duo, Sol quitte les replis des Bâtisseurs et de Data et passe 1er repli du Joker
  // depuis sa revue (décisions utilisateur du 2026-12-26) :
  // replis Lead | familles « principal>repli,repli » | auditeurs « producteur>auditeur,repli » | double avis PR critique.
  const ROUTING_55: Record<string, string[]> = {
    'traycer-reference': [
      'gpt-6.3-astra,claude-sonnet-5-5',
      'gemini-4-neon>gpt-6.3-astra,claude-sonnet-5-5 gpt-6.3-astra>gemini-4-neon,claude-opus-5-5 claude-sonnet-5-5>claude-opus-5-5,gemini-4-neon gemini-helium>claude-haiku-5-5,gpt-6-luna gemini-4-carbon>gemini-4-neon,gpt-6.3-astra',
      'claude>gemini-4-neon,gpt-6.3-astra codex>claude-opus-5-5,gemini-4-neon antigravity>gpt-6.3-astra,claude-opus-5-5',
      'codex>claude-opus-5-5,gemini-4-neon',
    ],
    'paseo-team-documented': [
      'gemini-4-neon,claude-sonnet-5-5',
      'gemini-4-neon>gpt-6.3-astra,claude-sonnet-5-5 gpt-6.3-astra>gemini-4-neon,claude-opus-5-5 claude-sonnet-5-5>claude-opus-5-5,gemini-4-neon gemini-helium>claude-haiku-5-5,gpt-6-luna gemini-4-carbon>gemini-4-neon,gpt-6.3-astra',
      'claude>gemini-4-neon,gpt-6.3-astra codex>claude-opus-5-5,gemini-4-neon antigravity>gpt-6.3-astra,claude-opus-5-5 kimi>gpt-6.3-astra,claude-opus-5-5',
      'codex>claude-opus-5-5,gemini-4-neon',
    ],
    'ao-ci-pipeline': [
      'gemini-4-neon,gpt-6.3-astra',
      'gemini-4-neon>gpt-6.3-astra,claude-sonnet-5-5 gpt-6.3-astra>gemini-4-neon,claude-opus-5-5 claude-sonnet-5-5>claude-opus-5-5,gemini-4-neon gemini-helium>claude-haiku-5-5,gpt-6-luna gemini-4-carbon>gemini-4-neon,gpt-6.3-astra',
      'claude>gemini-4-neon,gpt-6.3-astra codex>claude-opus-5-5,gemini-4-neon antigravity>gpt-6.3-astra,claude-opus-5-5',
      'codex>claude-opus-5-5,gemini-4-neon',
    ],
    'duo-claude-codex': [
      'gpt-6.3-astra,claude-sonnet-5-5',
      'gpt-6.3-astra>claude-sonnet-5-5,claude-opus-5-5 gpt-6.3-astra>claude-opus-5-5,gpt-6.2-sol claude-sonnet-5-5>claude-opus-5-5,gpt-6.2-sol claude-haiku-5-5>gpt-6-luna,claude-sonnet-5-5 gpt-6.3-astra>gpt-6.2-sol,claude-opus-5-5',
      'claude>gpt-6.3-astra codex>claude-opus-5-5,claude-sonnet-5-5',
      'codex>claude-opus-5-5',
    ],
  };

  it.each(CONFIG_PRESETS)('$id : la configuration 5.5 d’origine garde exactement son routage', ({ id, config }) => {
    const res = compileGuide(before56(config));
    const list = (ids: readonly (string | undefined)[]) => ids.filter(Boolean).join(',');
    expect([
      list(res.leadFallbacks.map((m) => m.id)),
      res.routing.map((r) => `${r.primary?.id}>${list(r.fallbacks.map((m) => m.id))}`).join(' '),
      res.crossReview.pairs.map((p) => `${p.producerHarness}>${list([p.auditor.id, p.fallbackAuditor?.id])}`).join(' '),
      res.crossReview.criticalPrOverrides.map((o) => `${o.producerHarness}>${list(o.reviewers.map((r) => r.model.id))}`).join(' '),
    ]).toEqual(ROUTING_55[id]);
  });

  it.each(ORCHESTRATORS)('$id : les deux Opus cochés ne donnent jamais plus de deux relecteurs de PR critique', (orch) => {
    const res = compileGuide({
      ...DEFAULT_CONFIG,
      orchestratorId: orch.id,
      enabledModelIds: [...DEFAULT_CONFIG.enabledModelIds, 'claude-opus-5-5'],
    });
    const codex = res.crossReview.criticalPrOverrides.find((o) => o.producerHarness === 'codex')!;
    expect(codex.reviewers.map((r) => r.model.id)).toEqual(['claude-opus-5-6', 'gemini-4-neon']);
  });
});
