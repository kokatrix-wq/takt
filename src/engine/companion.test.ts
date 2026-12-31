import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';
import { ORCHESTRATORS } from '../data/ssot';
import { compileGuide } from './compiler';
import {
  ANTIGRAVITY_RULE_MAX_CHARS,
  DEFAULT_PROJECT_CONTEXT,
  WORKTREE_LOCAL_FILES,
  WORKTREE_SETUP_SCRIPTS,
  buildClaudeGuardCommand,
  compileHandoffTemplate,
  compileProjectSop,
  generateHarnessSnippets,
  normalizeProjectContext,
  sanitizeProjectField,
  ssotUpdatedAtMs,
  type ProjectContextInput,
} from './companion';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from './presets';
import { buildShareableUrl, decodeConfigFromHash, encodeConfigToHash } from './urlState';
import type { GeneratorConfig } from '../types/schema';

/** Les 6 presets appliqués à chacun des 8 orchestrateurs. */
function allConfigs(): { label: string; config: GeneratorConfig }[] {
  return ORCHESTRATORS.flatMap((orch) =>
    CONFIG_PRESETS.map((preset) => ({
      label: `${orch.id} × ${preset.id}`,
      config: { ...preset.config, orchestratorId: orch.id },
    })),
  );
}

const SOP_TARGETS = ['AGENTS.md', 'CLAUDE.md'] as const;

describe('URL state sharing (stateless, zero localStorage)', () => {
  it('encodes and decodes GeneratorConfig round-trip via URL hash without data loss', () => {
    const preset = CONFIG_PRESETS[1]!.config;
    const hash = encodeConfigToHash(preset);
    expect(hash.startsWith('#config=')).toBe(true);

    const decoded = decodeConfigFromHash(hash);
    expect(decoded.error).toBeNull();
    expect(decoded.config).toEqual(preset);

    const url = buildShareableUrl(preset, 'https://takt-rose.vercel.app/#old');
    expect(url).toBe(`https://takt-rose.vercel.app/${hash}`);
  });

  it('handles Unicode Done Checks commands and rejects malformed hashes cleanly', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      customDoneChecksCmd: 'npm run vérif && npm run test',
    };
    const decoded = decodeConfigFromHash(encodeConfigToHash(cfg));
    expect(decoded.error).toBeNull();
    expect(decoded.config?.customDoneChecksCmd).toBe(cfg.customDoneChecksCmd);

    expect(decodeConfigFromHash('')).toEqual({ config: null, error: null });
    expect(decodeConfigFromHash('#section-2')).toEqual({ config: null, error: null });
    expect(decodeConfigFromHash('#config=not-valid-base64!!!').error).toBeTruthy();
  });
});

