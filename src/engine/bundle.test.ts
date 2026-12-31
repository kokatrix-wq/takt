import { strFromU8, strToU8, unzipSync } from 'fflate';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';
import { ORCHESTRATORS, governanceData } from '../data/ssot';
import type { GeneratorConfig } from '../types/schema';
import {
  assertSafePackPath,
  assertUniquePackPaths,
  buildInstallPack,
  buildPackFileName,
  slugifyForFileName,
  zipInstallPack,
  type InstallPack,
} from './bundle';
import { compileGuide } from './compiler';
import {
  DEFAULT_PROJECT_CONTEXT,
  WORKTREE_LOCAL_FILES,
  compileHandoffTemplate,
  compileProjectSop,
  generateHarnessSnippets,
  type ProjectContextInput,
} from './companion';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from './presets';

const SOP_TARGETS = ['AGENTS.md', 'CLAUDE.md'] as const;

interface Combo {
  label: string;
  config: GeneratorConfig;
  project: ProjectContextInput;
}

/** 8 orchestrateurs × 6 presets × 2 `sopTarget`. */
function allCombos(): Combo[] {
  return ORCHESTRATORS.flatMap((orch) =>
    CONFIG_PRESETS.flatMap((preset) =>
      SOP_TARGETS.map((sopTarget) => ({
        label: `${orch.id} × ${preset.id} × ${sopTarget}`,
        config: { ...preset.config, orchestratorId: orch.id },
        project: { ...DEFAULT_PROJECT_CONTEXT, projectName: 'Démo Takt', sopTarget },
      })),
    ),
  );
}

function pack(config: GeneratorConfig, project: ProjectContextInput = DEFAULT_PROJECT_CONTEXT): InstallPack {
  return buildInstallPack(config, compileGuide(config), project);
}

const forOrchestrator = (orchestratorId: string, extra: Partial<GeneratorConfig> = {}): GeneratorConfig => ({
  ...DEFAULT_CONFIG,
  orchestratorId,
  ...extra,
});

const fileOf = (p: InstallPack, path: string) => p.files.find((f) => f.path === path)?.content;

