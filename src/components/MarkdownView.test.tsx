import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { StrictMode } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOADED_REPORTS, extractTocHeadings } from '../data/reportsLoader';
import {
  MarkdownView,
  isSafeLinkHref,
  isSafeLocalImagePath,
  isSafeResolvedAssetUrl,
  resolveSafeImageSrc,
} from './MarkdownView';

afterEach(() => {
  vi.unstubAllEnvs();
});

const ACCEPTED_IMAGE_SOURCES = [
  '/reports/01-orchestrateurs-a2a/image1.png',
  '/reports/02-modeles-capacites/image6.png',
  'reports/03-pieges-bugs-terrain/image4.png',
  './image.png',
  'image.png',
  'sub/dir/image.png',
];

const REFUSED_IMAGE_SOURCES: [string, string][] = [
  // images distantes et schémas
  ['http', 'http://evil.example/p.png'],
  ['https', 'https://evil.example/p.png'],
  ['HTTPS en casse mixte', 'HtTpS://evil.example/p.png'],
  ['data', 'data:image/png;base64,AAAA'],
  ['data en majuscules', 'DATA:image/svg+xml,<svg/>'],
  ['blob', 'blob:https://x.example/abc'],
  ['javascript', 'javascript:alert(1)'],
  ['vbscript', 'vbscript:msgbox(1)'],
  ['file', 'file:///etc/passwd'],
  ['ftp', 'ftp://evil.example/a.png'],
  ['lecteur Windows', 'C:/Windows/win.ini'],
  ['schéma sans //', 'foo:bar.png'],
  // protocole relatif et variantes avec antislash
  ['//hôte', '//evil.example/p.png'],
  ['///hôte', '///evil.example/p.png'],
  ['/\\hôte', '/\\evil.example/p.png'],
  ['\\\\hôte', '\\\\evil.example\\p.png'],
  ['\\/hôte', '\\/evil.example/p.png'],
  ['antislash seul', '\\evil.example\\p.png'],
  // traversée
  ['..', '../secret.png'],
  ['/reports/..', '/reports/../secret.png'],
  ['/reports/a/../../x', '/reports/a/../../x.png'],
  ['..\\', '..\\secret.png'],
  ['/reports/..\\', '/reports/..\\secret.png'],
  ['%2e%2e', '/reports/%2e%2e/secret.png'],
  ['%2E%2E', '/reports/%2E%2E/secret.png'],
  ['..%2f', '/reports/..%2fsecret.png'],
  ['%2e%2e%2f', '%2e%2e%2fsecret.png'],
  ['%5c', '/reports/a%5c..%5csecret.png'],
  ['%2f%2f', '%2f%2fevil.example/p.png'],
  ['%5c%5c', '%5c%5cevil.example%5cp.png'],
  ['double encodage ..', '/reports/%252e%252e/secret.png'],
  ['triple encodage ..', '/reports/%25252e%25252e/secret.png'],
  ['double encodage schéma', 'https%253A%252F%252Fevil.example%252Fp.png'],
  ['schéma encodé', 'javascript%3Aalert(1)'],
  ['empilement excessif', '%25'.repeat(1) + '2525252525252525252e'],
  ['encodage invalide', '/reports/%zz.png'],
  // caractères de contrôle et espaces
  ['espace en tête', ' https://evil.example/p.png'],
  ['espace en tête + javascript', '  javascript:alert(1)'],
  ['tabulation dans le schéma', 'java\tscript:alert(1)'],
  ['retour ligne dans le schéma', 'java\nscript:alert(1)'],
  ['contrôle en tête', '\u0001javascript:alert(1)'],
  ['NUL', '/reports/a\u0000.png'],
  ['espace insécable en tête', '\u00a0https://evil.example/p.png'],
  ['espace Unicode', '\u2003https://evil.example/p.png'],
  ['zéro largeur', '\u200bhttps://evil.example/p.png'],
  ['espace %20 en tête puis schéma', '%20https://evil.example/p.png'],
  ['tabulation encodée', '/reports/%09/../x.png'],
  // chemins absolus hors /reports/
  ['absolu hors /reports/', '/etc/passwd'],
  ['absolu proche', '/reports-evil/x.png'],
  // vide
  ['vide', ''],
];

describe('isSafeLocalImagePath (M-08)', () => {
  it.each(ACCEPTED_IMAGE_SOURCES)('accepts the local file %s', (src) => {
    expect(isSafeLocalImagePath(src)).toBe(true);
  });

  it.each(REFUSED_IMAGE_SOURCES)('refuses %s', (_label, src) => {
    expect(isSafeLocalImagePath(src)).toBe(false);
  });

  it('refuses undefined and null', () => {
    expect(isSafeLocalImagePath(undefined)).toBe(false);
    expect(isSafeLocalImagePath(null)).toBe(false);
  });
});

