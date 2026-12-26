import { load } from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { tableEdges } from './MarkdownView';
import { ReportReader } from './ReportReader';

afterEach(() => vi.unstubAllGlobals());

it('conserve le dossier dans tout le sommaire, les appels et les retours', () => {
  vi.stubGlobal('window', { location: { hash: '#dossier=test&ancre=ancien' } });
  const chapters = Array.from({ length: 60 }, (_, i) => `### Chapitre ${i}`);
  const markdown = [
    '## Début', ...chapters, 'Texte [1](#source-1)', '#### Sources des citations', '1. Source',
  ].join('\n\n');
  const $ = load(renderToStaticMarkup(
    <ReportReader title="Test" searchLabel="Recherche" markdown={markdown}
      panelId="lecture" labelledById="titre" />,
  ));
  expect($('nav a')).toHaveLength(61);
  expect($('nav a').last().attr('href')).toBe('#dossier=test&ancre=chapitre-59');
  expect($('.takt-cite-link').attr('href')).toBe('#dossier=test&ancre=source-1');
  expect($('.takt-source-back').attr('href')).toBe('#dossier=test&ancre=source-1-ref-1');
  expect($('button[aria-haspopup="dialog"]').text()).toBe('Sommaire');
  expect($('button[aria-haspopup="dialog"]').attr('aria-expanded')).toBe('false');
  expect($('button').last().text()).toBe('↑ Haut');
});

it('indique seulement les côtés du tableau où il reste du contenu', () => {
  const edges = (scrollLeft: number, scrollWidth = 640) =>
    tableEdges({ scrollLeft, scrollWidth, clientWidth: 320 });
  expect(edges(0, 320)).toEqual({ left: false, right: false });
  expect(edges(0)).toEqual({ left: false, right: true });
  expect(edges(100)).toEqual({ left: true, right: true });
  expect(edges(319.75)).toEqual({ left: true, right: false });
});
