import * as cheerio from 'cheerio';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FreshnessBadge, type FreshnessMeta } from './FreshnessBadge';

const text = (meta: FreshnessMeta) =>
  cheerio.load(renderToStaticMarkup(<FreshnessBadge meta={meta} />)).text();

describe('FreshnessBadge', () => {
  it('radar jamais lancé (`null`) : le dit, sans inventer de date', () => {
    const out = text({ lastRadarAt: null, counts: { verified: 7, issuesTracked: 42 } });
    expect(out).toContain('Radar : jamais lancé');
    expect(out).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(out).toContain('7 fiches vérifiées');
    expect(out).toContain('42 issues suivies');
  });

  it('affiche la date du dernier radar et accorde au singulier', () => {
    const out = text({ lastRadarAt: '2026-01-31T13:11:23.599Z', counts: { verified: 1, issuesTracked: 1 } });
    expect(out).toContain('Radar : 31 janv. 2026');
    expect(out).toContain('1 fiche vérifiée · 1 issue suivie');
  });

  it('lit catalog-meta.json par défaut', () => {
    expect(renderToStaticMarkup(<FreshnessBadge />)).toContain('Radar : ');
  });

  it('rend une icône radar SVG décorative marquée aria-hidden', () => {
    const $ = cheerio.load(renderToStaticMarkup(<FreshnessBadge />));
    const svg = $('svg').first();
    expect(svg.length).toBe(1);
    expect(svg.attr('aria-hidden')).toBe('true');
    expect(svg.find('.takt-radar-sweep').length).toBe(1);
  });
});
