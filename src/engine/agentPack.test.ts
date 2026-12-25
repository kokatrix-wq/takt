import { strToU8, unzipSync } from 'fflate';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { describe, expect, it } from 'vitest';
import { ORCHESTRATORS, TARGETS, getTargetById, governanceData } from '../data/ssot';
import {
  DEFAULT_PACK_ORIGIN,
  buildAgentPack,
  classifyPackFile,
  renderPackMarkdown,
  resolvePackOrigin,
  type AgentPack,
} from './agentPack';
import { buildPackConfig, listPacks, packPath, type PackRef } from './agentPackPaths';
import { compileGuide } from './compiler';

const TIMEOUT = 120_000;
const packs = listPacks();
const orchestratorIds = new Set(ORCHESTRATORS.map((o) => o.id));

const built = new Map<string, AgentPack>();
function build(ref: PackRef): AgentPack {
  const key = packPath(ref, 'zip');
  const pack = built.get(key) ?? buildAgentPack(ref);
  built.set(key, pack);
  return pack;
}

/** Relit le `.md` comme le ferait un lecteur Markdown : titre « Fichier : … » puis bloc de code. */
function readMarkdownFiles(markdown: string): Map<string, string> {
  const files = new Map<string, string>();
  const nodes = unified().use(remarkParse).parse(markdown).children;
  nodes.forEach((node, i) => {
    if (node.type !== 'heading' || node.depth !== 2) return;
    const title = node.children.map((c) => ('value' in c ? c.value : '')).join('');
    if (!title.startsWith('Fichier : ')) return;
    const path = title.slice('Fichier : '.length);
    const code = nodes[i + 1];
    if (code?.type !== 'code') throw new Error(`Pas de bloc de code après « ${path} ».`);
    if (files.has(path)) throw new Error(`Fichier en double : « ${path} ».`);
    files.set(path, code.value);
  });
  return files;
}

describe('pack pré-généré', () => {
  it(
    'redonne depuis le .md chaque fichier du ZIP, octet pour octet',
    () => {
      for (const ref of packs) {
        const where = packPath(ref, 'md');
        const { zip, markdown } = build(ref);
        const zipped = unzipSync(zip);
        const read = readMarkdownFiles(markdown);
        expect([...read.keys()], where).toEqual(Object.keys(zipped));
        for (const [path, content] of read) {
          expect(Buffer.from(strToU8(content)).equals(Buffer.from(zipped[path]!)), `${where} → ${path}`).toBe(true);
        }
        expect(markdown, where).not.toMatch(/\r|\uFEFF/);
      }
    },
    TIMEOUT,
  );

  it(
    'est identique d’une génération à l’autre',
    () => {
      for (const ref of packs.filter((_, i) => i % 10 === 0)) {
        const again = buildAgentPack(ref);
        expect(again.markdown).toBe(build(ref).markdown);
        expect(again.zip).toEqual(build(ref).zip);
      }
    },
    TIMEOUT,
  );

  it('ouvre le .md sur la cible, les abonnements, la taille, la date et les consignes', () => {
    const ref = packs.find((p) => p.targetId === 'traycer' && p.combo === 'claude-codex' && p.size === 'gros')!;
    const header = build(ref).markdown.split('## Sommaire')[0]!;
    for (const expected of [
      'Traycer',
      'Claude Code, Codex / ChatGPT Work',
      'gros chantier',
      governanceData.updatedAt,
      'attendez son accord',
      'Fusionnez',
      '{{NOM_PROJET}}',
      '{{COMMANDE_VERIF}}',
    ]) {
      expect(header).toContain(expected);
    }
  });

  it('clôt chaque fichier plus long que ses propres backticks, 4 au minimum', () => {
    const ref = packs[0]!;
    const files = [
      { path: 'a.md', content: 'texte\n```js\nx\n```\n' },
      { path: 'b.md', content: '``````\nsix\n``````' },
      { path: 'c.sh', content: '' },
    ];
    const markdown = renderPackMarkdown(ref, files);
    expect(markdown).toContain('\n````\ntexte\n');
    expect(markdown).toContain('\n```````\n``````\nsix\n');
    expect([...readMarkdownFiles(markdown)]).toEqual(files.map((f) => [f.path, f.content]));
  });

  it('sépare les guides des fichiers qui agissent, l’inconnu comptant comme une action', () => {
    for (const path of [
      'AGENTS.md',
      'CLAUDE.md',
      'INSTALL.md',
      'docs/LEAD-GUIDE.md',
      '.traycer/agent-selection-guide.md',
      'home/gt/directives/mayor.md',
    ]) {
      expect(classifyPackFile(path), path).toBe('guide');
    }
    for (const path of [
      '.claude/settings.json',
      '.claude/commands/x.md',
      '.agents/rules/takt-guards.md',
      '.traycer/autre.md',
      'home/gt/directives/autre.md',
      'scripts/takt-setup-worktree.mjs',
      'scripts/notes.md',
      '.traycer/environment.json',
      't3.json',
      '.paradev/config.json',
      '.codex/config.toml',
      'opencode.json',
      '.worktreeinclude',
      'inconnu.txt',
    ]) {
      expect(classifyPackFile(path), path).toBe('action');
    }
    const ref = packs.find((p) => p.targetId === 'traycer' && p.combo === 'claude')!;
    const [, texts, actions] = build(ref).markdown.split('\n## Fichier : ')[0]!.split('\n### ');
    expect(texts).toContain('- `AGENTS.md`');
    expect(texts).not.toContain('settings.json');
    expect(actions).toContain('- `.claude/settings.json`');
    expect(actions).toContain('- `scripts/takt-setup-worktree.mjs`');
  });

  it(
    'liste le guide du Lead de chaque pack parmi les guides',
    () => {
      for (const ref of packs) {
        const where = packPath(ref, 'md');
        const lead = getTargetById(ref.targetId)!.targetFile.bundlePath;
        const texts = build(ref).markdown.split('\n### Fichiers qui exécutent')[0]!;
        const suffix = lead.startsWith('home/') ? ' (hors du dépôt)' : '';
        expect(texts, where).toContain(`\n- \`${lead}\`${suffix}\n`);
      }
    },
    TIMEOUT,
  );

  it(
    'ne range parmi les guides, hors guide du Lead, que des Markdown de la racine ou de docs/',
    () => {
      const leads = new Set(TARGETS.map((t) => t.targetFile.bundlePath));
      const guides = packs.flatMap((ref) => build(ref).files.filter((f) => classifyPackFile(f.path) === 'guide'));
      for (const { path } of guides) {
        if (!leads.has(path)) expect(path).toMatch(/^(docs\/)?[^./][^/]*\.md$/);
      }
    },
    TIMEOUT,
  );
});

