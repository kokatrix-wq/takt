import { describe, expect, it } from 'vitest';
import { MODELS } from '../data/ssot';
import type { GeneratorConfig } from '../types/schema';
import { PACK_PROJECT_CONTEXT, buildPackConfig, listPacks, packPath, type PackRef } from './agentPackPaths';
import { buildInstallPack } from './bundle';
import { compileGuide } from './compiler';
import { DEFAULT_CONFIG } from './presets';

const PACKS = listPacks();
const GUIDE_LINE = '**Modèle d’un lead de chantier :**';

const filesOf = (config: GeneratorConfig) =>
  buildInstallPack(config, compileGuide(config), { ...PACK_PROJECT_CONTEXT }).files;

const fileOf = (ref: PackRef, path: string) => filesOf(buildPackConfig(ref)).find((f) => f.path === path)?.content ?? '';

/** Identifiants et libellés courts que `traycer_list_harness_models` ne liste pas. */
const REFUSED_BY_TRAYCER =
  /(?<![\w-])(claude-(opus-5-6|sonnet-5-6|fable-5-2|haiku-5-5)|gemini-4-[a-z]+|(opus|sonnet|fable|haiku)-5-\d)(?![\w-])/;

describe('noms de modèles passés à Traycer', () => {
  it('aucun fichier d’un guide Traycer ne présente un nom refusé', () => {
    const configs = PACKS.filter((p) => p.targetId === 'traycer').map(buildPackConfig);
    const everything: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      enabledModelIds: MODELS.map((m) => m.id),
      selectiveLimitsOnly: false,
      singleLeadStrict: false,
    };
    for (const config of [...configs, everything]) {
      for (const density of ['token-golf', 'documented'] as const) {
        for (const projectScale of ['simple', 'large'] as const) {
          for (const file of filesOf({ ...config, density, projectScale })) {
            expect(file.content, `${file.path} ${density} ${projectScale}`).not.toMatch(REFUSED_BY_TRAYCER);
          }
        }
      }
    }
  });

  it('donne la version visée et rappelle de vérifier la liste', () => {
    const guide = compileGuide(DEFAULT_CONFIG).markdown;
    expect(guide).toContain('`opus` = Opus 5.6');
    expect(guide).toContain('`gemini-neon` = Gemini 4 Neon');
    expect(guide).toContain('`traycer_list_harness_models`');
  });

  it('garde le nom complet des versions précédentes', () => {
    const guide = compileGuide({
      ...DEFAULT_CONFIG,
      enabledModelIds: ['claude-opus-5-5', 'claude-sonnet-5-5'],
      leadModelId: 'claude-opus-5-5',
    }).markdown;
    expect(guide).toContain('`claude-opus-5-5`');
    expect(guide).toContain('claude-sonnet-5-5 : effort');
    expect(guide).not.toContain('**Noms Traycer :**');
  });

  it('laisse les identifiants aux autres orchestrateurs', () => {
    for (const orchestratorId of ['paseo', 't3code', 'gastown']) {
      const guide = compileGuide({ ...DEFAULT_CONFIG, orchestratorId }).markdown;
      expect(guide, orchestratorId).toContain('`claude-opus-5-6`');
      expect(guide, orchestratorId).not.toContain('**Noms ');
    }
  });
});

describe('modèle des leads de chantier', () => {
  const hasLeads = (p: PackRef) => p.size === 'gros' && p.targetId !== 'codex';

  it.each(PACKS)('$targetId / $combo / $size : la règle suit la présence de leads de chantier', (ref) => {
    const config = buildPackConfig(ref);
    const guidePath = compileGuide(config).orchestrator.targetFile.bundlePath;
    for (const density of ['token-golf', 'documented'] as const) {
      const guide = compileGuide({ ...config, density }).markdown;
      expect(guide.includes(GUIDE_LINE), `${packPath(ref, 'md')} ${density}`).toBe(hasLeads(ref));
    }
    const chantier = fileOf(ref, 'docs/CHANTIER.md');
    expect(chantier.includes('« Modèle d’un lead de chantier »')).toBe(hasLeads(ref));
    if (hasLeads(ref)) expect(fileOf(ref, guidePath)).toContain('quelle que soit la famille de ses lots');
  });

  const gros = (targetId: string) => buildPackConfig(PACKS.find((p) => p.targetId === targetId && p.size === 'gros')!);

  it('donne la valeur à passer à l’outil seul', () => {
    expect(compileGuide(gros('claude-code')).markdown).toContain('Au lancement : alias `opus`.');
    expect(compileGuide(gros('antigravity')).markdown).toContain('Au lancement : `inherit`');
    const older = { ...gros('claude-code'), leadModelId: 'claude-opus-5-5', enabledModelIds: ['claude-opus-5-5'] };
    expect(compileGuide(older).markdown).toContain('identifiant complet `claude-opus-5-5`');
  });

  it('annonce les replis seulement quand le Lead en a', () => {
    expect(compileGuide(gros('paseo')).markdown).toContain('aucun repli prévu');
    expect(compileGuide({ ...gros('paseo'), singleLeadStrict: false }).markdown).toContain('mêmes replis');
  });

  it('suit l’alerte quand le modèle Lead ne peut pas tenir le rôle', () => {
    for (const [targetId, leadModelId] of [
      ['traycer', 'gemini-4-neon'],
      ['claude-code', 'gpt-6.3-astra'],
    ] as const) {
      const config = { ...gros(targetId), leadModelId, enabledModelIds: [leadModelId] };
      const compiled = compileGuide(config);
      expect(compiled.alerts.some((a) => a.severity === 'critical'), targetId).toBe(true);
      expect(compiled.markdown).toContain(`${GUIDE_LINE} ⚠️`);
    }
  });
});
