import { describe, expect, it } from 'vitest';
import { OrchestratorSchema, StandaloneDataSchema } from '../types/schema';
import {
  ORCHESTRATORS,
  STANDALONE_TARGETS,
  TARGETS,
  getOrchestratorById,
  getTargetById,
  standaloneData,
} from './ssot';

const IDS = ['claude-code', 'codex', 'antigravity'];

describe('cibles sans orchestrateur', () => {
  it('expose trois outils seuls, chacun limité à son harnais', () => {
    expect(STANDALONE_TARGETS.map((t) => t.id)).toEqual(IDS);
    expect(STANDALONE_TARGETS.map((t) => t.supportedHarnesses)).toEqual([['claude'], ['codex'], ['antigravity']]);
    for (const target of STANDALONE_TARGETS) {
      expect(target.name).toContain('(sans orchestrateur)');
      expect(['AGENTS.md', 'CLAUDE.md']).not.toContain(target.targetFile.bundlePath);
      expect(OrchestratorSchema.safeParse(target).success).toBe(true);
    }
  });

  it('refuse un quatrième outil ou un second harnais', () => {
    const [first, second, third] = standaloneData.targets;
    const data = (targets: unknown[]) => StandaloneDataSchema.safeParse({ ...standaloneData, targets }).success;
    expect(data([first, second, third, first])).toBe(false);
    expect(data([{ ...first, supportedHarnesses: ['claude', 'codex'] }, second, third])).toBe(false);
    expect(data([{ ...first, kind: 'orchestrator' }, second, third])).toBe(false);
  });

  it('range les cibles après les orchestrateurs sans toucher à ceux-ci', () => {
    expect(TARGETS).toEqual([...ORCHESTRATORS, ...STANDALONE_TARGETS]);
    expect(new Set(TARGETS.map((t) => t.id)).size).toBe(TARGETS.length);
    for (const id of IDS) {
      expect(getTargetById(id)?.kind).toBe('standalone');
      expect(getOrchestratorById(id)).toBeUndefined();
    }
    expect(getTargetById('traycer')).toBe(getOrchestratorById('traycer'));
  });
});
