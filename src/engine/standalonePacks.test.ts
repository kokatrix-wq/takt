import { describe, expect, it } from 'vitest';
import { MODELS, ORCHESTRATORS, STANDALONE_TARGETS } from '../data/ssot';
import type { GeneratorConfig } from '../types/schema';
import { buildPackConfig, listPacks } from './agentPackPaths';
import { buildInstallPack } from './bundle';
import { DEFAULT_PROJECT_CONTEXT } from './companion';
import { compileGuide, normalizeConfig } from './compiler';
import { decodeConfigFromHash, encodeConfigToHash } from './urlState';
import { DEFAULT_CONFIG } from './presets';

const STANDALONE_IDS = STANDALONE_TARGETS.map((t) => t.id);
const PACKS = listPacks().filter((ref) => STANDALONE_IDS.includes(ref.targetId));

function buildPack(config: GeneratorConfig) {
  return buildInstallPack(config, compileGuide(config), config.projectContext ?? DEFAULT_PROJECT_CONTEXT);
}

function packText(config: GeneratorConfig): string {
  const pack = buildPack(config);
  return pack.files.map((f) => `### ${f.path}\n${f.content}`).join('\n');
}

/** Nom des autres outils et fournisseurs, par outil. */
const OTHER_TOOLS: Record<string, RegExp> = {
  'claude-code': /codex|openai|\bgpt\b|gemini|antigravity|\bagy\b|opencode|cursor/i,
  codex: /claude|anthropic|gemini|antigravity|\bagy\b|opencode|cursor/i,
  antigravity: /claude|anthropic|codex|openai|\bgpt\b|opencode|cursor/i,
};

const ORCHESTRATOR_TRACES =
  /traycer|paseo|agent orchestrator|\bao (review|pr)\b|t3 code|t3\.json|\borca\b|paradev|conductor|gas town|gas city|\bgt (prime|handoff)\b|beads|refinery|action review|annotate ai diff|vue changes|write guide|a2a/i;

function assertStandaloneText(targetId: string, text: string): void {
  expect(text.replace(/sans orchestrateur/gi, '')).not.toMatch(/orchestrat/i);
  expect(text).not.toMatch(ORCHESTRATOR_TRACES);
  // Nom de fichier, cité pour dire qu'un autre outil le lit ou l'ignore.
  expect(text.replace(/CLAUDE(\.local)?\.md/g, '')).not.toMatch(OTHER_TOOLS[targetId]!);
  const harness = STANDALONE_TARGETS.find((t) => t.id === targetId)!.supportedHarnesses[0];
  for (const model of MODELS.filter((m) => m.harness !== harness)) {
    for (const name of [model.id, model.shortId, ...model.aliases]) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      expect(text, `modèle ${name}`).not.toMatch(new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`, 'i'));
    }
  }
  expect(text).not.toMatch(/inter-harnais|revue croisée|harnais ≠|harnais_auditeur|autre harnais|autre fournisseur/i);
  if (targetId === 'codex') expect(text).not.toMatch(/leads? de chantier/i);
}

describe('packs sans orchestrateur', () => {
  it('couvre les 3 outils en simple et en gros', () => {
    expect(PACKS).toHaveLength(6);
    expect(ORCHESTRATORS).toHaveLength(8);
  });

  it.each(PACKS)('$targetId / $size : aucune trace d’orchestrateur ni d’un autre outil', (ref) => {
    const config = buildPackConfig(ref);
    assertStandaloneText(ref.targetId, packText(config));
  });

  it.each(PACKS)('$targetId / $size : mêmes règles en version documentée et avec repli du Lead', (ref) => {
    const config = buildPackConfig(ref);
    assertStandaloneText(ref.targetId, packText({ ...config, density: 'documented' }));
    assertStandaloneText(ref.targetId, packText({ ...config, singleLeadStrict: false }));
  });

  it.each(PACKS)('$targetId / $size : relecture toujours sur accord, sans alerte bloquante', (ref) => {
    const config = { ...buildPackConfig(ref), requireExplicitReviewApproval: false };
    const compiled = compileGuide(config);
    expect(compiled.markdown).toMatch(/accord (explicite )?(utilisateur|requis)/i);
    expect(compiled.crossReview.possible).toBe(false);
    expect(compiled.crossReview.pairs).toEqual([]);
    expect(compiled.alerts.find((a) => a.code === 'MONO_HARNESS')?.severity).toBe('info');
    expect(compiled.alerts.filter((a) => a.severity === 'critical')).toEqual([]);
    expect(compiled.metrics.healthLevel).toBe('green');
  });

  it.each(PACKS)('$targetId / $size : aucun script de worktree, .worktreeinclude selon l’outil', (ref) => {
    const paths = buildPack(buildPackConfig(ref)).files.map((f) => f.path);
    expect(paths.filter((p) => p.endsWith('.sh'))).toEqual([]);
    expect(paths.includes('.worktreeinclude')).toBe(ref.targetId !== 'antigravity');
  });

  it.each(PACKS)('$targetId / $size : la règle de branche vise les sous-agents, pas le Lead seul', (ref) => {
    const files = buildPack(buildPackConfig(ref)).files;
    const read = (path: string) => files.find((f) => f.path === path)!.content;
    expect(read('AGENTS.md')).toContain('Les sous-agents n’écrivent jamais sur la branche principale');
    expect(read('AGENTS.md')).toContain('dépôt neuf : la branche principale convient');
    expect(read('AGENTS.md')).not.toContain('Jamais d’écriture sur la branche principale');
    expect(read('INSTALL.md')).toContain('Travaillez sur une branche dédiée si le dépôt a déjà du code.');
  });

  it.each(PACKS.filter((ref) => ref.size === 'simple'))(
    '$targetId / $size : un petit changement se fait sans déléguer',
    (ref) => {
      for (const density of ['token-golf', 'documented'] as const) {
        const compiled = compileGuide({ ...buildPackConfig(ref), density });
        expect(compiled.markdown).toContain('petit changement ou petit projet : le faire soi-même, sans déléguer');
        expect(compiled.metrics.healthLevel).toBe('green');
      }
    },
  );

  it('n’attribue aucune tâche à un modèle d’un autre outil, même coché', () => {
    for (const target of STANDALONE_TARGETS) {
      const compiled = compileGuide({ ...DEFAULT_CONFIG, orchestratorId: target.id });
      for (const row of compiled.routing) {
        for (const model of [row.primary, ...row.fallbacks]) {
          if (model) expect(model.harness).toBe(target.supportedHarnesses[0]);
        }
      }
    }
  });

  it('garde la cible par lien partagé et import, et ramène une cible inconnue à Traycer', () => {
    for (const id of STANDALONE_IDS) {
      const config = { ...DEFAULT_CONFIG, orchestratorId: id };
      expect(decodeConfigFromHash(encodeConfigToHash(config)).config?.orchestratorId).toBe(id);
      expect(normalizeConfig(JSON.parse(JSON.stringify(config))).config.orchestratorId).toBe(id);
      expect(compileGuide(config).orchestrator.id).toBe(id);
    }
    const unknown = normalizeConfig({ ...DEFAULT_CONFIG, orchestratorId: 'inconnu' });
    expect(unknown.config.orchestratorId).toBe('traycer');
    expect(unknown.warnings.join(' ')).toContain('inconnu');
  });
});
