import { describe, expect, it } from 'vitest';
import orchestratorsRaw from './orchestrators.json';
import modelsRaw from './models.json';
import governanceRaw from './governance.json';
import manifestRaw from './reports/manifest.json';
import {
  GovernanceDataSchema,
  ModelsDataSchema,
  OrchestratorsDataSchema,
} from '../types/schema';

describe('SSOT JSON validation against Zod schemas', () => {
  it('validates orchestrators.json with all 8 A2A orchestrators', () => {
    const parsed = OrchestratorsDataSchema.parse(orchestratorsRaw);
    expect(parsed.orchestrators.length).toBe(8);
    const ids = parsed.orchestrators.map((o) => o.id);
    expect(ids).toContain('traycer');
    expect(ids).toContain('paseo');
    expect(ids).toContain('agent-orchestrator');
    expect(ids).toContain('t3code');
    expect(ids).toContain('orca');
    expect(ids).toContain('paradev');
    expect(ids).toContain('conductor');
    expect(ids).toContain('gastown');
  });

  it('validates models.json and verifies all reference guide models exist', () => {
    const parsed = ModelsDataSchema.parse(modelsRaw);
    expect(parsed.models.length).toBeGreaterThanOrEqual(15);

    const ids = new Set(parsed.models.map((m) => m.id));
    const requiredReferenceIds = [
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'claude-haiku-5-5',
      'gpt-6.3-astra',
      'gpt-6.2-sol',
      'gpt-6.1-terra',
      'gpt-6-luna',
      'gemini-4-neon',
      'gemini-4-carbon',
      'gemini-helium',
      'gemini-4-hydrogen',
    ];
    for (const id of requiredReferenceIds) {
      expect(ids.has(id)).toBe(true);
    }

    // Verify defaultEffort is always inside supportedEfforts
    for (const model of parsed.models) {
      expect(model.supportedEfforts).toContain(model.defaultEffort);
    }
  });

  it('validates governance.json with 5 perennial task families and report metadata', () => {
    const parsed = GovernanceDataSchema.parse(governanceRaw);
    expect(parsed.taskFamilies.map((f) => f.id)).toEqual([
      'builders',
      'ui_systems',
      'surgeons',
      'data_scouts',
      'joker',
    ]);
    expect(parsed.reportMeta).toHaveLength(4);
    expect(parsed.pitfallsRegistry.length).toBeGreaterThanOrEqual(15);
  });

  it('verifies ingested reports manifest matches governance reportMeta', () => {
    const manifestIds = manifestRaw.reports.map((r: { id: string }) => r.id).sort();
    const metaIds = governanceRaw.reportMeta.map((r) => r.id).sort();
    expect(manifestIds).toEqual(metaIds);
  });
});