describe('Companion generators (Project SOP, HANDOFF.md, Native Harness Snippets)', () => {
  it('generates a compact AGENTS.md and CLAUDE.md strictly under 60 lines without duplicating Lead matrix', () => {
    const compiled = compileGuide(DEFAULT_CONFIG);
    const agentsSop = compileProjectSop(DEFAULT_CONFIG, compiled, {
      ...DEFAULT_PROJECT_CONTEXT,
      projectName: 'Takt Demo',
      sopTarget: 'AGENTS.md',
    });

    expect(agentsSop.fileName).toBe('AGENTS.md');
    expect(agentsSop.markdown).toContain('# Takt Demo — SOP Projet (AGENTS.md)');
    expect(agentsSop.markdown).toContain(DEFAULT_CONFIG.customDoneChecksCmd);
    expect(agentsSop.metrics.lineCount).toBeLessThanOrEqual(60);
    expect(agentsSop.metrics.healthReason).toContain('SOP Workers');

    const claudeSop = compileProjectSop(DEFAULT_CONFIG, compiled, {
      ...DEFAULT_PROJECT_CONTEXT,
      sopTarget: 'CLAUDE.md',
    });
    expect(claudeSop.fileName).toBe('CLAUDE.md');
    expect(claudeSop.markdown).toContain('#59309');
  });

  it('never makes the SOP point at itself as the Lead matrix file (8 orchestrators × 2 sopTarget)', () => {
    for (const orch of ORCHESTRATORS) {
      const config = { ...DEFAULT_CONFIG, orchestratorId: orch.id };
      const compiled = compileGuide(config);
      for (const sopTarget of SOP_TARGETS) {
        const sop = compileProjectSop(config, compiled, { ...DEFAULT_PROJECT_CONTEXT, sopTarget });
        const ref = /matrice de sélection du Lead \(`([^`]+)`\)/.exec(sop.markdown)?.[1];
        expect(ref, `${orch.id}/${sopTarget}`).toBeTruthy();
        expect(ref).not.toBe(sop.fileName);
        expect(ref).not.toBe('AGENTS.md');
        expect(ref).not.toBe('CLAUDE.md');
        expect(ref).toBe(orch.targetFile.fileName);
      }
    }
  });

  it('labels isolation from worktreeInclude / setupFile, without the legacy native value', () => {
    const labelFor = (orchestratorId: string) => {
      const config = { ...DEFAULT_CONFIG, orchestratorId };
      return compileProjectSop(config, compileGuide(config), DEFAULT_PROJECT_CONTEXT).markdown;
    };
    expect(labelFor('orca')).toContain('(`.worktreeinclude` (chemins littéraux))');
    expect(labelFor('traycer')).toContain('(`.traycer/environment.json`)');
    expect(labelFor('paradev')).toContain('(`.paradev/config.json`)');
    expect(labelFor('t3code')).toContain('(`t3.json`)');
    expect(labelFor('gastown')).toContain('(script d’initialisation)');
    expect(labelFor('orca')).not.toContain('natif');
    const off = { ...DEFAULT_CONFIG, includeWorktreeIsolation: false };
    expect(compileProjectSop(off, compileGuide(off), DEFAULT_PROJECT_CONTEXT).markdown).not.toContain('Isolation');
  });

  it('generates a HANDOFF.md tailored to strict single-lead vs fallback-allowed mode', () => {
    const strictCfg: GeneratorConfig = { ...DEFAULT_CONFIG, singleLeadStrict: true };
    const strictHandoff = compileHandoffTemplate(
      strictCfg,
      compileGuide(strictCfg),
      DEFAULT_PROJECT_CONTEXT,
    );
    expect(strictHandoff.fileName).toBe('HANDOFF.md');
    expect(strictHandoff.markdown).toContain('Mode Lead unique strict');
    expect(strictHandoff.markdown).toContain('git rev-parse --short HEAD');
    expect(strictHandoff.metrics.healthReason).toContain('HANDOFF.md');

    const fallbackCfg: GeneratorConfig = { ...DEFAULT_CONFIG, singleLeadStrict: false };
    const fallbackHandoff = compileHandoffTemplate(
      fallbackCfg,
      compileGuide(fallbackCfg),
      DEFAULT_PROJECT_CONTEXT,
    );
    expect(fallbackHandoff.markdown).toContain('Repli Lead autorisé');
  });

  it('replaces an invalid or hostile Done Checks command everywhere with the default', () => {
    for (const cmd of ['', 'a\nb', 'x ```bash', 'y\u202Ez', 'z'.repeat(600)]) {
      const config: GeneratorConfig = { ...DEFAULT_CONFIG, customDoneChecksCmd: cmd };
      const compiled = compileGuide(config);
      const sop = compileProjectSop(config, compiled, DEFAULT_PROJECT_CONTEXT).markdown;
      const handoff = compileHandoffTemplate(config, compiled, DEFAULT_PROJECT_CONTEXT).markdown;
      expect(sop).toContain(DEFAULT_CONFIG.customDoneChecksCmd);
      expect(handoff).toContain(`\`${DEFAULT_CONFIG.customDoneChecksCmd}\``);
      expect(sop.split('```')).toHaveLength(3);
    }
  });

  it('generates native snippets strictly for active harnesses and target orchestrator', () => {
    const fullCompiled = compileGuide(DEFAULT_CONFIG);
    const fullSnippets = generateHarnessSnippets(DEFAULT_CONFIG, fullCompiled);
    const ids = fullSnippets.map((s) => s.id);
    expect(ids).toContain('claude-settings');
    expect(ids).toContain('codex-config');
    expect(ids).toContain('antigravity-rules');
    expect(ids).toContain('traycer-environment-json');
    expect(ids).toContain('worktree-setup-script');

    // Codex config must include 270000 auto-compact guard against #32486, and no undocumented key
    const codexSnippet = fullSnippets.find((s) => s.id === 'codex-config')!;
    expect(codexSnippet.content).toContain('model_auto_compact_token_limit = 270000');
    expect(codexSnippet.content).not.toContain('fork_context =');
    expect(codexSnippet.content).toContain('max_concurrent_threads_per_session = 3');

    // Claude-only on T3 Code must omit Codex/Antigravity snippets and emit t3.json + its script
    const claudeT3: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      orchestratorId: 't3code',
      enabledHarnesses: ['claude'],
      enabledModelIds: ['claude-opus-5-5', 'claude-sonnet-5-5'],
      leadModelId: 'claude-opus-5-5',
    };
    const t3Snippets = generateHarnessSnippets(claudeT3, compileGuide(claudeT3));
    expect(t3Snippets.map((s) => s.id)).toEqual([
      'claude-settings',
      't3code-worktree-json',
      'worktree-setup-script',
    ]);
  });

  it('omits every worktree snippet when isolation is disabled and keeps only active harnesses', () => {
    const off: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      orchestratorId: 'orca',
      includeWorktreeIsolation: false,
      enabledHarnesses: ['claude'],
      enabledModelIds: ['claude-opus-5-5', 'claude-sonnet-5-5'],
      leadModelId: 'claude-opus-5-5',
    };
    expect(generateHarnessSnippets(off, compileGuide(off)).map((s) => s.id)).toEqual(['claude-settings']);
  });
});

