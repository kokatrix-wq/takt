import { describe, expect, it, vi } from 'vitest';
import { ORCHESTRATORS, STANDALONE_TARGETS, getModelById, getTargetById } from '../data/ssot';
import { GeneratorConfigSchema } from '../types/schema';
import {
  PACK_DONE_CHECKS_CMD,
  PACK_HARNESSES,
  PACK_PROJECT_CONTEXT,
  buildPackConfig,
  listPacks,
  packPath,
} from './agentPackPaths';
import { buildInstallPack } from './bundle';
import { normalizeProjectContext } from './companion';
import { compileGuide, normalizeConfig, sanitizeDoneChecksCmd } from './compiler';
import { getBlockedLeadHarnesses, getEffectiveHarness } from './ranking';

// Catalogue figé : ces tests jugent le code, pas les notes (voir compiler.test.ts).
vi.mock('../data/models.json', () => import('../test/models.frozen.json'));

const packs = listPacks();
const orchestratorIds = new Set(ORCHESTRATORS.map((o) => o.id));

describe('liste des packs', () => {
  it('compte 116 packs : 110 avec orchestrateur, 6 sans', () => {
    expect(packs).toHaveLength(116);
    expect(packs.filter((p) => orchestratorIds.has(p.targetId))).toHaveLength(110);
  });

  it('écarte Traycer avec Antigravity seul', () => {
    expect(packs.filter((p) => p.targetId === 'traycer' && p.combo === 'antigravity')).toEqual([]);
  });

  it('donne à un outil seul son seul harnais, en deux tailles', () => {
    for (const target of STANDALONE_TARGETS) {
      const own = packs.filter((p) => p.targetId === target.id);
      expect(own.map((p) => p.combo)).toEqual([target.supportedHarnesses[0], target.supportedHarnesses[0]]);
      expect(own.map((p) => p.size)).toEqual(['simple', 'gros']);
    }
  });

  it('joint les harnais dans l’ordre canonique', () => {
    for (const pack of packs) {
      expect(pack.combo).toBe(PACK_HARNESSES.filter((h) => pack.harnesses.includes(h)).join('-'));
    }
  });

  it('donne à chaque pack une adresse unique', () => {
    for (const extension of ['zip', 'md'] as const) {
      expect(new Set(packs.map((p) => packPath(p, extension))).size).toBe(packs.length);
    }
    const sample = packs.find((p) => p.targetId === 'traycer' && p.combo === 'claude-codex' && p.size === 'gros')!;
    expect(packPath(sample, 'zip')).toBe('/packs/traycer/claude-codex/gros.zip');
  });
});

describe('configuration des packs', () => {
  it('est valide au schéma, avec un Lead autorisé et un effort qu’il accepte', () => {
    for (const pack of packs) {
      const config = buildPackConfig(pack);
      const where = packPath(pack, 'zip');
      expect(GeneratorConfigSchema.parse(config), where).toEqual(config);
      const target = getTargetById(pack.targetId)!;
      const lead = getModelById(config.leadModelId)!;
      expect(config.enabledModelIds, where).toContain(lead.id);
      expect(lead.supportedEfforts, where).toContain(config.leadEffort);
      expect(getBlockedLeadHarnesses(target).has(getEffectiveHarness(lead, target)!), where).toBe(false);
      for (const id of config.enabledModelIds) {
        expect(pack.harnesses, where).toContain(getModelById(id)!.harness);
      }
      expect(config.projectScale, where).toBe(pack.size === 'gros' ? 'large' : 'simple');
      expect(buildPackConfig(pack), where).toEqual(config);
    }
  });

  it('met Opus en Lead à effort medium quand Claude est là', () => {
    for (const pack of packs.filter((p) => p.harnesses.includes('claude'))) {
      const config = buildPackConfig(pack);
      expect(config.leadModelId).toBe('claude-opus-5-6');
      expect(config.leadEffort).toBe('medium');
    }
  });

  it('garde les marqueurs intacts à travers les assainisseurs', () => {
    expect(normalizeProjectContext({ ...PACK_PROJECT_CONTEXT })).toEqual(PACK_PROJECT_CONTEXT);
    expect(sanitizeDoneChecksCmd(PACK_DONE_CHECKS_CMD)).toEqual({ value: PACK_DONE_CHECKS_CMD, warnings: [] });
  });

  // Les outils seuls ne sont pas encore connus du compilateur : il les remplacerait par Traycer.
  it('s’installe sans avertissement sur les orchestrateurs, marqueurs lisibles dans les fichiers', () => {
    for (const pack of packs.filter((p) => orchestratorIds.has(p.targetId))) {
      const { config, warnings } = normalizeConfig(buildPackConfig(pack));
      expect(warnings, packPath(pack, 'zip')).toEqual([]);
      const { files } = buildInstallPack(config, compileGuide(config), config.projectContext!);
      const text = files.map((f) => f.content).join('\n');
      for (const marker of ['{{NOM_PROJET}}', '{{STACK}}', '{{INTERDITS}}', PACK_DONE_CHECKS_CMD]) {
        expect(text, `${packPath(pack, 'zip')} ${marker}`).toContain(marker);
      }
    }
  });
});