describe('cible de chaque pack', () => {
  const check = (refs: readonly PackRef[]) => {
    for (const ref of refs) {
      const where = packPath(ref, 'zip');
      expect(compileGuide(buildPackConfig(ref)).orchestrator.id, where).toBe(ref.targetId);
      const install = build(ref).files.find((f) => f.path === 'INSTALL.md')!;
      expect(install.content.split('\n')[0], where).toContain(ref.targetName);
    }
  };

  it(
    'compile les 110 packs d’orchestrateurs pour leur orchestrateur',
    () => {
      const refs = packs.filter((p) => orchestratorIds.has(p.targetId));
      expect(refs).toHaveLength(110);
      check(refs);
    },
    TIMEOUT,
  );

  it(
    'compile les 6 packs d’outils seuls pour leur outil, sans fichier Traycer',
    () => {
      const refs = packs.filter((p) => !orchestratorIds.has(p.targetId));
      expect(refs).toHaveLength(6);
      check(refs);
      for (const ref of refs) {
        expect(build(ref).files.filter((f) => f.path.startsWith('.traycer/')), packPath(ref, 'zip')).toEqual([]);
      }
    },
    TIMEOUT,
  );
});

describe('origine des textes', () => {
  it('vient de TAKT_ORIGIN, sinon de la préversion Vercel, sinon du site', () => {
    const preview = { VERCEL_ENV: 'preview', VERCEL_URL: 'takt-abc.vercel.app' };
    expect(resolvePackOrigin({})).toBe(DEFAULT_PACK_ORIGIN);
    expect(resolvePackOrigin({ VERCEL_ENV: 'production', VERCEL_URL: 'x.vercel.app' })).toBe(DEFAULT_PACK_ORIGIN);
    expect(resolvePackOrigin(preview)).toBe('https://takt-abc.vercel.app');
    expect(resolvePackOrigin({ ...preview, TAKT_ORIGIN: 'https://exemple.test/' })).toBe('https://exemple.test');
  });
});