describe('resolveSafeImageSrc — contrôle avant ET après résolution', () => {
  it('resolves accepted sources under the base URL', () => {
    expect(resolveSafeImageSrc('/reports/01-orchestrateurs-a2a/image1.png')).toBe(
      '/reports/01-orchestrateurs-a2a/image1.png',
    );
    expect(resolveSafeImageSrc('image.png')).toBe('/image.png');
  });

  it.each(REFUSED_IMAGE_SOURCES)('returns null for %s', (_label, src) => {
    expect(resolveSafeImageSrc(src)).toBeNull();
  });

  it('refuses a resolved URL that became external through the base (post-resolution check)', () => {
    vi.stubEnv('BASE_URL', '//evil.example/');
    // La source est saine avant résolution…
    expect(isSafeLocalImagePath('/reports/a/image1.png')).toBe(true);
    // …mais l'URL résolue devient `//evil.example/reports/…` : refusée.
    expect(resolveSafeImageSrc('/reports/a/image1.png')).toBeNull();
  });

  it('refuses a resolved URL carrying a scheme or a backslash host', () => {
    expect(isSafeResolvedAssetUrl('https://evil.example/a.png')).toBe(false);
    expect(isSafeResolvedAssetUrl('/\\evil.example/a.png')).toBe(false);
    expect(isSafeResolvedAssetUrl('//evil.example/a.png')).toBe(false);
    expect(isSafeResolvedAssetUrl('/reports/%2e%2e/a.png')).toBe(false);
    expect(isSafeResolvedAssetUrl('')).toBe(false);
    expect(isSafeResolvedAssetUrl('/takt/reports/a/image1.png')).toBe(true);
    expect(isSafeResolvedAssetUrl('./reports/a/image1.png')).toBe(true);
  });

  it('accepts a sub-path base URL (deployment under /takt/)', () => {
    vi.stubEnv('BASE_URL', '/takt/');
    expect(resolveSafeImageSrc('/reports/a/image1.png')).toBe('/takt/reports/a/image1.png');
  });
});

