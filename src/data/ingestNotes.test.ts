import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import ReactMarkdown from 'react-markdown';
import { renderToStaticMarkup } from 'react-dom/server';
import remarkGfm from 'remark-gfm';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain ESM script, no type declarations
import * as ingestModule from '../../scripts/ingest-gdocs-zip.mjs';

interface IngestApi {
  cleanGoogleDocsHtml: (
    html: string,
    reportId: string,
    images: Map<string, unknown>,
  ) => { html: string; noteCalls: number };
  createTurndown: () => { turndown: (html: string) => string };
  postProcessMarkdown: (md: string) => string;
}
const ingest = ingestModule as unknown as IngestApi;

/** Same pipeline as the ingestion script, from Google Docs HTML to Markdown. */
function toMarkdown(bodyHtml: string, superClass = 'zz9') {
  const html = `<html><head><style>.${superClass}{vertical-align:super;font-size:9pt}.b1{font-weight:700}.i1{font-style:italic}</style></head><body>${bodyHtml}</body></html>`;
  const cleaned = ingest.cleanGoogleDocsHtml(html, 't', new Map());
  const markdown = ingest.postProcessMarkdown(ingest.createTurndown().turndown(cleaned.html));
  return { markdown, noteCalls: cleaned.noteCalls };
}

interface RenderedAnchor {
  href: string;
  text: string;
}

/** Render with react-markdown + remark-gfm, as the application does. */
function render(markdown: string) {
  const markup = renderToStaticMarkup(
    createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, markdown),
  );
  const anchors: RenderedAnchor[] = [...markup.matchAll(/<a href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map(
    (m) => ({ href: m[1] ?? '', text: m[2] ?? '' }),
  );
  const notes = anchors.filter((a) => a.href.startsWith('#source-'));
  return { markup, anchors, notes };
}

const SUP = (n: string) => `<span class="zz9">${n}</span>`;

describe('note calls after a bare URL', () => {
  it('renders the Conductor case as a separate note link and an intact URL', () => {
    const { markdown } = toMarkdown(
      `<p><span>serveur MCP (https://api.conductor.build/mcp)</span>${SUP('1')}<span>. Son statut</span></p>`,
    );
    const { anchors, notes, markup } = render(markdown);
    expect(notes).toEqual([{ href: '#source-1', text: '1' }]);
    const external = anchors.filter((a) => !a.href.startsWith('#'));
    expect(external).toEqual([
      { href: 'https://api.conductor.build/mcp', text: 'https://api.conductor.build/mcp' },
    ]);
    expect(markup).not.toContain('](#source');
    expect(markup).toContain('</a>)<a href="#source-1">1</a>. Son statut');
  });

  const CASES: { name: string; html: string; url: string; href?: string; tail?: string }[] = [
    { name: 'URL directly followed by the note', html: `<p>Voir https://example.com/a/b${SUP('2')}</p>`, url: 'https://example.com/a/b' },
    { name: 'trailing period kept as text', html: `<p>Voir https://example.com/a.${SUP('2')}</p>`, url: 'https://example.com/a', tail: '.' },
    { name: 'closing parenthesis kept as text', html: `<p>(https://example.com/a)${SUP('2')}</p>`, url: 'https://example.com/a', tail: ')' },
    { name: 'balanced parentheses belong to the URL', html: `<p>https://en.wikipedia.org/wiki/Foo_(bar)${SUP('2')}</p>`, url: 'https://en.wikipedia.org/wiki/Foo_(bar)' },
    { name: 'www. URL', html: `<p>Voir www.example.com/x${SUP('2')}</p>`, url: 'www.example.com/x', href: 'http://www.example.com/x' },
    { name: 'URL split over several spans', html: `<p><span>https://exa</span><span>mple.com/a</span>${SUP('2')}</p>`, url: 'https://example.com/a' },
    { name: 'URL in italic text', html: `<p><span class="i1">https://example.com/a</span>${SUP('2')}</p>`, url: 'https://example.com/a' },
    { name: 'URL in bold text', html: `<p><span class="b1">https://example.com/a</span>${SUP('2')}</p>`, url: 'https://example.com/a' },
    { name: 'URL in a table cell', html: `<table><tr><td><p>H</p></td></tr><tr><td><p>https://example.com/a${SUP('2')}</p></td></tr></table>`, url: 'https://example.com/a' },
  ];

  for (const c of CASES) {
    it(`isolates the note: ${c.name}`, () => {
      const { markdown } = toMarkdown(c.html);
      const { anchors, notes, markup } = render(markdown);
      expect(notes).toEqual([{ href: '#source-2', text: '2' }]);
      const external = anchors.filter((a) => !a.href.startsWith('#'));
      expect(external).toHaveLength(1);
      expect(external[0]?.href).toBe(c.href ?? c.url);
      expect(external[0]?.text.replace(/&amp;/g, '&')).toBe(c.url);
      expect(markup).not.toContain('](#source');
      if (c.tail) expect(markup).toContain(`</a>${c.tail}<a href="#source-2"`);
    });
  }

  it('keeps one link per number after a bare URL', () => {
    const { markdown, noteCalls } = toMarkdown(
      `<p>https://example.com/a${SUP('5, 12')}</p>`,
    );
    const { notes } = render(markdown);
    expect(noteCalls).toBe(2);
    expect(notes.map((n) => n.href)).toEqual(['#source-5', '#source-12']);
  });

  it('leaves URLs that are not followed by a note, and explicit links, untouched', () => {
    const { markdown } = toMarkdown(
      `<p>Voir https://example.com/a, puis <a href="https://example.com/b">lien</a>${SUP('3')} et https://example.com/c</p>`,
    );
    expect(markdown).toContain('Voir https://example.com/a, puis [lien](https://example.com/b)[3](#source-3) et https://example.com/c');
    expect(render(markdown).notes).toHaveLength(1);
  });

  it('does not depend on the generated class name', () => {
    const { markdown } = toMarkdown(
      `<p>(https://example.com/a)<span class="c12">4</span></p>`,
      'c12',
    );
    expect(render(markdown).notes).toEqual([{ href: '#source-4', text: '4' }]);
  });
});

describe('regenerated reports', () => {
  // Le nombre d'appels vient du rapport lui-même : corriger ou compléter un rapport ne casse rien.
  for (const id of ['01-orchestrateurs-a2a', '02-modeles-capacites', '03-pieges-bugs-terrain', '04-standards-agents-md']) {
    it(`${id}: every note call is rendered as its own #source-N link`, () => {
      const markdown = readFileSync(resolve(__dirname, 'reports', `${id}.md`), 'utf8');
      const { markup, notes } = render(markdown);
      expect(notes).toHaveLength((markdown.match(/\]\(#source-\d+\)/g) ?? []).length);
      expect(markup).not.toContain('](#source');
      for (const note of notes) {
        expect(note.href).toBe(`#source-${note.text}`);
      }
    });
  }
});
