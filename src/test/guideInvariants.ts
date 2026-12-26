import { expect } from 'vitest';
import { governanceData } from '../data/ssot';
import { compileGuide } from '../engine/compiler';
import { getEffectiveHarness, getRecommendedEffort } from '../engine/ranking';
import type { EffortLevel, GeneratorConfig, HarnessId, ModelSpec } from '../types/schema';

/** Propriétés vraies de tout guide compilé, quelles que soient les notes du catalogue. */

const EFFORT_WORD_RE = /\b(none|minimal|low|medium|med|high|xhigh|max)\b/g;

/** Niveaux d'effort cités dans un texte d'effort (`med` = `medium`). */
export function effortWords(text: string): EffortLevel[] {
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

export function assertMarkdownWellFormed(markdown: string, context: string): void {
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

export function assertRoutingInvariants(config: GeneratorConfig, context: string): void {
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
