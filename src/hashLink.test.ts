import { afterEach, describe, expect, it, vi } from 'vitest';
import { jumpToAnchor, parseAnchor, withAnchor } from './hashLink';

describe('Ancres du lecteur', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('conserve les paires brutes, retire les anciens fragments et remplace les ancres', () => {
    const hash = '#dossier=a%2Fb&ancien&x=1+2==&ancre=titre&ancre=autre';
    const result = withAnchor(hash, 'à & #');
    expect(result).toBe('#dossier=a%2Fb&x=1+2==&ancre=%C3%A0%20%26%20%23');
    expect(parseAnchor(result)).toBe('à & #');
    expect(withAnchor(result, '')).toBe('#dossier=a%2Fb&x=1+2==');
    expect(withAnchor('#ancien', 'titre')).toBe('#ancre=titre');
  });

  it.each(['', '#titre', '#ancre=', '#ancre=%zz', '#section=notation'])(
    'ignore une ancre absente ou incorrecte dans %s',
    (hash) => expect(parseAnchor(hash)).toBeNull(),
  );

  it('surligne et rejoint la cible en gardant la clé de navigation, sauf au retour ou si absente', () => {
    const history = { state: { taktKey: 'k' }, replaceState: vi.fn() };
    const target = {
      closest: () => ({}), setAttribute: vi.fn(), focus: vi.fn(), scrollIntoView: vi.fn(),
    };
    vi.stubGlobal('window', { location: { hash: '#rapport=r1&ancre=avant' }, history });
    vi.stubGlobal('document', {
      getElementById: (id: string) => id === 'source-1' ? target : null,
      querySelector: () => null,
    });
    jumpToAnchor('absente');
    expect(target.setAttribute).not.toHaveBeenCalled();
    jumpToAnchor('source-1', true);
    expect(target.setAttribute).toHaveBeenCalledWith('data-reader-target', '');
    expect(target.scrollIntoView).not.toHaveBeenCalled();
    expect(history.replaceState).not.toHaveBeenCalled();
    jumpToAnchor('source-1');
    expect(history.replaceState).toHaveBeenCalledWith(history.state, '', '#rapport=r1&ancre=source-1');
    expect(target.scrollIntoView).toHaveBeenCalledOnce();
    expect(target.focus).toHaveBeenCalledWith({ preventScroll: true });
  });
});
