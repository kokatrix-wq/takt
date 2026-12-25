import { describe, expect, it } from 'vitest';
import config from '../vercel.json';

// Les sources utilisées ici se lisent comme des expressions régulières ancrées. Vercel sert un fichier
// existant avant d'appliquer les réécritures.
const matches = (source: string, path: string) => new RegExp(`^${source}$`).test(path);

const FILES = new Set([
  '/index.html',
  '/agent.md',
  '/llms.txt',
  '/packs/traycer/claude/simple.md',
  '/packs/traycer/claude/simple.zip',
  '/reports/01-orchestrateurs-a2a/rapport.md',
  '/assets/index-abc.js',
]);

/** Fichier servi pour `path`, ou `404`. */
function serve(path: string): string {
  if (FILES.has(path)) return path;
  return config.rewrites.find((r) => matches(r.source, path))?.destination ?? '404';
}

const contentType = (path: string) =>
  config.headers.filter((h) => matches(h.source, path)).flatMap((h) => h.headers.map((x) => x.value));

describe('règles vercel.json', () => {
  it('sert les fichiers existants tels quels', () => {
    for (const path of FILES) expect(serve(path), path).toBe(path);
  });

  it('sert l’application sur / et ses routes', () => {
    for (const path of ['/', '/repertoire', '/une/route/quelconque', '/packs', '/a.mdx']) {
      expect(serve(path), path).toBe('/index.html');
    }
  });

  it('donne un vrai 404 à un .md, .txt ou pack inexistant', () => {
    for (const path of [
      '/absent.md',
      '/docs/absent.txt',
      '/packs/x/y/z.zip',
      '/packs/x/y/z.md',
      '/packs/x/y/z',
      '/absent.zip',
      '/reports/absent.md',
      '/assets/absent.js',
    ]) {
      expect(serve(path), path).toBe('404');
    }
  });

  it('annonce le Markdown et le texte en UTF-8, et rien d’autre', () => {
    const markdown = ['text/markdown; charset=utf-8'];
    expect(contentType('/agent.md')).toEqual(markdown);
    expect(contentType('/packs/traycer/claude/simple.md')).toEqual(markdown);
    expect(contentType('/llms.txt')).toEqual(['text/plain; charset=utf-8']);
    for (const path of ['/', '/packs/traycer/claude/simple.zip', '/reports/a.md', '/assets/a.js']) {
      expect(contentType(path), path).toEqual([]);
    }
  });
});
