import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it, vi } from 'vitest';
import { ORCHESTRATORS } from '../data/ssot';
import { PROJECT_CONTEXT_LIMITS, type GeneratorConfig } from '../types/schema';
import { buildInstallPack } from './bundle';
import {
  DEFAULT_PROJECT_CONTEXT,
  compileCompanionDocuments,
  generateHarnessSnippets,
  type ProjectContextInput,
} from './companion';
import { compileGuide, parseConfigJson, serializeConfig } from './compiler';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from './presets';
import { decodeConfigFromHash, encodeConfigToHash } from './urlState';

// Catalogue figé : ces tests jugent le code, pas les notes (voir compiler.test.ts).
vi.mock('../data/models.json', () => import('../test/models.frozen.json'));

const SOP_TARGETS = ['AGENTS.md', 'CLAUDE.md'] as const;
const DENSITIES = ['token-golf', 'documented'] as const;
const OPTIONS = [
  'singleLeadStrict',
  'includeUpstreamFlow',
  'includeWorktreeIsolation',
  'includeRetryLadder',
  'includeCrossReview',
  'requireExplicitReviewApproval',
  'selectiveLimitsOnly',
] as const;

const large = (extra: Partial<GeneratorConfig> = {}): GeneratorConfig => ({
  ...DEFAULT_CONFIG,
  projectScale: 'large',
  ...extra,
});

function documents(config: GeneratorConfig, project: ProjectContextInput = DEFAULT_PROJECT_CONTEXT) {
  return compileCompanionDocuments(config, compileGuide(config), project);
}

const textOf = (config: GeneratorConfig, id: string, project?: ProjectContextInput) =>
  documents(config, project).find((d) => d.id === id)!.markdown;

/** Tout ce que reçoit l'utilisateur : guide, documents, snippets et fichiers du pack (INSTALL.md compris). */
function everyOutput(config: GeneratorConfig, project: ProjectContextInput): [string, string][] {
  const compiled = compileGuide(config);
  return [
    ['guide', compiled.markdown],
    ...compileCompanionDocuments(config, compiled, project).map((d): [string, string] => [d.bundlePath, d.markdown]),
    ...generateHarnessSnippets(config, compiled, project).map((s): [string, string] => [
      s.id,
      `${s.title}\n${s.reason}\n${s.content}`,
    ]),
    ...buildInstallPack(config, compiled, project).files.map((f): [string, string] => [`zip:${f.path}`, f.content]),
  ];
}

/** 8 orchestrateurs × 4 presets × 2 densités × 2 `sopTarget` × (preset tel quel ou une option inversée). */
function allLargeCombos() {
  return ORCHESTRATORS.flatMap((orch) =>
    CONFIG_PRESETS.flatMap((preset) =>
      DENSITIES.flatMap((density) =>
        SOP_TARGETS.flatMap((sopTarget) =>
          [null, ...OPTIONS].map((flipped) => {
            const config: GeneratorConfig = {
              ...preset.config,
              orchestratorId: orch.id,
              density,
              projectScale: 'large',
              ...(flipped ? { [flipped]: !preset.config[flipped] } : {}),
            };
            return {
              label: `${orch.id} × ${preset.id} × ${density} × ${sopTarget} × ${flipped ?? 'preset'}`,
              orch,
              config,
              project: { ...DEFAULT_PROJECT_CONTEXT, sopTarget },
            };
          }),
        ),
      ),
    ),
  );
}