// ---------------------------------------------------------------------------
// Entrées projet non fiables
// ---------------------------------------------------------------------------

// `inlineCode` est ignoré : les jetons ressemblant à une URL ou un e-mail sont volontairement mis en code inline.
const AST_IGNORED = new Set(['text', 'emphasis', 'strong', 'delete', 'inlineCode']);
const markdownParser = unified().use(remarkParse).use(remarkGfm);

interface MdNode {
  type: string;
  children?: MdNode[];
}

/** Comptage des types de nœuds MDAST (hors texte et emphases) : une injection ne doit en ajouter aucun. */
function structureCounts(markdown: string): Record<string, number> {
  const counts: Record<string, number> = {};
  const walk = (node: MdNode) => {
    if (!AST_IGNORED.has(node.type)) counts[node.type] = (counts[node.type] ?? 0) + 1;
    node.children?.forEach(walk);
  };
  walk(markdownParser.parse(markdown) as unknown as MdNode);
  return counts;
}

const INJECTION_PAYLOADS: readonly string[] = [
  '# Titre',
  '## Sous-titre\n# Autre',
  '- élément',
  '* élément',
  '1. élément',
  '> citation',
  '---',
  '===',
  'Titre\n===',
  '| a | b |\n|---|---|\n| 1 | 2 |',
  '```js\nalert(1)\n```',
  '~~~\nx\n~~~',
  '\n\n    code indenté',
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  '<!-- commentaire -->',
  '![x](https://evil.test/p.png)',
  '[clic](https://evil.test)',
  '[ref]: https://evil.test\n[ref]',
  '[x][y]\n\n[y]: https://evil.test',
  'https://evil.test/x',
  'www.evil.test',
  'user@evil.test',
  '<https://evil.test>',
  '`code`',
  '``a`b``',
  '\\[x](https://evil.test)',
  '\\',
  'fin \\',
  'a\r# H',
  'a\u2028# H',
  'a\u2029- b',
  'a\u0085# H',
  'a\u000B# H',
  'a\u000C# H',
  '\u202E\u2066bidi\u2069',
  'zero\u200Bwidth\u200D\uFEFF\u2060',
  '\u{E0041}\u{E0042}tag',
  'ctrl\u0000\u0007\u001B[31m\u007F\u009F',
  '- [x] tâche',
  '[^1]\n\n[^1]: note',
  '&lt;script&gt;',
  'x'.repeat(5000),
];

const NAME_LIMIT = 120;

