import { describe, expect, it } from 'vitest';
import { CARD_TABS, cardHref, parseCardHash, parseCardTab } from './cardLink';
import { parseHashChange } from './App';
import { parseView } from './navigation';

describe('adresse d’une fiche', () => {
  it('fait l’aller-retour et reste ignoré par le chargeur de configuration', () => {
    const href = cardHref('gpt-6.3-astra');
    expect(href).toBe('/modeles/gpt-6.3-astra');
    expect(parseView(href)?.cardId).toBe('gpt-6.3-astra');
    expect(parseHashChange(href)).toEqual({ kind: 'ignore' });
  });

  it('conserve le modèle et son onglet, avec repli sur Essentiel', () => {
    for (const tab of CARD_TABS) {
      const address = cardHref('id & +', tab);
      expect(parseView(address)?.cardId).toBe('id & +');
      expect(parseCardTab(new URL(address, 'https://takt.test').hash)).toBe(tab);
    }
    expect(cardHref('abc', 'couts')).toBe('/modeles/abc#onglet=couts');
    expect(parseCardTab('#fiche=abc&onglet=inconnu')).toBe('essentiel');
  });

  it('lit encore l’ancien lien #fiche=<id>', () => {
    expect(parseCardHash('#fiche=gpt-6.3-astra&onglet=notes')).toBe('gpt-6.3-astra');
    expect(parseCardTab('#fiche=gpt-6.3-astra&onglet=notes')).toBe('notes');
  });

  it('renvoie null sans fiche ou sur un encodage invalide', () => {
    for (const hash of ['', '#', '#config=abc', '#fiche=', '#fiche=%E0%A4%A']) expect(parseCardHash(hash)).toBeNull();
  });
});
