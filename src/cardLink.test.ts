import { describe, expect, it } from 'vitest';
import { cardHref, parseCardHash } from './cardLink';
import { parseHashChange } from './App';

describe('lien profond vers une fiche', () => {
  it('fait l’aller-retour et reste ignoré par le chargeur de configuration', () => {
    const href = cardHref('gpt-6.3-astra');
    expect(href).toBe('#fiche=gpt-6.3-astra');
    expect(parseCardHash(href)).toBe('gpt-6.3-astra');
    expect(parseHashChange(href)).toEqual({ kind: 'ignore' });
  });

  it('renvoie null sans fiche ou sur un encodage invalide', () => {
    for (const hash of ['', '#', '#config=abc', '#fiche=', '#fiche=%E0%A4%A']) expect(parseCardHash(hash)).toBeNull();
  });
});