describe('Gros chantier — documents compagnons', () => {
  it('returns sop, chantier, spec, state in order; STATE.md replaces HANDOFF.md in the pack', () => {
    for (const sopTarget of SOP_TARGETS) {
      const project = { ...DEFAULT_PROJECT_CONTEXT, sopTarget };
      expect(documents(large(), project).map((d) => [d.id, d.fileName, d.bundlePath])).toEqual([
        ['sop', sopTarget, sopTarget],
        ['chantier', 'CHANTIER.md', 'docs/CHANTIER.md'],
        ['spec', 'SPEC.md', 'docs/SPEC.md'],
        ['state', 'STATE.md', 'docs/STATE.md'],
      ]);
      const paths = buildInstallPack(large(), compileGuide(large()), project).files.map((f) => f.path);
      expect(paths).toEqual(expect.arrayContaining([sopTarget, 'docs/CHANTIER.md', 'docs/SPEC.md', 'docs/STATE.md']));
      expect(paths).not.toContain('HANDOFF.md');
    }
  });

  it('keeps the SOP at 60 lines or fewer and drops every simple-mode handoff wording, on every combination', () => {
    let count = 0;
    for (const { label, config, project } of allLargeCombos()) {
      const outputs = everyOutput(config, project);
      const sop = outputs.find(([name]) => name === project.sopTarget)![1];
      expect(sop.trimEnd().split('\n').length, label).toBeLessThanOrEqual(60);
      for (const [name, content] of outputs) {
        expect(content, `${label} / ${name}`).not.toContain('HANDOFF');
        expect(content, `${label} / ${name}`).not.toMatch(/sous-orchestrateur/i);
      }
      count += 1;
    }
    expect(count).toBe(ORCHESTRATORS.length * CONFIG_PRESETS.length * 2 * 2 * (OPTIONS.length + 1));
  });

  it('keeps the SOP within 60 lines with project fields at their maximum length', () => {
    const long = (max: number) => 'mot\n'.repeat(max).slice(0, max);
    const project: ProjectContextInput = {
      projectName: long(PROJECT_CONTEXT_LIMITS.projectName),
      stackSummary: long(PROJECT_CONTEXT_LIMITS.stackSummary),
      keyPaths: long(PROJECT_CONTEXT_LIMITS.keyPaths),
      nonGoals: long(PROJECT_CONTEXT_LIMITS.nonGoals),
      sopTarget: 'CLAUDE.md',
    };
    expect(textOf(large(), 'sop', project).trimEnd().split('\n').length).toBeLessThanOrEqual(60);
  });

  it('announces the roles in the SOP and in the delegation rules', () => {
    const sop = textOf(large(), 'sop');
    for (const role of ['« Worker »', '« Lead de chantier »']) expect(sop).toContain(role);
    expect(sop).toContain('docs/CHANTIER.md');
    const chantier = textOf(large(), 'chantier');
    expect(chantier).toContain('La première ligne de chaque brief annonce le rôle');
    for (let i = 1; i <= 7; i += 1) expect(chantier).toContain(`\n${i}. `);
    expect(chantier).toContain('**Projet neuf :**');
    expect(chantier).toContain('**Dépôt existant :**');
  });

  it('applies the orchestrator’s real Lead restrictions to leads de chantier', () => {
    for (const orch of ORCHESTRATORS) {
      const config = large({ orchestratorId: orch.id });
      const chantier = textOf(config, 'chantier');
      const line = chantier.split('\n').find((l) => l.startsWith('- **Outils en Lead'))!;
      expect(line, orch.id).toContain('leads de chantier');
      for (const f of orch.forbiddenLeadHarnesses) {
        expect(line, orch.id).toContain(`${f.harness} ${f.severity === 'block' ? 'interdit' : 'déconseillé'} en Lead`);
        if (f.issueRef) expect(line, orch.id).toContain(f.issueRef);
        expect(compileGuide(config).markdown, orch.id).toContain('vaut aussi pour les leads de chantier');
      }
      if (orch.forbiddenLeadHarnesses.length === 0) expect(line, orch.id).toContain('aucun outil');
    }
  });

  it('cites the selection guide of the chosen orchestrator', () => {
    for (const orch of ORCHESTRATORS) {
      const { bundlePath } = orch.targetFile;
      const expected = bundlePath.startsWith('home/') ? `~/${bundlePath.slice('home/'.length)}` : bundlePath;
      const config = large({ orchestratorId: orch.id });
      expect(textOf(config, 'chantier'), orch.id).toContain(`suis \`${expected}\``);
      expect(textOf(config, 'sop'), orch.id).toContain(`\`${expected}\``);
      if (orch.id !== 'traycer') expect(textOf(config, 'chantier'), orch.id).not.toContain('.traycer');
    }
  });

  it('names two distinct counters, and mentions retry only when the ladder is enabled', () => {
    for (const density of DENSITIES) {
      const on = large({ density, includeRetryLadder: true });
      expect(textOf(on, 'chantier')).toContain('Compteur de finition — 3 tours');
      expect(textOf(on, 'chantier')).toContain('Compteur de retry');
      expect(compileGuide(on).markdown).toContain('3 tours de finition');

      const off = large({ density, includeRetryLadder: false });
      for (const [name, content] of everyOutput(off, DEFAULT_PROJECT_CONTEXT)) {
        if (name === 'guide' || name.endsWith('.md')) expect(content, name).not.toMatch(/retry/i);
      }
      expect(textOf(off, 'chantier')).toContain('Compteur de finition — 3 tours');
    }
  });

  it('follows the cross-review, isolation and single-Lead options', () => {
    const gated = textOf(large({ requireExplicitReviewApproval: true }), 'chantier');
    expect(gated).toContain('accord explicite de l’utilisateur');
    const open = textOf(large({ requireExplicitReviewApproval: false }), 'chantier');
    expect(open).toContain('revue croisée');
    expect(open).not.toContain('accord explicite');
    expect(textOf(large({ includeCrossReview: false }), 'chantier')).not.toMatch(/revue croisée/i);

    const shared = large({ includeWorktreeIsolation: false });
    expect(textOf(shared, 'sop')).not.toContain('worktree dédié');
    expect(textOf(shared, 'chantier')).not.toContain('son worktree');

    const strict = large({ singleLeadStrict: true });
    const relayed = large({ singleLeadStrict: false });
    const [fallback] = compileGuide(relayed).leadFallbacks;
    for (const id of ['chantier', 'state']) {
      expect(textOf(strict, id), id).toContain('ne se délègue pas');
      expect(textOf(relayed, id), id).not.toContain('ne se délègue pas');
      expect(textOf(relayed, id), id).toContain(fallback!.id);
    }
  });

  it('neutralizes hostile project fields in every document', () => {
    const hostile = '[clic](https://evil.test) <img src=x> `tick`\n# Titre injecté\n![x](y) www.evil.test \u202Eabc';
    const project: ProjectContextInput = {
      projectName: hostile,
      stackSummary: hostile,
      keyPaths: hostile,
      nonGoals: hostile,
      sopTarget: 'AGENTS.md',
    };
    const parse = (markdown: string) => {
      const types: string[] = [];
      const walk = (node: { type: string; children?: unknown[] }) => {
        types.push(node.type);
        for (const child of node.children ?? []) walk(child as { type: string; children?: unknown[] });
      };
      walk(unified().use(remarkParse).use(remarkGfm).parse(markdown));
      return types;
    };
    const clean = documents(large());
    documents(large(), project).forEach((doc, i) => {
      const types = parse(doc.markdown);
      for (const forbidden of ['link', 'image', 'html']) expect(types, `${doc.id} ${forbidden}`).not.toContain(forbidden);
      expect(types.filter((t) => t === 'heading').length, doc.id).toBe(
        parse(clean[i]!.markdown).filter((t) => t === 'heading').length,
      );
      expect(doc.markdown, doc.id).not.toContain('\u202E');
    });
  });
});