describe('Project context sanitization (untrusted `#config=` input)', () => {
  const fields = ['projectName', 'stackSummary', 'keyPaths', 'nonGoals'] as const;
  // eslint-disable-next-line no-control-regex
  const FORBIDDEN_CHARS_RE = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u2028\u2029\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]|[\u{E0000}-\u{E007F}]/u;

  it('keeps ordinary text readable', () => {
    const ctx = normalizeProjectContext({
      projectName: 'C++ <repo> a_b',
      stackSummary: 'src/ (code), C++, a_b',
      keyPaths: 'src/ (code), <repo>/docs',
      nonGoals: 'ne pas toucher à <repo>',
      sopTarget: 'AGENTS.md',
    });
    expect(ctx.projectName).toBe('C++ \\<repo> a_b');
    expect(ctx.stackSummary).toBe('src/ (code), C++, a_b');
    expect(ctx.keyPaths).toContain('src/ (code)');
    expect(ctx.keyPaths).toContain('<repo>/docs');
    expect(sanitizeProjectField('`code`', 50)).toBe('\\`code\\`');
    expect(sanitizeProjectField('voir https://x.test/a et b@c.fr', 80)).toBe('voir `https://x.test/a` et `b@c.fr`');
    const config = DEFAULT_CONFIG;
    const sop = compileProjectSop(config, compileGuide(config), ctx).markdown;
    for (const text of ['src/ (code)', 'C++', 'a_b', '<repo>']) expect(sop).toContain(text);
  });

  it('falls back to the defaults on empty, blank, invisible-only or non-string values', () => {
    for (const value of ['', '   ', '\n\t', '\u200B\u202E', undefined, null, 42]) {
      const ctx = normalizeProjectContext({
        projectName: value as unknown as string,
        stackSummary: value as unknown as string,
        keyPaths: value as unknown as string,
        nonGoals: value as unknown as string,
        sopTarget: 'nope' as unknown as 'AGENTS.md',
      });
      expect(ctx.projectName).toBe(DEFAULT_PROJECT_CONTEXT.projectName);
      expect(ctx.stackSummary).toBe(DEFAULT_PROJECT_CONTEXT.stackSummary);
      expect(ctx.keyPaths).toBe(sanitizeProjectField(DEFAULT_PROJECT_CONTEXT.keyPaths, 1000));
      expect(ctx.nonGoals).toBe(sanitizeProjectField(DEFAULT_PROJECT_CONTEXT.nonGoals, 2000));
      expect(ctx.sopTarget).toBe('AGENTS.md');
    }
    expect(normalizeProjectContext(undefined).projectName).toBe(DEFAULT_PROJECT_CONTEXT.projectName);
  });

  it('truncates long values and never emits control, bidi or zero-width characters', () => {
    for (const payload of INJECTION_PAYLOADS) {
      const out = sanitizeProjectField(payload, NAME_LIMIT);
      expect(out, JSON.stringify(payload)).not.toMatch(FORBIDDEN_CHARS_RE);
      expect(out).not.toContain('\n');
      expect(Array.from(out).length).toBeLessThanOrEqual(NAME_LIMIT * 2);
    }
    const long = sanitizeProjectField('é'.repeat(5000), 50);
    expect(Array.from(long).length).toBeLessThanOrEqual(50);
    expect(long.endsWith('…')).toBe(true);
  });

  for (const field of fields) {
    it(`cannot open a block, HTML, image or link through ${field} (SOP × 2 targets, HANDOFF)`, () => {
      const config = DEFAULT_CONFIG;
      const compiled = compileGuide(config);
      const baselines = new Map<string, { counts: Record<string, number>; lines: number }>();
      const measure = (kind: string, project: ProjectContextInput) => {
        const markdown =
          kind === 'handoff'
            ? compileHandoffTemplate(config, compiled, project).markdown
            : compileProjectSop(config, compiled, { ...project, sopTarget: kind as 'AGENTS.md' | 'CLAUDE.md' }).markdown;
        return { markdown, counts: structureCounts(markdown), lines: markdown.split('\n').length };
      };
      for (const kind of ['AGENTS.md', 'CLAUDE.md', 'handoff']) {
        const base = measure(kind, DEFAULT_PROJECT_CONTEXT);
        baselines.set(kind, { counts: base.counts, lines: base.lines });
      }
      for (const payload of INJECTION_PAYLOADS) {
        for (const kind of ['AGENTS.md', 'CLAUDE.md', 'handoff']) {
          const got = measure(kind, { ...DEFAULT_PROJECT_CONTEXT, [field]: payload });
          const base = baselines.get(kind)!;
          const label = `${field}/${kind}/${JSON.stringify(payload).slice(0, 60)}`;
          expect(got.lines, label).toBe(base.lines);
          expect(got.counts, label).toEqual(base.counts);
          expect(got.markdown, label).not.toMatch(FORBIDDEN_CHARS_RE);
        }
      }
    });
  }
});

// ---------------------------------------------------------------------------
// Hook Claude Code : exécution réelle de la commande générée
// ---------------------------------------------------------------------------

function canRun(bin: string, args: string[]): boolean {
  try {
    return spawnSync(bin, args, { encoding: 'utf8', timeout: 20_000 }).status === 0;
  } catch {
    return false;
  }
}

interface ShellRunner {
  name: string;
  /** Lance la commande de hook dans ce shell, JSON d'événement sur stdin. */
  run: (command: string, input: string) => Promise<{ status: number | null; stderr: string }>;
}

function runAsync(bin: string, args: string[], input: string, shell = false): Promise<{ status: number | null; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { shell, stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (c: string) => (stderr += c));
    const timer = setTimeout(() => child.kill(), 90_000);
    child.on('close', (status) => {
      clearTimeout(timer);
      resolve({ status, stderr });
    });
    child.stdin.on('error', () => undefined);
    child.stdin.end(input);
  });
}

const SHELLS: ShellRunner[] = [
  {
    name: process.platform === 'win32' ? 'cmd.exe (shell par défaut de Node)' : '/bin/sh',
    run: (command, input) => runAsync(command, [], input, true),
  },
];
if (canRun('bash', ['-c', 'exit 0'])) {
  SHELLS.push({ name: 'bash', run: (command, input) => runAsync('bash', ['-c', command], input) });
}
if (process.platform === 'win32' && canRun('powershell', ['-NoProfile', '-NonInteractive', '-Command', 'exit 0'])) {
  // « -Command » seul renvoie 1 dès qu'une commande native échoue : un lanceur de hooks sous PowerShell doit
  // transmettre $LASTEXITCODE (hypothèse documentée dans le rapport, non vérifiable ici).
  SHELLS.push({
    name: 'Windows PowerShell (-Command, exit $LASTEXITCODE)',
    run: (command, input) =>
      runAsync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `${command}; exit $LASTEXITCODE`], input),
  });
}