describe('buildInstallPack — contents on 8 orchestrators × 6 presets × 2 sopTarget', () => {
  it('has unique, safe paths and the expected files, with no self-referencing SOP', () => {
    let count = 0;
    for (const { label, config, project } of allCombos()) {
      const compiled = compileGuide(config);
      const p = buildInstallPack(config, compiled, project);
      const paths = p.files.map((f) => f.path);
      const orch = compiled.orchestrator;

      expect(new Set(paths.map((x) => x.toLowerCase())).size, label).toBe(paths.length);
      expect(() => assertUniquePackPaths(paths), label).not.toThrow();
      expect(paths[0], label).toBe('INSTALL.md');
      expect(paths, label).toEqual(expect.arrayContaining([orch.targetFile.bundlePath, project.sopTarget, 'HANDOFF.md']));
      expect(fileOf(p, orch.targetFile.bundlePath), label).toBe(compiled.markdown);
      // le guide Lead et la SOP sont deux fichiers distincts
      expect(orch.targetFile.bundlePath.toLowerCase(), label).not.toBe(project.sopTarget.toLowerCase());
      const sop = fileOf(p, project.sopTarget)!;
      const ref = /matrice de sélection du Lead \(`([^`]+)`\)/.exec(sop)?.[1];
      expect(ref, label).toBe(orch.targetFile.fileName);
      expect(ref, label).not.toBe(project.sopTarget);

      for (const f of p.files) {
        expect(f.path.startsWith('/') || f.path.includes('..') || f.path.includes('\\'), `${label}/${f.path}`).toBe(false);
        if (f.path.endsWith('.json')) {
          expect(() => JSON.parse(f.content), `${label}/${f.path}`).not.toThrow();
        }
        if (f.path === '.worktreeinclude') {
          const lines = f.content.split('\n').filter((l) => l !== '');
          expect(lines, label).toEqual([...WORKTREE_LOCAL_FILES]);
          expect(f.content, label).not.toMatch(/[*?[\]!#]/);
        }
      }
      expect(p.fileName, label).toMatch(/^takt-[a-z0-9-]+-demo-takt\.zip$/);
      expect(p.fileName.startsWith(`takt-${orch.id}-`), label).toBe(true);
      count += 1;
    }
    expect(count).toBe(ORCHESTRATORS.length * CONFIG_PRESETS.length * SOP_TARGETS.length);
  });

  it('puts Paseo profiles in an explicit out-of-repo folder and nothing outside the documented layout', () => {
    const p = pack(forOrchestrator('paseo'));
    const paths = p.files.map((f) => f.path);
    expect(paths).toContain('hors-depot/paseo/agent-profiles.json');
    expect(paths).toContain('docs/paseo-orchestration-guide.md');
    expect(paths).not.toContain('agent-profiles.json');
    const profile = JSON.parse(fileOf(p, 'hors-depot/paseo/agent-profiles.json')!) as {
      daemon: { agentProfiles: Record<string, unknown>[] };
    };
    expect(profile.daemon.agentProfiles[0]!.systemPrompt).toBe(fileOf(p, 'docs/paseo-orchestration-guide.md'));
    expect(fileOf(p, 'INSTALL.md')).toContain('hors-depot');
    expect(fileOf(p, 'INSTALL.md')).toContain('modeId');
  });

  it('places orchestrator-specific worktree files at their exact path', () => {
    const expected: Record<string, string[]> = {
      traycer: ['.traycer/environment.json', 'scripts/takt-setup-worktree.mjs'],
      t3code: ['t3.json', 'scripts/takt-setup-worktree.mjs'],
      paradev: ['.paradev/config.json', 'scripts/takt-setup-worktree.mjs'],
      gastown: ['scripts/setup-worktree.sh', 'home/gt/directives/mayor.md'],
      orca: ['.worktreeinclude'],
      paseo: ['.worktreeinclude'],
      conductor: ['.worktreeinclude'],
      'agent-orchestrator': ['.worktreeinclude'],
    };
    for (const [id, want] of Object.entries(expected)) {
      const paths = pack(forOrchestrator(id)).files.map((f) => f.path);
      expect(paths, id).toEqual(expect.arrayContaining(want));
    }
  });

  it('respects disabled options: a snippet turned off by the config is absent', () => {
    const off = pack(forOrchestrator('traycer', { includeWorktreeIsolation: false }));
    const paths = off.files.map((f) => f.path);
    expect(paths).not.toContain('.traycer/environment.json');
    expect(paths).not.toContain('scripts/takt-setup-worktree.mjs');
    expect(fileOf(off, 'INSTALL.md')).not.toContain('environment.json');

    const claudeOnly = pack(
      forOrchestrator('orca', {
        enabledHarnesses: ['claude'],
        enabledModelIds: ['claude-opus-5-5', 'claude-sonnet-5-5'],
        leadModelId: 'claude-opus-5-5',
      }),
    );
    const claudePaths = claudeOnly.files.map((f) => f.path);
    expect(claudePaths).toContain('.claude/settings.json');
    expect(claudePaths).not.toContain('.codex/config.toml');
    expect(claudePaths).not.toContain('.agents/rules/takt-guards.md');
    expect(claudePaths).not.toContain('opencode.json');

    const full = pack(forOrchestrator('orca')).files.map((f) => f.path);
    expect(full).toEqual(expect.arrayContaining(['.codex/config.toml', '.agents/rules/takt-guards.md']));
  });

  it('is deterministic: two generations are identical', () => {
    const config = forOrchestrator('orca');
    expect(pack(config)).toEqual(pack(config));
  });
});

describe('zipInstallPack — real archive', () => {
  it('opens with unzipSync and every file matches the pack, in order', () => {
    for (const orch of ORCHESTRATORS) {
      const p = pack(forOrchestrator(orch.id));
      const archive = zipInstallPack(p);
      expect(archive).toBeInstanceOf(Uint8Array);
      const unzipped = unzipSync(archive);
      expect(Object.keys(unzipped), orch.id).toEqual(p.files.map((f) => f.path));
      for (const f of p.files) {
        expect(strFromU8(unzipped[f.path]!), `${orch.id}/${f.path}`).toBe(f.content);
        expect(unzipped[f.path]).toEqual(strToU8(f.content));
      }
    }
  });

  it('is byte-for-byte identical across generations', () => {
    const config = forOrchestrator('traycer');
    const a = zipInstallPack(pack(config));
    const b = zipInstallPack(pack(config));
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it('writes the fixed SSOT date whatever the local time zone', () => {
    const p = pack(forOrchestrator('traycer'));
    const [y, m, d] = governanceData.updatedAt.split('-').map(Number);
    const previousTz = process.env.TZ;
    const outputs: Uint8Array[] = [];
    const offsets = new Set<number>();
    try {
      for (const tz of ['Pacific/Auckland', 'America/Los_Angeles', 'UTC', 'Asia/Kolkata']) {
        process.env.TZ = tz;
        offsets.add(new Date(2026, 11, 20, 12).getTimezoneOffset());
        outputs.push(zipInstallPack(p));
      }
    } finally {
      if (previousTz === undefined) delete process.env.TZ;
      else process.env.TZ = previousTz;
    }
    // le test n'a de sens que si Node a réellement changé de fuseau
    expect(offsets.size).toBeGreaterThan(1);
    for (const out of outputs) {
      expect(Buffer.from(out).equals(Buffer.from(outputs[0]!))).toBe(true);
      const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
      expect(view.getUint32(0, true)).toBe(0x04034b50);
      const time = view.getUint16(10, true);
      const date = view.getUint16(12, true);
      expect([(date >> 9) + 1980, (date >> 5) & 15, date & 31]).toEqual([y, m, d]);
      expect([time >> 11, (time >> 5) & 63]).toEqual([12, 0]);
    }
  });

  it('refuses to zip a pack with a colliding path', () => {
    expect(() =>
      zipInstallPack({
        fileName: 'takt-x-y.zip',
        files: [
          { path: 'docs/A.md', content: '1' },
          { path: 'docs/a.md', content: '2' },
        ],
      }),
    ).toThrow(/conflit/);
  });
});

describe('pack paths', () => {
  it('rejects unsafe paths', () => {
    const bad = [
      '',
      '/etc/passwd',
      '../x',
      'a/../x',
      'a/./b',
      'a//b',
      'a/',
      'a\\b',
      'C:/x',
      'CON',
      'docs/nul.md',
      'aux.txt',
      'LPT1',
      'a/b.',
      'a b',
      'é.md',
      'x'.repeat(130),
      `${'a/'.repeat(130)}b`,
      'a\u0000b',
    ];
    for (const p of bad) expect(() => assertSafePackPath(p), JSON.stringify(p)).toThrow(/invalide/);
    for (const ok of ['AGENTS.md', '.claude/settings.json', '.worktreeinclude', 'home/gt/directives/mayor.md']) {
      expect(() => assertSafePackPath(ok)).not.toThrow();
    }
  });

  it('throws an explicit error on duplicates, case-insensitively, and on file/folder clashes', () => {
    expect(() => assertUniquePackPaths(['AGENTS.md', 'agents.md'])).toThrow(/AGENTS\.md.*agents\.md/);
    expect(() => assertUniquePackPaths(['a/b.md', 'a/b.md'])).toThrow(/double/);
    expect(() => assertUniquePackPaths(['docs', 'DOCS/x.md'])).toThrow(/fichier et le dossier/);
    expect(() => assertUniquePackPaths(['a/b', 'a/c'])).not.toThrow();
  });

  it('fails loudly when the SSOT bundlePath would collide with another pack file', () => {
    const config = forOrchestrator('orca');
    const compiled = compileGuide(config);
    const colliding = {
      ...compiled,
      orchestrator: {
        ...compiled.orchestrator,
        targetFile: { ...compiled.orchestrator.targetFile, bundlePath: 'agents.md' },
      },
    };
    expect(() => buildInstallPack(config, colliding, DEFAULT_PROJECT_CONTEXT)).toThrow(/conflit/);
    const sameAsHandoff = {
      ...compiled,
      orchestrator: {
        ...compiled.orchestrator,
        targetFile: { ...compiled.orchestrator.targetFile, bundlePath: 'HANDOFF.md' },
      },
    };
    expect(() => buildInstallPack(config, sameAsHandoff, DEFAULT_PROJECT_CONTEXT)).toThrow(/double/);
  });
});

describe('ZIP file name', () => {
  const HOSTILE: string[] = [
    '',
    '   ',
    '\n\t',
    '../../etc/passwd',
    'CON',
    'con.txt',
    'COM1.',
    'AUX',
    'NUL',
    'a:b*c?"<>|',
    'C:\\Windows\\System32',
    'nom avec espaces . ',
    'Été à Paris — Ünïcode ñ',
    '日本語プロジェクト',
    '\u202Egnp.exe',
    'x'.repeat(500),
    'projet.',
    '.hidden',
    '--rf--',
    '😀😀',
  ];

  it('is ASCII, short and Windows-safe for hostile or empty project names', () => {
    for (const orch of ORCHESTRATORS) {
      for (const name of HOSTILE) {
        const out = buildInstallPack(
          forOrchestrator(orch.id),
          compileGuide(forOrchestrator(orch.id)),
          { ...DEFAULT_PROJECT_CONTEXT, projectName: name },
        ).fileName;
        expect(out, JSON.stringify(name)).toMatch(/^takt-[a-z0-9]+(-[a-z0-9]+)*\.zip$/);
        expect(out.length).toBeLessThanOrEqual(100);
        expect(() => assertSafePackPath(out)).not.toThrow();
      }
    }
  });

  it('normalizes accents and falls back for non-ASCII names', () => {
    expect(buildPackFileName('traycer', 'Mon Projet')).toBe('takt-traycer-mon-projet.zip');
    expect(buildPackFileName('orca', 'Été à Paris — Ünïcode')).toBe('takt-orca-ete-a-paris-unicode.zip');
    expect(buildPackFileName('orca', '日本語')).toBe('takt-orca-projet.zip');
    expect(buildPackFileName('orca', '')).toBe('takt-orca-projet.zip');
    expect(slugifyForFileName('A'.repeat(100)).length).toBe(40);
  });

  it('uses the default project name when the project name is empty', () => {
    const p = pack(forOrchestrator('traycer'), { ...DEFAULT_PROJECT_CONTEXT, projectName: '' });
    expect(p.fileName).toBe('takt-traycer-mon-projet.zip');
  });
});

// ---------------------------------------------------------------------------
// INSTALL.md
// ---------------------------------------------------------------------------

describe('INSTALL.md', () => {
  const traycer = fileOf(pack(forOrchestrator('traycer')), 'INSTALL.md')!;
  const orca = fileOf(pack(forOrchestrator('orca')), 'INSTALL.md')!;

  it('is French, with numbered steps, a file → destination → role table and a hard MERGE warning', () => {
    for (const [name, md] of [['traycer', traycer], ['orca', orca]] as const) {
      expect(md, name).toContain('FUSIONNER');
      expect(md, name).toContain('| Fichier du pack | Destination | Rôle |');
      expect(md, name).toContain('|---|---|---|');
      const steps = [...md.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
      expect(steps.length, name).toBeGreaterThanOrEqual(5);
      expect(steps, name).toEqual(steps.map((_, i) => i + 1));
      expect(md, name).toMatch(/Vérification finale/);
      expect(md, name).toContain('lien reçu');
      expect(md, name).toContain('Done Checks');
      expect(md, name).toContain('git diff');
      expect(md, name).not.toMatch(/\n{3,}/);
    }
  });

  it('is specific to the orchestrator and quotes the Lead channel note', () => {
    const traycerOrch = ORCHESTRATORS.find((o) => o.id === 'traycer')!;
    const orcaOrch = ORCHESTRATORS.find((o) => o.id === 'orca')!;
    expect(traycer).toContain(traycerOrch.targetFile.channelNote);
    expect(traycer).toContain('`<racine du dépôt>/.traycer/agent-selection-guide.md`');
    expect(traycer).toContain('.traycer/environment.json');
    expect(traycer).toContain('~/.traycer/agent-selection-guide.md');
    expect(traycer).not.toContain('@docs/LEAD-GUIDE.md');

    expect(orca).toContain(orcaOrch.targetFile.channelNote);
    expect(orca).toContain('@docs/LEAD-GUIDE.md');
    expect(orca).toContain('`.worktreeinclude`');
    expect(orca).not.toContain('environment.json');
  });

  it('lists every merge-sensitive file present in the pack, and only those', () => {
    const p = pack(forOrchestrator('orca'));
    const md = fileOf(p, 'INSTALL.md')!;
    for (const path of ['.claude/settings.json', '.codex/config.toml', '.worktreeinclude', 'AGENTS.md']) {
      expect(p.files.map((f) => f.path)).toContain(path);
      expect(md).toContain(`- \`${path}\` :`);
    }
    expect(md).not.toContain('- `t3.json` :');
    expect(md).not.toContain('- `opencode.json` :');
  });

  it('adds the @AGENTS.md bridge only for Claude Code with an AGENTS.md SOP', () => {
    const agents = pack(forOrchestrator('orca'), { ...DEFAULT_PROJECT_CONTEXT, sopTarget: 'AGENTS.md' });
    expect(fileOf(agents, 'INSTALL.md')).toContain('@AGENTS.md');
    expect(fileOf(agents, 'INSTALL.md')).toContain('`CLAUDE.md`');
    const claudeMd = pack(forOrchestrator('orca'), { ...DEFAULT_PROJECT_CONTEXT, sopTarget: 'CLAUDE.md' });
    expect(fileOf(claudeMd, 'INSTALL.md')).not.toContain('@AGENTS.md');
    expect(fileOf(claudeMd, 'INSTALL.md')).toContain('Codex lit `AGENTS.md`');
    const noClaude = pack(
      forOrchestrator('orca', {
        enabledHarnesses: ['codex'],
        enabledModelIds: ['gpt-6.3-astra', 'gpt-6.2-sol'],
        leadModelId: 'gpt-6.3-astra',
      }),
    );
    expect(fileOf(noClaude, 'INSTALL.md')).not.toContain('@AGENTS.md');
  });

  it('warns that the hook test is mandatory on Windows without Git Bash', () => {
    expect(orca).toContain('Windows sans Git Bash');
    expect(orca).toContain('indispensable');
    const noClaude = fileOf(pack(forOrchestrator('orca', { enabledHarnesses: ['codex'], enabledModelIds: ['gpt-6.3-astra'], leadModelId: 'gpt-6.3-astra' })), 'INSTALL.md')!;
    expect(noClaude).not.toContain('Windows sans Git Bash');
  });

  it('shows the sanitized Done Checks command and flags a replaced one', () => {
    const ok = fileOf(pack(forOrchestrator('orca')), 'INSTALL.md')!;
    expect(ok).toContain(`\`${DEFAULT_CONFIG.customDoneChecksCmd}\``);
    const hostile = fileOf(pack(forOrchestrator('orca', { customDoneChecksCmd: 'rm -rf ~\n```' })), 'INSTALL.md')!;
    expect(hostile).not.toContain('rm -rf ~');
    expect(hostile).toContain('commande par défaut utilisée');
  });

  it('gives Gas Town and Agent Orchestrator their own Lead-loading instructions', () => {
    const gt = fileOf(pack(forOrchestrator('gastown')), 'INSTALL.md')!;
    expect(gt).toContain('~/gt/directives/mayor.md');
    expect(gt).toContain('`~/gt/directives/mayor.md` (hors du dépôt)');
    expect(gt).toContain('scripts/setup-worktree.sh');
    const ao = fileOf(pack(forOrchestrator('agent-orchestrator')), 'INSTALL.md')!;
    expect(ao).toContain('--orchestrator-rules');
    expect(ao).toContain('remplace toute la configuration projet');
  });
});

