import { describe, expect, it } from 'vitest';
import { MODELS, ORCHESTRATORS } from '../data/ssot';
import {
  compileGuide,
  computeCrossReviewMatrix,
  parseConfigJson,
  serializeConfig,
} from './compiler';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from './presets';
import type { GeneratorConfig } from '../types/schema';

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
    expect(result.leadModel?.id).toBe('claude-opus-5-5');
    expect(result.routing.find((r) => r.familyId === 'builders')?.primary?.id).toBe('gemini-4-neon');
    expect(result.routing.find((r) => r.familyId === 'ui_systems')?.primary?.id).toBe('gpt-6.3-astra');
    expect(result.routing.find((r) => r.familyId === 'surgeons')?.primary?.id).toBe('claude-sonnet-5-5');
    expect(result.routing.find((r) => r.familyId === 'data_scouts')?.primary?.id).toBe('gemini-helium');
    expect(result.routing.find((r) => r.familyId === 'joker')?.primary?.id).toBe('gemini-4-carbon');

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
    expect(result.routing.find((r) => r.familyId === 'joker')?.degraded).toBe(true);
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
