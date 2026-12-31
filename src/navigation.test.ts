import { describe, expect, it } from 'vitest';
import { cardHref } from './cardLink';
import { dossierHref, reportHref } from './dossierLink';
import {
  CONFIGURATOR, HOME, NOTATION_PAGE, ORCHESTRATORS_PAGE, PITFALLS_PAGE, modernAddress, parseView,
} from './navigation';

describe('adresses du site', () => {
  it.each([HOME, CONFIGURATOR, ORCHESTRATORS_PAGE, PITFALLS_PAGE, NOTATION_PAGE])('%s : aller-retour', (href) => {
    for (const address of [href, `${href}#ancre=titre`, `${href}?utm=x`, `${href === HOME ? '' : href}/index.html`]) {
      expect(parseView(address)?.href, address).toBe(href);
      expect(modernAddress(href)).toBeNull();
    }
  });

  it.each([
    ['cardId', cardHref],
    ['dossierId', dossierHref],
    ['reportId', reportHref],
  ] as const)('%s : aller-retour, y compris ids à points, inconnus ou à encoder', (key, href) => {
    for (const id of ['gpt-6.3-astra', 'kimi-k3.1-pro', 'inconnu', 'a b&c/d#é']) {
      const address = href(id);
      expect(parseView(address)).toMatchObject({ [key]: id, href: address });
      expect(parseView(`${address}/`)?.href).toBe(address);
      expect(modernAddress(`${address}#ancre=source-1`)).toBeNull();
    }
  });

  it('ignore les fichiers, les chemins inconnus et un encodage invalide', () => {
    for (const path of ['/agent.md', '/modeles/gpt-6.3-astra.md', '/catalog.json', '/modeles', '/modeles/a/b', '/section', '/modeles/%E0%A4%A']) {
      expect(parseView(path), path).toBeNull();
    }
  });
});

describe('anciens liens', () => {
  it.each([
    ['#section=modeles', '/'],
    ['#section=configurateur', '/configurateur'],
    ['#section=orchestrateurs', '/orchestrateurs'],
    ['#section=pieges', '/pieges'],
    ['#section=notation&ancre=limites', '/notation#ancre=limites'],
    ['#fiche=gpt-6.3-astra', '/modeles/gpt-6.3-astra'],
    ['#fiche=gpt-6.3-astra&onglet=notes', '/modeles/gpt-6.3-astra#onglet=notes'],
    ['#dossier=gpt-6.2-sol&ancre=source-1', '/dossiers/gpt-6.2-sol#ancre=source-1'],
    ['#rapport=02-modeles-capacites&ancre=a%20b', '/rapports/02-modeles-capacites#ancre=a%20b'],
    ['#fiche=inconnu', '/modeles/inconnu'],
  ])('%s devient %s, depuis n’importe quelle page', (hash, expected) => {
    for (const page of ['/', '/notation', '/modeles/autre']) {
      expect(modernAddress(page + hash)).toBe(expected);
      expect(parseView(page + hash)?.href).toBe(expected.replace(/#.*/, ''));
    }
    expect(modernAddress(expected)).toBeNull();
  });

  it('laisse une ancre seule ou une section inconnue sur la page courante', () => {
    for (const hash of ['', '#', '#source-4', '#onglet=notes', '#section=inconnue', '#fiche=', '#fiche=%E0%A4%A']) {
      expect(modernAddress(`/notation${hash}`), hash).toBeNull();
      expect(parseView(`/notation${hash}`)?.href, hash).toBe('/notation');
    }
  });
});

describe('lien de configuration', () => {
  it('ouvre le Configurateur et garde la configuration dans le fragment', () => {
    for (const page of ['/', '/modeles/gpt-6.3-astra', '/configurateur']) {
      expect(parseView(`${page}#config=abc&fiche=x`)?.href).toBe(CONFIGURATOR);
      expect(modernAddress(`${page}#config=abc&fiche=x`)).toBe('/configurateur#config=abc');
    }
    expect(modernAddress('/configurateur#config=abc')).toBeNull();
  });
});
