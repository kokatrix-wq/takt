import { describe, expect, it } from 'vitest';
import { cardHref } from '../cardLink';
import { TOP_MODELS } from '../data/cards';
import { TARGETS } from '../data/ssot';
import { PACK_DONE_CHECKS_CMD, PACK_PROJECT_CONTEXT, listPacks, packPath } from '../engine/agentPackPaths';
import { renderAgentMd, renderLlmsTxt, renderRobotsTxt } from './agentMd';
import { listSitePages, renderSitemapXml } from './sitePages';

const ORIGIN = 'https://exemple.test';
const text = renderAgentMd(ORIGIN);
const codes = (line: string) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

/** Adresses qu'un lecteur peut former avec le seul texte : tableau × tailles, puis adresses complètes. */
function reachablePaths(): Set<string> {
  const comboLine = text.split('\n').find((l) => l.startsWith('- `<abonnements>` :'))!;
  const allCombos = codes(comboLine).slice(1);
  const sizeLine = text.split('\n').find((l) => l.startsWith('- `<taille>` :'))!;
  const sizes = codes(sizeLine).slice(1);
  const out = new Set<string>();
  for (const line of text.split('\n')) {
    const row = /^\| [^|]+ \| `([^`]+)` \| (.+) \|$/.exec(line);
    if (!row) continue;
    for (const combo of row[2] === 'toutes' ? allCombos : codes(row[2]!)) {
      for (const size of sizes) out.add(`/packs/${row[1]}/${combo}/${size}.zip`);
    }
  }
  for (const [, path] of text.matchAll(/https:\/\/exemple\.test(\/packs\/[a-z0-9/-]+\.(?:zip|md))/g)) {
    out.add(path!.replace(/\.md$/, '.zip'));
  }
  return out;
}

describe('textes pour le LLM', () => {
  it.each([renderAgentMd, renderLlmsTxt, renderRobotsTxt, renderSitemapXml])('%o est pur et ancré sur l’origine reçue', (render) => {
    expect(render(ORIGIN)).toBe(render(ORIGIN));
    expect(render(ORIGIN)).toContain(`${ORIGIN}/`);
    expect(render(ORIGIN)).not.toMatch(/undefined|vercel\.app/);
  });
});

describe('agent.md', () => {
  it('tient en 120 lignes', () => {
    expect(text.trimEnd().split('\n').length).toBeLessThanOrEqual(120);
  });

  it('mène à tous les packs, et à aucune adresse inexistante', () => {
    const expected = listPacks().map((p) => packPath(p, 'zip'));
    expect([...reachablePaths()].sort()).toEqual([...expected].sort());
  });

  it('donne l’adresse complète de chaque pack d’outil seul', () => {
    const standalone = new Set(TARGETS.filter((t) => t.kind === 'standalone').map((t) => t.id));
    for (const pack of listPacks().filter((p) => standalone.has(p.targetId))) {
      expect(text).toContain(`${ORIGIN}${packPath(pack, 'zip')} ou ${ORIGIN}${packPath(pack, 'md')}`);
    }
  });

  it('explique que Traycer avec Antigravity seul n’a pas de pack', () => {
    expect(text).toContain('**Traycer avec `antigravity` seul : aucun pack.**');
  });

  it('explique chaque marqueur des packs', () => {
    const { projectName, stackSummary, keyPaths, nonGoals } = PACK_PROJECT_CONTEXT;
    for (const marker of [projectName, stackSummary, keyPaths, nonGoals, PACK_DONE_CHECKS_CMD]) {
      expect(text).toContain(`- \`${marker}\` :`);
      expect(text).toMatch(new RegExp(`git grep .*${marker.replace(/[{}]/g, '')}`));
    }
  });
});

describe('llms.txt', () => {
  it('suit le format llmstxt.org et cite d’abord agent.md', () => {
    const lines = renderLlmsTxt(ORIGIN).trimEnd().split('\n').filter(Boolean);
    expect(lines[0]).toBe('# Takt');
    expect(lines[1]).toMatch(/^> /);
    const sections = lines.slice(lines.findIndex((l) => l.startsWith('## ')));
    for (const line of sections) expect(line).toMatch(/^## |^- \[[^\]]+\]\(https:\/\/[^)]+\): /);
    expect(sections[1]).toContain(`(${ORIGIN}/agent.md)`);
    expect(sections.some((l) => l.includes(`(${ORIGIN}/catalog.json)`))).toBe(true);
    for (const m of TOP_MODELS) expect(sections.some((l) => l.includes(`(${ORIGIN}${cardHref(m.id)}.md)`)), m.id).toBe(true);
  });
});

describe('robots.txt', () => {
  it('autorise le crawl et pointe vers le sitemap sur l’origine reçue', () => {
    const robots = renderRobotsTxt(ORIGIN);
    expect(robots).toContain('User-agent: *\nAllow: /');
    expect(robots).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });
});

describe('sitemap.xml', () => {
  it('liste chaque page du site avec une date ISO', () => {
    const xml = renderSitemapXml(ORIGIN);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain(`<loc>${ORIGIN}/</loc>`);
    const paths = listSitePages().map((p) => p.path);
    expect([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])).toEqual(paths.map((p) => ORIGIN + p));
    expect(xml.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)).toHaveLength(paths.length);
    expect(xml).toContain('</urlset>');
  });
});