const hookInput = (filePath: string, tool = 'Edit') =>
  JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: tool, tool_input: { file_path: filePath } });

const BLOCKED_PATHS = [
  '.env',
  '/repo/.env',
  'C:\\repo\\.env',
  '.env.local',
  '/repo/.env.production',
  'C:\\repo\\sub\\.env.test',
  '.ENV',
  '.env ',
  '.env.prod',
  '.env.example.local',
  '.env.examples',
  '.env.EXAMPLE',
  '.env.example ',
  '.env.example/.env',
  '.claude/settings.json',
  '/repo/.claude/settings.local.json',
  'C:\\repo\\.claude\\settings.json',
  '.claude\\settings.local.json',
  'src/../.env',
];
const ALLOWED_PATHS = [
  '.env.example',
  '/repo/.env.sample',
  'C:\\repo\\.env.template',
  'config.environment.ts',
  '.envrc.md',
  'src/env.ts',
  'vscode/settings.json',
  '.vscode/settings.json',
  'settings.json',
  'src\\settings.json',
  'docs/.env-guide.md',
  'src/app.ts',
  '',
];

describe('Claude Code PreToolUse hook (command executed for real)', () => {
  const command = buildClaudeGuardCommand();

  it('uses only characters that bash, PowerShell and cmd.exe pass through untouched', () => {
    const script = /^node -e "(.*)"$/s.exec(command)?.[1] ?? '';
    expect(script.length).toBeGreaterThan(100);
    expect(script).not.toMatch(/["\\$`%!^&<>\n]/);
    expect(command).not.toContain('CLAUDE_FILE_PATH');
  });

  for (const shell of SHELLS) {
    it(`blocks sensitive paths (exit 2) and lets the others through (exit 0) — ${shell.name}`, async () => {
      const blocked = shell === SHELLS[0] ? BLOCKED_PATHS : BLOCKED_PATHS.slice(0, 4);
      const allowed = shell === SHELLS[0] ? ALLOWED_PATHS : ALLOWED_PATHS.slice(0, 6);
      const results = await Promise.all([
        ...blocked.map(async (p) => ({ p, want: 2, r: await shell.run(command, hookInput(p, 'Write')) })),
        ...allowed.map(async (p) => ({ p, want: 0, r: await shell.run(command, hookInput(p)) })),
      ]);
      for (const { p, want, r } of results) {
        expect(r.status, `${JSON.stringify(p)} -> ${r.stderr}`).toBe(want);
        if (want === 2) expect(r.stderr).toContain('Takt guard');
      }
    }, 240_000);

    it(`fails closed (exit 2) on unreadable input and accepts JSON without a path — ${shell.name}`, async () => {
      const cases: [string, number][] = [
        ['', 2],
        ['not json', 2],
        ['{"tool_input":', 2],
        ['null', 2],
        ['[]', 2],
        [JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls' } }), 0],
        [JSON.stringify({ tool_input: { notebook_path: 'x/.env' } }), 2],
        [`\uFEFF${hookInput('.env')}`, 2],
      ];
      const results = await Promise.all(cases.map(async ([input, want]) => ({ input, want, r: await shell.run(command, input) })));
      for (const { input, want, r } of results) expect(r.status, JSON.stringify(input)).toBe(want);
    }, 240_000);
  }

  it('uses documented permissions.deny syntax and no undocumented setting', () => {
    const compiled = compileGuide(DEFAULT_CONFIG);
    const snippet = generateHarnessSnippets(DEFAULT_CONFIG, compiled).find((s) => s.id === 'claude-settings')!;
    const settings = JSON.parse(snippet.content) as {
      permissions: { deny: string[] };
      hooks: { PreToolUse: { matcher: string; hooks: { type: string; command: string }[] }[] };
    };
    expect(Object.keys(settings).sort()).toEqual(['hooks', 'permissions']);
    expect(snippet.content).not.toContain('maxSubagents');
    expect(settings.permissions.deny).toEqual(
      expect.arrayContaining([
        'Read(.env)',
        'Read(.env.*)',
        'Read(//proc/self/environ)',
        'Edit(.claude/settings.json)',
        'Edit(.claude/settings.local.json)',
        'Bash(rm -rf *)',
      ]),
    );
    // « ! » ne découpe que ce qui le précède.
    const deny = settings.permissions.deny;
    for (const verb of ['Read', 'Edit']) {
      expect(deny.filter((rule) => rule.startsWith(`${verb}(!`))).toEqual(
        ['.env.example', '.env.sample', '.env.template'].map((f) => `${verb}(!${f})`),
      );
      expect(deny.indexOf(`${verb}(!.env.example)`)).toBeGreaterThan(deny.indexOf(`${verb}(.env.*)`));
    }
    for (const rule of settings.permissions.deny) expect(rule).toMatch(/^(Read|Edit|Bash)\([^()]+\)$/);
    expect(settings.hooks.PreToolUse[0]!.matcher).toBe('Edit|Write|MultiEdit|NotebookEdit');
    expect(settings.hooks.PreToolUse[0]!.hooks[0]).toEqual({ type: 'command', command });
  });
});

// ---------------------------------------------------------------------------
// Snippets : cohérence sur 8 orchestrateurs × 6 presets × 2 sopTarget
// ---------------------------------------------------------------------------

/** Mini-validateur TOML : tables, clés `k = v` uniques, clés racine avant la première table. */
function parseSimpleToml(content: string): Map<string, string> {
  const keys = new Map<string, string>();
  let table = '';
  const tables = new Set<string>();
  for (const [i, raw] of content.split('\n').entries()) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const where = `ligne ${i + 1} : ${line}`;
    const tableMatch = /^\[([A-Za-z0-9_.-]+)\]$/.exec(line);
    if (tableMatch) {
      if (tables.has(tableMatch[1]!)) throw new Error(`table en double (${where})`);
      tables.add(tableMatch[1]!);
      table = `${tableMatch[1]}.`;
      continue;
    }
    const kv = /^([A-Za-z0-9_-]+) = ("[^"\n]*"|-?\d+|true|false)$/.exec(line);
    if (!kv) throw new Error(`TOML invalide (${where})`);
    const key = `${table}${kv[1]}`;
    if (keys.has(key)) throw new Error(`clé en double (${where})`);
    keys.set(key, kv[2]!);
  }
  return keys;
}

const PASEO_PROFILE_KEYS = new Set([
  'id', 'name', 'provider', 'model', 'modeId', 'thinkingOptionId', 'systemPrompt', 'notes',
]);

describe('Harness snippets across 8 orchestrators × 6 presets × 2 sopTarget', () => {
  it('produces unique, parseable, documented configuration files', () => {
    let checked = 0;
    for (const { label, config } of allConfigs()) {
      const compiled = compileGuide(config);
      for (const sopTarget of SOP_TARGETS) {
        const snippets = generateHarnessSnippets(config, compiled, { sopTarget });
        const where = `${label} / ${sopTarget}`;

        const bundlePaths = snippets.flatMap((s) => (s.bundlePath ? [s.bundlePath.toLowerCase()] : []));
        expect(new Set(bundlePaths).size, `chemins dupliqués (${where})`).toBe(bundlePaths.length);
        expect(new Set(snippets.map((s) => s.id)).size, `ids dupliqués (${where})`).toBe(snippets.length);
        for (const s of snippets) {
          expect(s.bundlePath, `${where}/${s.id}`).toBeTruthy();
          expect(s.bundlePath!.endsWith(`/${s.fileName}`) || s.bundlePath === s.fileName, s.id).toBe(true);
        }

        for (const s of snippets) {
          const here = `${where}/${s.id}`;
          if (s.language === 'json') {
            const json = JSON.parse(s.content) as Record<string, unknown>;
            expect(typeof json, here).toBe('object');
            expect(s.content, here).not.toContain('_taktNote');
            expect(s.content, here).not.toContain('maxSubagents');
            if (s.id === 'paseo-profiles-guard') {
              const profiles = (json as { daemon: Record<string, { [k: string]: unknown }[]> }).daemon.agentProfiles!;
              expect(Object.keys((json as { daemon: object }).daemon)).toEqual(['agentProfiles']);
              for (const p of profiles) {
                for (const k of Object.keys(p)) expect(PASEO_PROFILE_KEYS.has(k), `${here}: ${k}`).toBe(true);
                for (const required of ['id', 'name', 'provider']) expect(p[required], here).toBeTruthy();
                expect(p.modeId, here).toBeUndefined();
                expect(p.thinkingOptionId, here).toBeUndefined();
              }
              expect(s.bundlePath).toMatch(/^hors-depot\//);
            }
            if (s.id === 'traycer-environment-json') {
              const env = json as { setup: object; teardown: object; updatedAt: number };
              for (const part of [env.setup, env.teardown]) {
                expect(Object.keys(part).sort(), here).toEqual(['default', 'linux', 'macos', 'windows']);
              }
              expect(env.updatedAt).toBe(ssotUpdatedAtMs());
              expect(Object.keys(json).sort()).toEqual(['setup', 'teardown', 'updatedAt']);
            }
            if (s.id === 't3code-worktree-json') {
              const t3 = json as { scripts: { name: string; command: string; runOnWorktreeCreate: boolean }[] };
              expect(t3.scripts).toHaveLength(1);
              expect(t3.scripts[0]).toMatchObject({ runOnWorktreeCreate: true });
              expect(t3.scripts[0]!.command).toContain('takt-setup-worktree.mjs');
              expect(s.content).not.toContain('../');
            }
            if (s.id === 'paradev-config-json') {
              expect(Object.keys(json).sort()).toEqual(['setup', 'teardown']);
            }
            if (s.id === 'opencode-config') {
              expect((json as { instructions: string[] }).instructions).toEqual([sopTarget]);
              expect(Object.keys(json).sort()).toEqual(['$schema', 'compaction', 'instructions']);
              expect(s.reason).toContain('v2.3.2');
            }
            if (s.id === 'claude-settings') {
              expect(Object.keys(json).sort()).toEqual(['hooks', 'permissions']);
            }
          }
          if (s.language === 'toml') {
            const keys = parseSimpleToml(s.content);
            expect([...keys.keys()].sort()).toEqual([
              'agents.max_concurrent_threads_per_session',
              'approval_policy',
              'model',
              'model_auto_compact_token_limit',
              'model_reasoning_effort',
            ]);
            expect(s.content).not.toContain('fork_context =');
          }
          if (s.id === 'worktree-include-literal') {
            const entries = s.content.split('\n').filter((l) => l !== '');
            expect(entries, here).toEqual([...WORKTREE_LOCAL_FILES]);
            for (const e of entries) expect(e, here).toMatch(/^[A-Za-z0-9._/-]+$/);
            expect(s.content).not.toMatch(/[*?[\]!#]/);
          }
          if (s.id === 'antigravity-rules') {
            expect(s.bundlePath).toBe('.agents/rules/takt-guards.md');
            expect(s.pathHint).toBe('<repo>/.agents/rules/takt-guards.md');
            expect(s.content.startsWith('---\ntrigger: always_on\n')).toBe(true);
            expect(s.content.length).toBeLessThanOrEqual(ANTIGRAVITY_RULE_MAX_CHARS);
            const numbers = [...s.content.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
            expect(numbers, here).toEqual(numbers.map((_, i) => i + 1));
          }
        }
        checked += 1;
      }
    }
    expect(checked).toBe(ORCHESTRATORS.length * CONFIG_PRESETS.length * SOP_TARGETS.length);
  });

  it('numbers Antigravity rules continuously when conditional rules are absent', () => {
    const base = allConfigs().find((c) => c.config.enabledHarnesses.includes('antigravity'))!.config;
    const hydrogenOnly: GeneratorConfig = {
      ...base,
      enabledModelIds: ['gemini-4-hydrogen', 'claude-opus-5-5'],
      enabledHarnesses: ['antigravity', 'claude'],
      leadModelId: 'claude-opus-5-5',
    };
    const rules = generateHarnessSnippets(hydrogenOnly, compileGuide(hydrogenOnly)).find(
      (s) => s.id === 'antigravity-rules',
    )!;
    expect(rules.content).toContain('4. **Gemini Hydrogen');
    expect(rules.content).not.toContain('5. ');
    expect(rules.content).not.toContain('Gemini Carbon');
  });

  it('keeps the Antigravity rule under the 12 000-character cap with every conditional rule enabled', () => {
    const cfg: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      enabledHarnesses: ['antigravity', 'claude'],
      enabledModelIds: ['gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-helium', 'claude-opus-5-5'],
      leadModelId: 'claude-opus-5-5',
    };
    const rules = generateHarnessSnippets(cfg, compileGuide(cfg)).find((s) => s.id === 'antigravity-rules')!;
    expect(rules.content).toContain('6. **Gemini Helium');
    expect(rules.content.length).toBeLessThanOrEqual(12_000);
  });

  it('keeps the Paseo guide out of the global appendSystemPrompt', () => {
    const paseo = allConfigs().find((c) => c.config.orchestratorId === 'paseo')!.config;
    const snippet = generateHarnessSnippets(paseo, compileGuide(paseo)).find((s) => s.id === 'paseo-profiles-guard')!;
    expect(snippet.content).not.toContain('appendSystemPrompt"');
    expect(snippet.reason).toContain('modeId');
    expect(snippet.reason).toContain('thinkingOptionId');
  });
});

// ---------------------------------------------------------------------------
// Worktrees : scripts exécutés sur un vrai worktree temporaire
// ---------------------------------------------------------------------------

function git(cwd: string, args: string[]): string {
  const r = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Takt Test',
      GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'Takt Test',
      GIT_COMMITTER_EMAIL: 'test@example.invalid',
    },
  });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} : ${r.stderr}`);
  return r.stdout;
}

describe('Worktree setup scripts (real temporary git worktree, placed OUTSIDE the repository)', () => {
  const hasGit = canRun('git', ['--version']);
  const hasBash = canRun('bash', ['-c', 'exit 0']);

  function withWorktree(run: (ctx: { main: string; worktree: string; scriptDir: string }) => void) {
    const root = mkdtempSync(join(tmpdir(), 'takt-wt-'));
    try {
      const main = join(root, 'main-repo');
      const worktree = join(root, 'elsewhere', 'feature-wt');
      const scriptDir = join(root, 'scripts-src');
      mkdirSync(main, { recursive: true });
      mkdirSync(scriptDir, { recursive: true });
      git(main, ['init', '-q', '-b', 'main']);
      writeFileSync(join(main, '.gitignore'), '.env.*\n.npmrc\n');
      writeFileSync(join(main, 'README.md'), '# demo\n');
      git(main, ['add', '.']);
      git(main, ['commit', '-q', '-m', 'init']);
      writeFileSync(join(main, '.env.local'), 'SECRET=1\n');
      writeFileSync(join(main, '.npmrc'), 'registry=x\n');
      mkdirSync(join(root, 'elsewhere'), { recursive: true });
      git(main, ['worktree', 'add', '-q', '-b', 'feat', worktree]);
      run({ main, worktree, scriptDir });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  it.skipIf(!hasGit)('node script copies local files from the main repo into a worktree that is not in ../', () => {
    withWorktree(({ main, worktree, scriptDir }) => {
      const script = join(scriptDir, 'takt-setup-worktree.mjs');
      writeFileSync(script, WORKTREE_SETUP_SCRIPTS.mjs);
      const run = (cwd: string) => spawnSync('node', [script], { cwd, encoding: 'utf8', timeout: 60_000 });

      writeFileSync(join(worktree, '.npmrc'), 'registry=existing\n');
      const r = run(worktree);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout).toContain('copié : .env.local');
      expect(readFileSync(join(worktree, '.env.local'), 'utf8')).toBe('SECRET=1\n');
      // jamais d'écrasement d'un fichier existant ; .env.test absent du dépôt principal : ignoré
      expect(readFileSync(join(worktree, '.npmrc'), 'utf8')).toBe('registry=existing\n');
      expect(r.stdout).not.toContain('.env.test');
      expect(r.stdout).not.toContain('SECRET');

      // depuis un sous-dossier du worktree
      mkdirSync(join(worktree, 'sub'), { recursive: true });
      rmSync(join(worktree, '.env.local'));
      expect(run(join(worktree, 'sub')).status).toBe(0);
      expect(readFileSync(join(worktree, '.env.local'), 'utf8')).toBe('SECRET=1\n');

      // dans le dépôt principal lui-même : no-op
      const inMain = run(main);
      expect(inMain.status, inMain.stderr).toBe(0);
      expect(inMain.stdout).toContain('rien à copier');
    });
  }, 240_000);

  it.skipIf(!hasGit || !hasBash)('bash script (Gas Town) copies local files from the main repo', () => {
    withWorktree(({ main, worktree, scriptDir }) => {
      const script = join(scriptDir, 'setup-worktree.sh');
      writeFileSync(script, WORKTREE_SETUP_SCRIPTS.sh);
      const run = (cwd: string) => spawnSync('bash', [script], { cwd, encoding: 'utf8', timeout: 60_000 });
      const r = run(worktree);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout).toContain('copié : .env.local');
      expect(readFileSync(join(worktree, '.env.local'), 'utf8')).toBe('SECRET=1\n');
      expect(readFileSync(join(worktree, '.npmrc'), 'utf8')).toBe('registry=x\n');
      const inMain = run(main);
      expect(inMain.status, inMain.stderr).toBe(0);
      expect(inMain.stdout).toContain('rien à copier');
    });
  }, 240_000);
});

describe('Seuil de contexte du Lead dans HANDOFF.md', () => {
  const handoffFor = (leadModelId: string) => {
    const config = { ...DEFAULT_CONFIG, enabledModelIds: [...DEFAULT_CONFIG.enabledModelIds, leadModelId], leadModelId };
    return compileHandoffTemplate(config, compileGuide(config), DEFAULT_PROJECT_CONTEXT).markdown;
  };

  it('n’invente aucun chiffre quand le seuil n’est pas documenté', () => {
    const markdown = handoffFor('claude-opus-5-6');
    expect(markdown).toContain('seuil de contexte fiable du Lead non documenté : surveiller la jauge du harnais');
    expect(markdown).not.toContain('200K');
  });

  it('cite le seuil de la fiche quand il existe', () => {
    expect(handoffFor('claude-opus-5-5')).toContain('seuil contexte fiable Lead (250K)');
  });
});
