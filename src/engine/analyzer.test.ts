import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MODELS, getModelById, getOrchestratorById, governanceData } from '../data/ssot';
import { cardHref } from '../cardLink';
import type { GeneratorConfig, ModelHarnessBug, ModelSpec, Orchestrator } from '../types/schema';
import { analyzeBlindSpots, computeDocumentMetrics, sanitizeInlineLabel } from './analyzer';
import { compileGuide } from './compiler';
import { DEFAULT_CONFIG } from './presets';

const traycer = getOrchestratorById('traycer')!;
const paseo = getOrchestratorById('paseo')!;
const t = governanceData.healthThresholds;

function lines(n: number, text = 'x'): string {
  return `${Array.from({ length: n }, () => text).join('\n')}\n`;
}

describe('computeDocumentMetrics — profils et plafonds (m-07)', () => {
  it('garde le comportement des densités du guide', () => {
    const compact = computeDocumentMetrics(lines(30), 'token-golf', traycer);
    expect(compact.healthLevel).toBe('green');
    expect(computeDocumentMetrics(lines(70), 'token-golf', traycer).healthLevel).toBe('amber');
    expect(computeDocumentMetrics(lines(70), 'documented', traycer).healthLevel).toBe('green');
    const red = computeDocumentMetrics(lines(t.orchestratorLines.amberMax + 1), 'token-golf', traycer);
    expect(red.healthLevel).toBe('red');
    expect(red.healthReason).toContain(`seuil critique ${t.orchestratorLines.amberMax}`);
  });

  it('applique au profil sop la cible sopLinesRecommended', () => {
    const ok = computeDocumentMetrics(lines(t.sopLinesRecommended), 'sop', traycer);
    expect(ok.healthLevel).toBe('green');
    expect(ok.healthReason).toContain('SOP Workers');
    const amber = computeDocumentMetrics(lines(t.sopLinesRecommended + 1), 'sop', traycer);
    expect(amber.healthLevel).toBe('amber');
    expect(amber.healthReason).toContain(`cible ${t.sopLinesRecommended}`);
    expect(computeDocumentMetrics(lines(t.sopLinesRecommended + 1), 'handoff', traycer).healthReason).toContain(
      'HANDOFF.md',
    );
  });

  it('signale le plafond cumulé Antigravity puis le plafond dur Codex 32 KiB (sop / handoff)', () => {
    // 3 octets UTF-8 par caractère : la taille dépasse les plafonds sans dépasser les seuils de tokens.
    const agy = computeDocumentMetrics('ꙮ'.repeat(Math.ceil((t.antigravityMaxBytes + 300) / 3)), 'sop', traycer);
    expect(agy.healthLevel).toBe('amber');
    expect(agy.healthReason).toContain('Antigravity');

    for (const profile of ['sop', 'handoff'] as const) {
      const codex = computeDocumentMetrics('ꙮ'.repeat(Math.ceil((t.codexMaxBytes + 300) / 3)), profile, traycer);
      expect(codex.healthLevel).toBe('red');
      expect(codex.healthReason).toContain('Codex CLI 32 KiB');
    }
  });

  it('exploite maxLines et maxBytes de l’orchestrateur avec une raison explicite', () => {
    const capped: Orchestrator = {
      ...traycer,
      targetFile: { ...traycer.targetFile, maxLines: 10, maxBytes: 200 },
    };
    const byLines = computeDocumentMetrics(lines(11), 'token-golf', capped);
    expect(byLines.healthLevel).toBe('red');
    expect(byLines.healthReason).toContain('plafond agent-selection-guide.md (Traycer) (10 l.)');

    const byBytes = computeDocumentMetrics('y'.repeat(300), 'token-golf', capped);
    expect(byBytes.healthLevel).toBe('red');
    expect(byBytes.healthReason).toContain('plafond agent-selection-guide.md (Traycer)');

    const portable = computeDocumentMetrics('ꙮ'.repeat(Math.ceil((t.portableMaxBytes + 300) / 3)), 'token-golf', traycer);
    expect(portable.healthLevel).toBe('red');
    expect(portable.healthReason).toContain('plafond portable');
  });
});

