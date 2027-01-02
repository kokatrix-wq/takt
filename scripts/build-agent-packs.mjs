/**
 * Écrit dans dist/ les packs pré-générés (.zip et .md), une page HTML par adresse du site, les fiches en .md,
 * catalog.json, agent.md, mise-a-jour.md, llms.txt, robots.txt et sitemap.xml. À lancer après `vite build`.
 * Vite sert uniquement à charger les sources TypeScript.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

if (!existsSync(join(DIST, 'index.html'))) {
  throw new Error('dist/index.html absent : lancez « vite build » avant ce script.');
}

/** `path` est une adresse du site (`/packs/…`) ; les textes sont écrits en LF, UTF-8 sans BOM. */
function write(path, data) {
  const file = join(DIST, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, typeof data === 'string' ? data.replace(/\r\n/g, '\n') : data);
}

const server = await createServer({
  root: ROOT,
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
});

try {
  const { listPacks, packPath } = await server.ssrLoadModule('/src/engine/agentPackPaths.ts');
  const { buildAgentPack, resolvePackOrigin } = await server.ssrLoadModule('/src/engine/agentPack.ts');
  const { renderAgentMd, renderLlmsTxt, renderRobotsTxt, renderUpdateMd } = await server.ssrLoadModule('/src/agent/agentMd.ts');
  const { listSitePages, renderSitemapXml } = await server.ssrLoadModule('/src/agent/sitePages.ts');
  const { renderPage } = await server.ssrLoadModule('/src/agent/renderPage.tsx');
  const { cardMarkdown } = await server.ssrLoadModule('/src/agent/cardMarkdown.ts');
  const { buildCatalogJson } = await server.ssrLoadModule('/src/agent/catalogJson.ts');
  const { DOCUMENTED_MODELS, loadCard } = await server.ssrLoadModule('/src/data/cards.ts');
  const { cardHref } = await server.ssrLoadModule('/src/cardLink.ts');

  rmSync(join(DIST, 'packs'), { recursive: true, force: true });
  const packs = listPacks();
  for (const ref of packs) {
    const { zip, markdown } = buildAgentPack(ref);
    write(packPath(ref, 'zip'), zip);
    write(packPath(ref, 'md'), markdown);
  }

  const origin = resolvePackOrigin(process.env);
  write('/agent.md', renderAgentMd(origin));
  write('/mise-a-jour.md', renderUpdateMd(origin));
  write('/llms.txt', renderLlmsTxt(origin));
  write('/robots.txt', renderRobotsTxt(origin));
  write('/sitemap.xml', renderSitemapXml(origin));

  const cards = await Promise.all(DOCUMENTED_MODELS.map((model) => loadCard(model.id)));
  const cardFile = (id) => `${cardHref(id)}.md`;
  for (const folder of ['modeles', 'dossiers', 'rapports']) rmSync(join(DIST, folder), { recursive: true, force: true });
  for (const card of cards) write(cardFile(card.id), cardMarkdown(card, origin));
  write('/catalog.json', `${JSON.stringify(buildCatalogJson(cards, origin), null, 2)}\n`);

  // Un dossier par page : `/modeles/gpt-6.3-astra` reste une adresse sans extension malgré ses points.
  const pages = listSitePages();
  const pageFile = (path) => `${path.replace(/\/$/, '')}/index.html`;
  const template = readFileSync(join(DIST, 'index.html'), 'utf8').replace(/\r/g, '');
  for (const page of pages) write(pageFile(page.path), await renderPage(template, page, origin));

  const expected = [
    '/agent.md',
    '/mise-a-jour.md',
    '/llms.txt',
    '/robots.txt',
    '/sitemap.xml',
    '/catalog.json',
    ...cards.map((card) => cardFile(card.id)),
    ...pages.map((page) => pageFile(page.path)),
    ...packs.flatMap((ref) => [packPath(ref, 'zip'), packPath(ref, 'md')]),
  ];
  const missing = expected.filter((path) => !statSync(join(DIST, path), { throwIfNoEntry: false })?.size);
  if (packs.length === 0 || missing.length > 0) {
    throw new Error(`Fichiers manquants ou vides : ${missing.join(', ') || 'aucun pack listé'}.`);
  }
  console.log(`✓ ${packs.length} packs (.zip et .md), ${pages.length} pages HTML, ${cards.length} fiches .md, catalog.json, agent.md, mise-a-jour.md, llms.txt, robots.txt et sitemap.xml écrits dans dist/ (origine : ${origin}).`);
} finally {
  await server.close();
}