describe('projectScale — lien partagé et import JSON', () => {
  it('survives the share link and the JSON export / import', () => {
    const config = large();
    expect(decodeConfigFromHash(encodeConfigToHash(config)).config?.projectScale).toBe('large');
    expect(parseConfigJson(serializeConfig(config)).projectScale).toBe('large');
  });

  it('rejects an unknown value like any other invalid enum', () => {
    const json = JSON.stringify({ ...DEFAULT_CONFIG, projectScale: 'huge' });
    expect(() => parseConfigJson(json)).toThrow();
    const hash = `#config=${Buffer.from(json, 'utf8').toString('base64url')}`;
    expect(decodeConfigFromHash(hash)).toMatchObject({ config: null, error: expect.any(String) as unknown });
  });

  it('gives the same output for a legacy link without projectScale and for `simple`', () => {
    for (const preset of CONFIG_PRESETS) {
      const legacy = decodeConfigFromHash(encodeConfigToHash(preset.config)).config!;
      expect(legacy.projectScale).toBeUndefined();
      expect(everyOutput({ ...preset.config, projectScale: 'simple' }, DEFAULT_PROJECT_CONTEXT)).toEqual(
        everyOutput(legacy, DEFAULT_PROJECT_CONTEXT),
      );
    }
  });
});
