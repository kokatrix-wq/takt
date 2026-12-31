/**
 * Écrit dans dist/ les packs pré-générés (.zip et .md), agent.md, llms.txt, robots.txt et sitemap.xml. À lancer après `vite build`.
 * Vite sert uniquement à charger les sources TypeScript.
 */
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
  const { renderAgentMd, renderLlmsTxt, renderRobotsTxt, renderSitemapXml } = await server.ssrLoadModule('/src/agent/agentMd.ts');

  rmSync(join(DIST, 'packs'), { recursive: true, force: true });
  const packs = listPacks();
  for (const ref of packs) {
    const { zip, markdown } = buildAgentPack(ref);
    write(packPath(ref, 'zip'), zip);
    write(packPath(ref, 'md'), markdown);
  }

  const origin = resolvePackOrigin(process.env);
  write('/agent.md', renderAgentMd(origin));
  write('/llms.txt', renderLlmsTxt(origin));
  write('/robots.txt', renderRobotsTxt(origin));
  write('/sitemap.xml', renderSitemapXml(origin));

  const expected = [
    '/agent.md',
    '/llms.txt',
    '/robots.txt',
    '/sitemap.xml',
    ...packs.flatMap((ref) => [packPath(ref, 'zip'), packPath(ref, 'md')]),
  ];
  const missing = expected.filter((path) => !statSync(join(DIST, path), { throwIfNoEntry: false })?.size);
  if (packs.length === 0 || missing.length > 0) {
    throw new Error(`Packs manquants ou vides : ${missing.join(', ') || 'aucun pack listé'}.`);
  }
  console.log(`✓ ${packs.length} packs (.zip et .md), agent.md, llms.txt, robots.txt et sitemap.xml écrits dans dist/ (origine : ${origin}).`);
} finally {
  await server.close();
}