describe('analyzeBlindSpots — remédiations dérivées des métadonnées', () => {
  it('ne conditionne plus les remédiations Lead à orchestrator.id', () => {
    const source = readFileSync(fileURLToPath(new URL('./analyzer.ts', import.meta.url)), 'utf8');
    const leadBlock = source.slice(source.indexOf('function buildForbiddenLeadRemediation'), source.indexOf('export function analyzeBlindSpots'));
    expect(leadBlock).not.toMatch(/orchestrator\.id\s*===/);
    expect(source).not.toContain('Basculer le Lead sur Claude Code (claude-opus-5-5 medium) ou Codex.');
  });

  it('Traycer + Lead Antigravity : alternatives actives et contournement du pitfall #5466', () => {
    const cfg: GeneratorConfig = { ...DEFAULT_CONFIG, leadModelId: 'gemini-4-neon', leadEffort: 'high' };
    const alert = compileGuide(cfg).alerts.find((a) => a.code === 'LEAD_INCOMPATIBLE')!;
    expect(alert.severity).toBe('critical');
    expect(alert.remediation).toContain('claude-opus-5-6');
    expect(alert.remediation).toContain(traycer.knownPitfalls.find((p) => p.id === 'traycer-5466')!.workaround);
    expect(alert.remediation).not.toMatch(/Paseo|appendSystemPrompt/);
  });

  it('Paseo + Lead Codex : contournement Paseo issu des knownPitfalls', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      orchestratorId: 'paseo',
      leadModelId: 'gpt-6.3-astra',
      leadEffort: 'high',
    };
    const alert = compileGuide(cfg).alerts.find((a) => a.code === 'LEAD_INCOMPATIBLE')!;
    expect(alert.severity).toBe('warning');
    expect(alert.remediation).toContain('claude-opus-5-6');
    expect(alert.remediation).toContain(paseo.knownPitfalls.find((p) => p.id === 'paseo-2231')!.workaround);
    // Corrigé en amont : l'avertissement reste, borné aux versions touchées
    expect(alert.detail).toMatch(/Avant Paseo 0\.17.*corrigé le 16 nov\. 2026/);
    expect(compileGuide(cfg).markdown).toContain('codex déconseillé en Lead avant Paseo 0.17 (paseo#2231');
  });

  it('sans alternative active : liste les harnais autorisés', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      enabledHarnesses: ['antigravity'],
      enabledModelIds: ['gemini-4-neon', 'gemini-helium'],
      leadModelId: 'gemini-4-neon',
      leadEffort: 'high',
    };
    const alert = compileGuide(cfg).alerts.find((a) => a.code === 'LEAD_INCOMPATIBLE')!;
    const allowed = traycer.supportedHarnesses.filter((h) => h !== 'antigravity').join(', ');
    expect(alert.remediation).toContain(`Activer un Lead sur un harnais autorisé par Traycer : ${allowed}.`);
  });

  it('reste rétrocompatible sans contexte (4 paramètres)', () => {
    const active = MODELS.filter((m) => DEFAULT_CONFIG.enabledModelIds.includes(m.id));
    const alerts = analyzeBlindSpots(DEFAULT_CONFIG, traycer, active, getModelById('claude-opus-5-6'));
    expect(alerts.filter((a) => a.severity === 'critical')).toEqual([]);
  });

  it('sanitizeInlineLabel neutralise les caractères Markdown, de contrôle et bidi', () => {
    expect(sanitizeInlineLabel('a\n**b**`|\u202E<c>')).toBe('abc');
    expect(sanitizeInlineLabel('x'.repeat(100), 10)).toBe(`${'x'.repeat(10)}…`);
  });
});

