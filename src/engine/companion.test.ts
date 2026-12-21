import { describe, expect, it } from 'vitest';
import { compileGuide } from './compiler';
import {
  DEFAULT_PROJECT_CONTEXT,
  compileHandoffTemplate,
  compileProjectSop,
  generateHarnessSnippets,
} from './companion';
import { CONFIG_PRESETS, DEFAULT_CONFIG } from './presets';
import { buildShareableUrl, decodeConfigFromHash, encodeConfigToHash } from './urlState';
import type { GeneratorConfig } from '../types/schema';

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

    const claudeSop = compileProjectSop(DEFAULT_CONFIG, compiled, {
      ...DEFAULT_PROJECT_CONTEXT,
      sopTarget: 'CLAUDE.md',
    });
    expect(claudeSop.fileName).toBe('CLAUDE.md');
    expect(claudeSop.markdown).toContain('#59309');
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

    const fallbackCfg: GeneratorConfig = { ...DEFAULT_CONFIG, singleLeadStrict: false };
    const fallbackHandoff = compileHandoffTemplate(
      fallbackCfg,
      compileGuide(fallbackCfg),
      DEFAULT_PROJECT_CONTEXT,
    );
    expect(fallbackHandoff.markdown).toContain('Repli Lead autorisé');
  });

  it('generates native snippets strictly for active harnesses and target orchestrator', () => {
    const fullCompiled = compileGuide(DEFAULT_CONFIG);
    const fullSnippets = generateHarnessSnippets(DEFAULT_CONFIG, fullCompiled);
    const ids = fullSnippets.map((s) => s.id);
    expect(ids).toContain('claude-settings');
    expect(ids).toContain('codex-config');
    expect(ids).toContain('antigravity-rules');
    expect(ids).toContain('worktree-include-native');

    // Codex config must include 270000 auto-compact guard against #32486
    const codexSnippet = fullSnippets.find((s) => s.id === 'codex-config')!;
    expect(codexSnippet.content).toContain('model_auto_compact_token_limit = 270000');
    expect(codexSnippet.content).toContain('fork_context = false');

    // Claude-only on T3 Code must omit Codex/Antigravity snippets and emit t3.json
    const claudeT3: GeneratorConfig = {
      ...DEFAULT_CONFIG,
      orchestratorId: 't3code',
      enabledHarnesses: ['claude'],
      enabledModelIds: ['claude-opus-5-5', 'claude-sonnet-5-5'],
      leadModelId: 'claude-opus-5-5',
    };
    const t3Snippets = generateHarnessSnippets(claudeT3, compileGuide(claudeT3));
    expect(t3Snippets.map((s) => s.id)).toEqual(['claude-settings', 't3code-worktree-json']);
  });
});
