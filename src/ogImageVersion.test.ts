import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { versionOgImage } from './ogImageVersion';

const html = readFileSync('index.html', 'utf8');
const urls = (page: string) => page.match(/https:[^"]*og-image\.png[^"]*/g);

describe("adresse de l'image de partage", () => {
  it('porte la même empreinte dans og:image et twitter:image', () => {
    const found = urls(versionOgImage(html, Buffer.from('a')));
    expect(found).toHaveLength(2);
    expect(found?.[0]).toMatch(/^https:\/\/takt-rose\.vercel\.app\/og-image\.png\?v=[0-9a-f]{10}$/);
    expect(found?.[1]).toBe(found?.[0]);
  });

  it("change quand l'image change, et seulement alors", () => {
    const a = versionOgImage(html, Buffer.from('a'));
    expect(versionOgImage(html, Buffer.from('a'))).toBe(a);
    expect(versionOgImage(html, Buffer.from('b'))).not.toBe(a);
  });

  it('refuse une page où une des balises manque', () => {
    expect(() => versionOgImage('<html></html>', Buffer.from('a'))).toThrow();
  });
});