describe('images cited by the four reports', () => {
  const IMAGE_RE = /!\[([^\]]*)\]\(([^)\s]+)\)/g;

  it('cites at least one image per report', () => {
    for (const report of LOADED_REPORTS) {
      expect(report.markdown.match(IMAGE_RE)?.length ?? 0, report.id).toBeGreaterThan(0);
    }
  });

  it('passes every cited image through the guard, and each file exists in public/', () => {
    let checked = 0;
    for (const report of LOADED_REPORTS) {
      for (const match of report.markdown.matchAll(IMAGE_RE)) {
        const src = match[2]!;
        expect(isSafeLocalImagePath(src), `${report.id}: ${src}`).toBe(true);
        expect(resolveSafeImageSrc(src), `${report.id}: ${src}`).toBe(src);
        expect(existsSync(resolve(process.cwd(), 'public', src.replace(/^\//, ''))), src).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThanOrEqual(15);
  });

  it('renders every cited image as an <img> (none blocked) and counts the inline glyphs', () => {
    for (const report of LOADED_REPORTS) {
      const cited = [...report.markdown.matchAll(IMAGE_RE)].map((m) => m[2]!);
      const html = renderToStaticMarkup(<MarkdownView markdown={report.markdown} />);
      expect(html, report.id).not.toContain('data-blocked-image');
      for (const src of cited) expect(html, `${report.id}: ${src}`).toContain(`src="${src}"`);
    }
  });
});

describe('MarkdownView — images non fiables', () => {
  const html = (markdown: string) => renderToStaticMarkup(<MarkdownView markdown={markdown} />);

  it('produces no <img> for an external image and shows the alt text with the notice', () => {
    const out = html('![Pixel espion](https://evil.example/track.png)');
    expect(out).not.toContain('<img');
    expect(out).not.toContain('evil.example');
    expect(out).toContain('Pixel espion');
    expect(out).toContain('image externe bloquée');
  });

  it('blocks data:, //host, /\\host and traversal images, inline glyphs included', () => {
    for (const src of [
      'data:image/png;base64,AAAA',
      '//evil.example/p.png',
      '/\\evil.example/p.png',
      '/reports/%2e%2e/p.png',
      '../p.png',
    ]) {
      const out = html(`![x](<${src}>)`);
      expect(out, src).not.toContain('<img');
      expect(out, src).toContain('image externe bloquée');
    }
    const glyph = html('Texte ![symbole-inline-x.png](https://evil.example/g.png) suite');
    expect(glyph).not.toContain('<img');
    expect(glyph).toContain('image externe bloquée');
  });

  it('keeps a local image and a local inline glyph visible', () => {
    const out = html(
      '![Graphique](/reports/01-orchestrateurs-a2a/image2.png)\n\nTexte ![symbole-inline-image1.png](/reports/01-orchestrateurs-a2a/image1.png) fin',
    );
    expect(out).toContain('src="/reports/01-orchestrateurs-a2a/image2.png"');
    expect(out).toContain('src="/reports/01-orchestrateurs-a2a/image1.png"');
    expect(out).not.toContain('image externe bloquée');
  });
});

describe('isSafeLinkHref', () => {
  it.each([
    'https://example.com/a?b=c#d',
    'http://example.com:8080/x',
    'HTTPS://EXAMPLE.COM',
    'mailto:someone@example.com',
    '#section-2',
    '/reports/a',
    'relative/path.md',
    './x',
    'https://sourceforge.net/p/x/Schema%20v1.26.0%20source%20code.zip/download',
    '/reports/a%20b',
  ])('accepts %s', (href) => {
    expect(isSafeLinkHref(href)).toBe(true);
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    '\u0001javascript:alert(1)',
    'javascript%3Aalert(1)',
    'javascript%253Aalert(1)',
    'data:text/html;base64,PHNjcmlwdD4=',
    'vbscript:msgbox(1)',
    'blob:https://x.example/abc',
    'file:///etc/passwd',
    'ftp://example.com/x',
    'tel:+33123456789',
    '//evil.example/x',
    '/\\evil.example/x',
    '\\\\evil.example\\x',
    'example.com:8080/x',
    '',
  ])('refuses %j', (href) => {
    expect(isSafeLinkHref(href)).toBe(false);
  });

  it('refuses undefined and null', () => {
    expect(isSafeLinkHref(undefined)).toBe(false);
    expect(isSafeLinkHref(null)).toBe(false);
  });

  it('renders dangerous links as plain text, and external links with noopener noreferrer', () => {
    const out = renderToStaticMarkup(
      <MarkdownView
        markdown={[
          '[clic](javascript:alert(1))',
          '[data](data:text/html;base64,PHNjcmlwdD4=)',
          '[proto](//evil.example/x)',
          '[ok](https://example.com/page)',
          '[ancre](#haut)',
        ].join('\n\n')}
      />,
    );
    expect(out).not.toMatch(/href="javascript:/i);
    expect(out).not.toMatch(/href="data:/i);
    expect(out).not.toContain('href="//evil.example');
    expect(out).toContain('clic');
    expect(out).toContain('<a href="https://example.com/page" target="_blank" rel="noopener noreferrer">ok</a>');
    expect(out).toContain('<a href="#haut">ancre</a>');
  });
});

describe('liens des quatre rapports', () => {
  it('renders every markdown link of the reports as a real <a> (none downgraded to text)', () => {
    let checked = 0;
    for (const report of LOADED_REPORTS) {
      const markdown = report.markdown.replace(/\r\n?/g, '\n');
      const html = renderToStaticMarkup(<MarkdownView markdown={markdown} />);
      for (const m of markdown.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
        expect(isSafeLinkHref(m[1]), `${report.id}: ${m[1]}`).toBe(true);
        checked += 1;
      }
      const hrefCount = (html.match(/<a href="https?:/g) ?? []).length;
      expect(hrefCount, report.id).toBeGreaterThan(0);
    }
    expect(checked).toBeGreaterThan(20);
  });
});

describe('MarkdownView — ancres des titres (sommaire)', () => {
  const ids = (out: string) => [...out.matchAll(/<h[23] id="([^"]+)"/g)].map((m) => m[1]!);

  it('numbers duplicate headings x, x-1, x-2 and ignores h1/h4', () => {
    const md = '# Titre\n\n## Doublon\n\n### Doublon\n\n## Doublon\n\n#### Profond\n\n## Autre';
    expect(ids(renderToStaticMarkup(<MarkdownView markdown={md} />))).toEqual([
      'doublon',
      'doublon-1',
      'doublon-2',
      'autre',
    ]);
  });

  it('is identical under StrictMode (double render) and across repeated renders', () => {
    const md = '## A\n\n## A\n\n### B & `c`\n\n## A';
    const plain = ids(renderToString(<MarkdownView markdown={md} />));
    const strict = ids(
      renderToString(
        <StrictMode>
          <MarkdownView markdown={md} />
        </StrictMode>,
      ),
    );
    expect(plain).toEqual(['a', 'a-1', 'b-c', 'a-2']);
    expect(strict).toEqual(plain);
    expect(ids(renderToString(<MarkdownView markdown={md} />))).toEqual(plain);
  });

  it('matches the table-of-contents anchors of the four reports', () => {
    for (const report of LOADED_REPORTS) {
      // Même normalisation des fins de ligne que KnowledgeBaseTab (copie Windows en CRLF).
      const markdown = report.markdown.replace(/\r\n?/g, '\n');
      const rendered = ids(renderToStaticMarkup(<MarkdownView markdown={markdown} />));
      expect(rendered.length, report.id).toBeGreaterThan(0);
      expect(rendered, report.id).toEqual(extractTocHeadings(markdown).map((t) => t.id));
      expect(new Set(rendered).size, `${report.id} ids must be unique`).toBe(rendered.length);
    }
  });
});
