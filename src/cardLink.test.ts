import { describe, expect, it } from 'vitest';
import { CARD_TABS, cardHref, parseCardHash, parseCardTab } from './cardLink';
import { parseHashChange } from './App';

describe('lien profond vers une fiche', () => {
  it('fait l’aller-retour et reste ignoré par le chargeur de configuration', () => {
    const href = cardHref('gpt-6.3-astra');
    expect(href).toBe('#fiche=gpt-6.3-astra');
    expect(parseCardHash(href)).toBe('gpt-6.3-astra');
    expect(parseHashChange(href)).toEqual({ kind: 'ignore' });
  });

  it('conserve le modèle et son onglet, avec repli sur Essentiel', () => {
    for (const tab of CARD_TABS) {
      const hash = cardHref('id & +', tab);
      expect(parseCardHash(hash)).toBe('id & +');
      expect(parseCardTab(hash)).toBe(tab);
    }
    expect(cardHref('abc', 'couts')).toBe('#fiche=abc&onglet=couts');
    expect(parseCardTab('#fiche=abc&onglet=inconnu')).toBe('essentiel');
  });

  it('renvoie null sans fiche ou sur un encodage invalide', () => {
    for (const hash of ['', '#', '#config=abc', '#fiche=', '#fiche=%E0%A4%A']) expect(parseCardHash(hash)).toBeNull();
  });
});
