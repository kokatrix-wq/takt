import { describe, expect, it } from 'vitest';
import { cardHref } from '../cardLink';
import { DOCUMENTED_MODELS, loadCard } from '../data/cards';
import { TARGETS } from '../data/ssot';
import { buildAgentPack } from '../engine/agentPack';
import { PACK_DONE_CHECKS_CMD, PACK_PROJECT_CONTEXT, listPacks, packPath } from '../engine/agentPackPaths';
import { renderAgentMd, renderLlmsTxt, renderRobotsTxt, renderUpdateMd } from './agentMd';
import { buildCatalogJson } from './catalogJson';
import { listSitePages, renderSitemapXml } from './sitePages';

const ORIGIN = 'https://exemple.test';
const text = renderAgentMd(ORIGIN);
const update = renderUpdateMd(ORIGIN);
const codes = (line: string) => [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);

/** Adresses qu'un lecteur peut former avec le seul texte : tableau × tailles, puis adresses complètes. */
function reachablePaths(text: string): Set<string> {
  const comboLine = text.split('\n').find((l) => l.startsWith('- `<abonnements>` :'))!;
  const allCombos = codes(comboLine).slice(1);
  const sizeLine = text.split('\n').find((l) => l.startsWith('- `<taille>` :'))!;
  const sizes = codes(sizeLine).slice(1);
  const out = new Set<string>();
  for (const line of text.split('\n')) {
    const row = /^\| [^|]+ \| `([^`]+)` \|(?: `[^`]+` \|)? ([^|]+) \|$/.exec(line);
    if (!row) continue;
    for (const combo of /^tou(?:te)?s$/.test(row[2]!) ? allCombos : codes(row[2]!)) {
      for (const size of sizes) out.add(`/packs/${row[1]}/${combo}/${size}.zip`);
    }
  }
  for (const [, path] of text.matchAll(/https:\/\/exemple\.test(\/packs\/[a-z0-9/-]+\.(?:zip|md))/g)) {
    out.add(path!.replace(/\.md$/, '.zip'));
  }
  return out;
}

describe('textes pour le LLM', () => {
  it.each([renderAgentMd, renderUpdateMd, renderLlmsTxt, renderRobotsTxt, renderSitemapXml])('%o est pur et ancré sur l’origine reçue', (render) => {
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
    expect([...reachablePaths(text)].sort()).toEqual([...expected].sort());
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

describe('mise-a-jour.md', () => {
  it('tient en 120 lignes et annonce son vrai nombre de sections', () => {
    expect(update.trimEnd().split('\n').length).toBeLessThanOrEqual(120);
    expect(update).toContain(`Elle a ${update.match(/^## \d+\. /gm)!.length} sections.`);
  });

  it('mène à tous les packs, et à aucune adresse inexistante', () => {
    expect([...reachablePaths(update)].sort()).toEqual(listPacks().map((p) => packPath(p, 'zip')).sort());
  });

  it('indique le guide du Lead de chaque cible, et une recherche qui le trouve', () => {
    const pattern = new RegExp(/git grep .* -nE "([^"]+)"/.exec(update)![1]!, 'm');
    for (const target of TARGETS) {
      const path = target.targetFile.bundlePath;
      expect(update).toContain(`| \`${target.id}\` | \`${path}\` |`);
      for (const pack of listPacks().filter((p) => p.targetId === target.id).slice(0, 2)) {
        for (const { path: file, content } of buildAgentPack(pack).files) {
          if (/^(AGENTS|docs\/CHANTIER)\.md$/.test(file)) expect(content, `${target.id} ${file}`).toMatch(pattern);
        }
      }
      const { files } = buildAgentPack(listPacks().find((p) => p.targetId === target.id)!);
      const guide = files.find((f) => f.path === path)!.content;
      expect(guide, target.id).toMatch(pattern);
      expect(guide, target.id).toMatch(/^## Actifs \(\d{4}-\d{2}-\d{2}\)$/m);
    }
  });

  it('ne cite que des champs présents dans catalog.json', async () => {
    const catalog = buildCatalogJson([await loadCard(DOCUMENTED_MODELS[0]!.id)], ORIGIN);
    const model = catalog.models[0]!;
    const fields = new Set([
      ...Object.keys(catalog), ...Object.keys(model), ...Object.keys(model.roles.lead!),
      'ref', 'severity', 'symptom', 'workaround',
    ]);
    const section = update.split('\n## 4. ')[1]!.split('\n## 5. ')[0]!;
    const cited = section.split('\n').filter((l) => l.startsWith('- ')).flatMap(codes).filter((c) => c !== 'roles.<rôle>');
    expect(cited.length).toBeGreaterThan(8);
    expect(cited.filter((c) => !fields.has(c))).toEqual([]);
  });

  it('attend l’accord, protège ce qui appartient au projet et sait s’arrêter', () => {
    expect(update.indexOf('attendre l’accord')).toBeLessThan(update.indexOf('## 8. Appliquer'));
    expect(update).toMatch(/Ne modifiez jamais les règles métier, les valeurs du projet, les ajouts de l’utilisateur/);
    expect(update).toMatch(/\*\*Rien à changer \?\*\* .*arrêtez-vous, sans suggestion/);
    expect(update).toContain('Ne proposez pas les autres bugs du catalogue');
  });

  it('traite l’ancien Lead de STATE.md et de HANDOFF.md à part', () => {
    expect(update).toMatch(/\*\*À part, l’en-tête de `docs\/STATE\.md` ou de `HANDOFF\.md`\*\*.*Accord distinct/);
    expect(update).toMatch(/Seule exception : les lignes d’en-tête de `STATE\.md` ou de `HANDOFF\.md` acceptées/);
  });

  it('est annoncée par agent.md et par llms.txt', () => {
    expect(text).toContain(`${ORIGIN}/mise-a-jour.md`);
    expect(renderLlmsTxt(ORIGIN)).toContain(`(${ORIGIN}/mise-a-jour.md): `);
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
    for (const m of DOCUMENTED_MODELS) expect(sections.some((l) => l.includes(`(${ORIGIN}${cardHref(m.id)}.md)`)), m.id).toBe(true);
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
