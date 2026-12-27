import { describe, expect, it } from 'vitest';
// @ts-expect-error -- Script ESM sans déclaration de types.
import { calculerNotation as calculer } from '../scripts/notation.mjs';

type Role = 'lead' | 'builders' | 'ui_systems' | 'surgeons' | 'data_scouts' | 'joker' | 'auditor';
type Effort = 'none' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
type Modele = ReturnType<typeof modele>;
type Resultat = {
  note: number;
  non_mesure: boolean;
  limite_avec: number[];
  confiance: string;
  mesures: { test: string; valeur: number; lecture: string; effort?: string }[];
};
const calculerNotation = calculer as (entree: { modeles: Record<string, Modele> }) =>
  Record<string, Record<Role, Resultat>>;

function modele(valeurs: Record<string, number | Partial<Record<Effort | 'nc', number>>>, effort: Effort = 'high') {
  const effortsConseilles = {
    lead: effort, builders: effort, ui_systems: effort, surgeons: effort,
    data_scouts: effort, joker: effort, auditor: effort,
  };
  return {
    effortsConseilles,
    valeurs: Object.fromEntries(Object.entries(valeurs).map(([test, valeur]) => [
      test, typeof valeur === 'number' ? { nc: valeur } : valeur,
    ])),
  };
}

function noter(role: Role, valeurs: Parameters<typeof modele>[0]) {
  return calculerNotation({ modeles: { fictif: modele(valeurs) } }).fictif![role];
}

describe('échelle de notation', () => {
  it.each([
    ['builders', 'cai', 38, 46, 52],
    ['ui_systems', 'elo', 1650, 1720, 1800],
    ['surgeons', 'fc', 25, 35, 44],
    ['joker', 'tbs', 30, 50, 65],
    ['lead', 'ii', 29, 41, 53],
    ['auditor', 'kodus', 5, 24.5, 44],
  ] as const)('applique les seuils inclusifs de %s', (role, test, deux, trois, quatre) => {
    for (const [seuil, note] of [[deux, 2], [trois, 3], [quatre, 4]] as const) {
      expect(noter(role, { [test]: seuil - 0.01 }).note).toBe(note - 1);
      expect(noter(role, { [test]: seuil }).note).toBe(note);
    }
  });

  it('borne les ajustements et laisse les captures compenser ou confirmer un correctif', () => {
    expect(noter('surgeons', { fc: 45.5, mm: 65 }).note).toBe(4);
    expect(noter('surgeons', { fc: 35.25, cwe: 70, mm: 66 }).note).toBe(4);
    expect(noter('surgeons', { fc: 35.25, cwe: 70, mm: 44.99 }).note).toBe(3);
    expect(noter('surgeons', { fc: 35.25, mm: 45 }).note).toBe(3);
    expect(noter('surgeons', { fc: 8, mm: 41 }).note).toBe(1);
    expect(noter('ui_systems', { elo: 1726, vibe: 70 }).note).toBe(3);
    expect(noter('ui_systems', { elo: 1726, vibe: 69.99 }).note).toBe(2);
  });

  it('exige un départ à 4, une confirmation et la proximité du meilleur mesuré pour donner 5', () => {
    const notes = calculerNotation({
      modeles: {
        reference: modele({ elo: 1824, vibe: 91 }),
        bord: modele({ elo: 1806, vibe: 80 }),
        distance: modele({ elo: 1805.99, vibe: 90 }),
        sansConfirmation: modele({ elo: 1814, vibe: 79.99 }),
        sansSecondaire: modele({ elo: 1919 }),
        baseTrois: modele({ elo: 1799.99, vibe: 81 }),
      },
    });
    expect(notes.reference!.ui_systems.note).toBe(5);
    expect(notes.bord!.ui_systems.note).toBe(5);
    expect(notes.distance!.ui_systems.note).toBe(4);
    expect(notes.sansConfirmation!.ui_systems.note).toBe(4);
    expect(notes.sansSecondaire!.ui_systems.note).toBe(4);
    expect(notes.baseTrois!.ui_systems.note).toBe(4);
  });

  it('exige deux mesures pour donner 5 sur une moyenne', () => {
    expect(noter('lead', { ii: 69 }).note).toBe(4);
    expect(noter('lead', { ii: 61, steer: 18 }).note).toBe(5);
  });

  it('plafonne Bâtisseurs, UI et Data à 3 quand une preuve requise manque', () => {
    expect(noter('builders', { outcome: 20 }).note).toBe(3);
    expect(noter('ui_systems', { vibe: 92 }).note).toBe(3);
    expect(noter('data_scouts', { atlas: 72 })).toMatchObject({ note: 3, non_mesure: false });
  });

  it('attribue les notes provisoires aux rôles non mesurés', () => {
    expect(noter('data_scouts', { prix: 0.25 })).toMatchObject({ note: 3, non_mesure: true, confiance: 'non mesuré' });
    expect(noter('builders', {})).toMatchObject({ note: 3, non_mesure: true, mesures: [], limite_avec: [] });
    expect(noter('auditor', { coderabbit: 12, qodex: 11 })).toMatchObject({ note: 2, non_mesure: true });
  });

  it('retire un point si deux organismes mesurent une précision sous 40 %', () => {
    expect(noter('auditor', { kodus: 47, coderabbit: 22 }).note).toBe(4);
    expect(noter('auditor', { kodus: 47, coderabbit: 22, qodex: 40 }).note).toBe(4);
    expect(noter('auditor', { kodus: 47, coderabbit: 22, qodex: 39.99 }).note).toBe(3);
    expect(noter('auditor', { kodus: 1, coderabbit: 22, qodex: 16 }).note).toBe(1);
  });

  it('interpole entre les deux efforts qui encadrent celui du rôle', () => {
    const notes = calculerNotation({
      modeles: { fictif: modele({ cai: { low: 25, medium: 42, max: 54 } }) },
    });
    expect(notes.fictif!.builders).toMatchObject({
      note: 3,
      mesures: [{ test: 'cai', valeur: 46, effort: 'medium–max', lecture: 'interpolé' }],
      limite_avec: [2],
      confiance: 'faible',
    });
  });

  it('distingue deux preuves cohérentes d’une note sensible à une marge', () => {
    expect(noter('lead', { ii: 42, steer: 7 })).toMatchObject({
      confiance: 'forte', limite_avec: [],
    });
    expect(noter('lead', { ii: 41, steer: 5.75 })).toMatchObject({
      confiance: 'moyenne', limite_avec: [2],
    });
  });
});