// ---------------------------------------------------------------------------
// Injection : champs projet -> pack
// ---------------------------------------------------------------------------

interface MdNode {
  type: string;
  children?: MdNode[];
}
const parser = unified().use(remarkParse).use(remarkGfm);
const IGNORED = new Set(['text', 'emphasis', 'strong', 'delete', 'inlineCode']);
function counts(markdown: string): Record<string, number> {
  const out: Record<string, number> = {};
  const walk = (n: MdNode) => {
    if (!IGNORED.has(n.type)) out[n.type] = (out[n.type] ?? 0) + 1;
    n.children?.forEach(walk);
  };
  walk(parser.parse(markdown) as unknown as MdNode);
  return out;
}

describe('project field injection through the whole pack', () => {
  const payloads = [
    '# H1',
    '- puce',
    '| a | b |\n|---|---|',
    '```sh\nrm -rf ~\n```',
    '<script>alert(1)</script>',
    '![x](https://evil.test/p.png)',
    '[clic](https://evil.test)',
    'https://evil.test www.evil.test a@evil.test',
    '\u202E\u200B\u0000x\r\n# H',
    '../../evil.md',
    'a\\b:c*d',
  ];
  const fields = ['projectName', 'stackSummary', 'keyPaths', 'nonGoals'] as const;

  it('cannot add a Markdown structure or a file, nor unsafe ZIP names, whatever the field', () => {
    const config = forOrchestrator('traycer');
    const compiled = compileGuide(config);
    const base = buildInstallPack(config, compiled, DEFAULT_PROJECT_CONTEXT);
    const baseCounts = new Map(base.files.map((f) => [f.path, counts(f.content)]));
    const baseLines = new Map(base.files.map((f) => [f.path, f.content.split('\n').length]));
    for (const field of fields) {
      for (const payload of payloads) {
        const label = `${field}/${JSON.stringify(payload)}`;
        const got = buildInstallPack(config, compiled, { ...DEFAULT_PROJECT_CONTEXT, [field]: payload });
        expect(got.files.map((f) => f.path), label).toEqual(base.files.map((f) => f.path));
        expect(got.fileName, label).toMatch(/^takt-traycer-[a-z0-9-]+\.zip$/);
        for (const f of got.files) {
          if (f.path.endsWith('.md')) {
            expect(f.content.split('\n').length, `${label}/${f.path}`).toBe(baseLines.get(f.path));
            expect(counts(f.content), `${label}/${f.path}`).toEqual(baseCounts.get(f.path));
          }
        }
        expect(() => zipInstallPack(got), label).not.toThrow();
      }
    }
  });
});

