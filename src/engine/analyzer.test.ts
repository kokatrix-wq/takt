import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MODELS, getModelById, getOrchestratorById, governanceData } from '../data/ssot';
import type { GeneratorConfig, Orchestrator } from '../types/schema';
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
    expect(alert.remediation).toContain('claude-opus-5-5');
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
    expect(alert.remediation).toContain('claude-opus-5-5');
    expect(alert.remediation).toContain(paseo.knownPitfalls.find((p) => p.id === 'paseo-2231')!.workaround);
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
    const alerts = analyzeBlindSpots(DEFAULT_CONFIG, traycer, active, getModelById('claude-opus-5-5'));
    expect(alerts.filter((a) => a.severity === 'critical')).toEqual([]);
  });

  it('sanitizeInlineLabel neutralise les caractères Markdown, de contrôle et bidi', () => {
    expect(sanitizeInlineLabel('a\n**b**`|\u202E<c>')).toBe('abc');
    expect(sanitizeInlineLabel('x'.repeat(100), 10)).toBe(`${'x'.repeat(10)}…`);
  });
});