describe('analyzeBlindSpots — bugs ouverts des couples harnais × modèle (HARNESS_BUG_OPEN)', () => {
  // Modèles et bugs construits : aucune dépendance aux bugs du jour.
  const makeBug = (n: number, patch: Partial<ModelHarnessBug> = {}): ModelHarnessBug => ({
    id: `bug-${n}`,
    ref: `acme/cli#${n}`,
    url: `https://github.com/acme/cli/issues/${n}`,
    harness: 'claude',
    severity: 'high',
    status: 'open',
    symptom: `Symptôme construit ${n}.`,
    workaround: `Contournement construit ${n}.`,
    lastCheckedAt: '2026-12-25',
    ...patch,
  });

  const makeModel = (id: string, bugs: ModelHarnessBug[], patch: Partial<ModelSpec> = {}): ModelSpec => ({
    ...MODELS[0]!,
    id,
    harness: 'claude',
    compatibleHarnesses: ['claude'],
    cardStatus: 'active',
    harnessBugs: bugs,
    ...patch,
  });

  const bugAlerts = (
    models: ModelSpec[],
    enabledHarnesses: GeneratorConfig['enabledHarnesses'] = ['claude', 'codex'],
  ) =>
    analyzeBlindSpots({ ...DEFAULT_CONFIG, enabledHarnesses }, traycer, models, models[0]).filter(
      (a) => a.code === 'HARNESS_BUG_OPEN',
    );

  it('couple coché : symptôme et contournement tels quels, lien vers la fiche', () => {
    const [alert, ...rest] = bugAlerts([makeModel('m-a', [makeBug(1)])]);
    expect(rest).toEqual([]);
    expect(alert!.title).toContain('m-a');
    expect(alert!.detail).toContain('Symptôme construit 1.');
    expect(alert!.detail).toContain('Contournement construit 1.');
    expect(alert!.detail).toContain('acme/cli#1');
    expect(alert!.cardLinks).toEqual([{ modelId: 'm-a', href: cardHref('m-a') }]);
  });

  it('modèle sans fiche (pas encore documenté) : pas de lien', () => {
    const [alert] = bugAlerts([makeModel('m-a', [makeBug(1)], { cardStatus: undefined })]);
    expect(alert!.cardLinks).toBeUndefined();
  });

  it('jamais `critical` : `warning` avec un bug critique, `info` sinon', () => {
    expect(bugAlerts([makeModel('m-a', [makeBug(1, { severity: 'critical' })])])[0]!.severity).toBe('warning');
    expect(bugAlerts([makeModel('m-a', [makeBug(1)])])[0]!.severity).toBe('info');
  });

  it('harnais non coché : aucune alerte', () => {
    expect(bugAlerts([makeModel('m-a', [makeBug(1)])], ['codex'])).toEqual([]);
  });

  it('bug d’un autre harnais que le harnais effectif : aucune alerte, même coché', () => {
    const model = makeModel('m-a', [makeBug(1, { harness: 'copilot' })], {
      compatibleHarnesses: ['claude', 'copilot'],
    });
    expect(bugAlerts([model], ['claude', 'copilot'])).toEqual([]);
  });

  it('harnais natif non supporté : suit le harnais de repli, s’il est coché', () => {
    // Traycer ne supporte pas `deepseek` : le modèle tourne sur `claude`.
    const model = makeModel('m-a', [makeBug(1)], {
      harness: 'deepseek',
      compatibleHarnesses: ['deepseek', 'claude'],
    });
    expect(bugAlerts([model], ['deepseek', 'claude'])).toHaveLength(1);
    expect(bugAlerts([model], ['deepseek'])).toEqual([]);
  });

  it.each([
    ['fixed', { status: 'fixed' }],
    ['mitigated', { status: 'mitigated' }],
    ['low', { severity: 'low' }],
  ] as const)('bug %s : aucune alerte', (_label, patch) => {
    expect(bugAlerts([makeModel('m-a', [makeBug(1, patch)])])).toEqual([]);
  });

  it('bugs modérés : affichés en `info` seulement si le couple n’a aucun bug grave', () => {
    const medium = makeBug(1, { severity: 'medium' });
    const [alert, ...rest] = bugAlerts([makeModel('m-a', [medium])]);
    expect(rest).toEqual([]);
    expect(alert!.severity).toBe('info');
    expect(alert!.detail).toContain('[modéré] acme/cli#1');
    const [serious] = bugAlerts([makeModel('m-a', [medium, makeBug(2)])]);
    expect(serious!.title).toContain('1 bug ouvert');
    expect(serious!.detail).not.toContain('acme/cli#1');
  });

  it('Qwen Code : outil natif de qwen4-max, ses bugs ouverts apparaissent une fois coché', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      enabledHarnesses: [...DEFAULT_CONFIG.enabledHarnesses, 'qwen'],
      enabledModelIds: [...DEFAULT_CONFIG.enabledModelIds, 'qwen4-max'],
    };
    const open = MODELS.find((m) => m.id === 'qwen4-max')!.harnessBugs!.filter((b) => b.status === 'open');
    const alert = compileGuide(cfg).alerts.find((a) => a.id === 'harness-bug-qwen-qwen4-max');
    expect(alert !== undefined).toBe(open.some((b) => b.harness === 'qwen' && b.severity !== 'low'));
  });

  it('regroupe tous les bugs d’un couple en une alerte, critiques d’abord', () => {
    const [alert, ...rest] = bugAlerts([
      makeModel('m-a', [makeBug(1), makeBug(2, { severity: 'critical' }), makeBug(3)]),
    ]);
    expect(rest).toEqual([]);
    expect(alert!.title).toContain('3 bugs ouverts');
    expect(alert!.title).toContain('1 critique');
    expect(alert!.detail.indexOf('acme/cli#2')).toBeLessThan(alert!.detail.indexOf('acme/cli#1'));
  });

  it('cite une seule fois un bug partagé, avec la version la plus sévère et une fiche par modèle', () => {
    const critical = makeBug(9, { severity: 'critical', symptom: 'Version critique.' });
    const alerts = bugAlerts([
      makeModel('m-a', [makeBug(1), makeBug(9)]),
      makeModel('m-b', [critical]),
      makeModel('m-c', [makeBug(9)]),
    ]);
    expect(alerts.map((a) => a.id)).toEqual(['harness-bug-claude-shared', 'harness-bug-claude-m-a']);
    const [shared, own] = alerts;
    expect(shared!.detail.match(/acme\/cli#9/g)).toHaveLength(1);
    expect(shared!.detail).toContain('Version critique.');
    expect(shared!.detail).toContain('fiche m-b');
    expect(shared!.severity).toBe('warning');
    expect(shared!.cardLinks?.map((l) => l.modelId)).toEqual(['m-a', 'm-b', 'm-c']);
    expect(own!.detail).not.toContain('acme/cli#9');
    expect(own!.title).toContain('hors 1 commun');
  });

  it('classe les alertes à bug critique avant les autres, tous harnais confondus', () => {
    const alerts = bugAlerts([
      makeModel('m-a', [makeBug(1)]),
      makeModel('m-b', [makeBug(2, { harness: 'codex', severity: 'critical' })], {
        harness: 'codex',
        compatibleHarnesses: ['codex'],
      }),
    ]);
    expect(alerts.map((a) => a.severity)).toEqual(['warning', 'info']);
    expect(alerts[0]!.id).toBe('harness-bug-codex-m-b');
  });
});