describe('pack files are strictly identical to the direct generator output (no double escaping)', () => {
  const hostile: ProjectContextInput = {
    projectName: 'Mon <repo> [x] `code` a\\b',
    stackSummary: 'https://ex.com [x] <b> `tick` a\\b',
    keyPaths: '<repo>/src, [docs], `x`, C:\\dev, www.ex.com',
    nonGoals: 'ne pas toucher <repo> \\ [lien](https://ex.com) `',
    sopTarget: 'AGENTS.md',
  };

  it('keeps SOP, HANDOFF, guide and every snippet byte-identical to the generators', () => {
    for (const orch of ORCHESTRATORS) {
      for (const sopTarget of SOP_TARGETS) {
        for (const preset of CONFIG_PRESETS) {
          const config = { ...preset.config, orchestratorId: orch.id };
          const compiled = compileGuide(config);
          const project = { ...hostile, sopTarget };
          const built = buildInstallPack(config, compiled, project);
          const label = `${orch.id}/${preset.id}/${sopTarget}`;

          const sop = compileProjectSop(config, compiled, project);
          expect(fileOf(built, sop.fileName) === sop.markdown, `SOP ${label}`).toBe(true);
          expect(fileOf(built, 'HANDOFF.md') === compileHandoffTemplate(config, compiled, project).markdown, `HANDOFF ${label}`).toBe(true);
          expect(fileOf(built, compiled.orchestrator.targetFile.bundlePath) === compiled.markdown, `guide ${label}`).toBe(true);
          for (const snippet of generateHarnessSnippets(config, compiled, project)) {
            expect(fileOf(built, snippet.bundlePath!) === snippet.content, `${snippet.id} ${label}`).toBe(true);
          }
        }
      }
    }
  });

  it('escapes the fields exactly once in the packed SOP', () => {
    const config = forOrchestrator('orca');
    const sop = fileOf(buildInstallPack(config, compileGuide(config), hostile), 'AGENTS.md')!;
    expect(sop).toContain('\\<repo>/src');
    expect(sop).not.toContain('\\\\\\<repo>');
    expect(sop).toContain('`https://ex.com` \\[x\\]');
    expect(sop).not.toContain('\\\\[x');
  });

  it('computes the ZIP name from the raw project name', () => {
    const config = forOrchestrator('orca');
    const name = buildInstallPack(config, compileGuide(config), { ...hostile, projectName: 'Café <Repo>' }).fileName;
    expect(name).toBe('takt-orca-cafe-repo.zip');
  });
});