describe('analyzeBlindSpots — effort Lead coûteux (EFFORT_COSTLY)', () => {
  const fable = 'claude-fable-5-2';
  const config = (patch: Partial<GeneratorConfig>): GeneratorConfig => ({
    ...DEFAULT_CONFIG,
    leadModelId: fable,
    leadEffort: 'max',
    enabledModelIds: [...new Set([...DEFAULT_CONFIG.enabledModelIds, fable])],
    ...patch,
  });
  const costly = (c: GeneratorConfig) => compileGuide(c).alerts.filter((a) => a.code === 'EFFORT_COSTLY');

  it('avertit pour Fable Lead à max, avec les deux coûts, l’unité et le repli', () => {
    // La conséquence cite des notes réelles : elle se lit dans la fiche, elle n'est pas figée ici.
    const { consequence } = MODELS.find((m) => m.id === fable)!.costlyEfforts![0]!;
    const [alert, ...rest] = costly(config({}));
    expect(rest).toEqual([]);
    expect(alert).toMatchObject({
      id: 'lead-effort-costly',
      severity: 'warning',
      title: 'Effort "max" coûteux sur claude-fable-5-2',
      detail:
        `32,67 $ à max contre 11,00 $ à high, par tâche de l'indice général d'Artificial Analysis v5.1.1. ${consequence}`,
      remediation: '"max" reste un choix valable pour un plan difficile ; sinon, réglez le Lead sur "high".',
      fallbackEffort: 'high',
    });
    expect(compileGuide(config({})).alerts.map((a) => a.code)).not.toContain('EFFORT_OVERTHINKING');
  });

  it('se tait à high, quand Fable n’est pas Lead, et pour les autres modèles', () => {
    expect(costly(config({ leadEffort: 'high' }))).toEqual([]);
    expect(costly(config({ leadModelId: DEFAULT_CONFIG.leadModelId }))).toEqual([]);
    for (const model of MODELS.filter((m) => m.id !== fable)) {
      for (const leadEffort of model.supportedEfforts) {
        const enabledModelIds = [...new Set([...DEFAULT_CONFIG.enabledModelIds, model.id])];
        expect(costly(config({ leadModelId: model.id, leadEffort, enabledModelIds }))).toEqual([]);
      }
    }
  });
});
