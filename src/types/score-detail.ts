import type { RoleId } from './schema';

export type ReadingKind = 'exact' | 'interpolé' | 'plus bas' | 'plus haut' | 'effort non précisé ou unique';
export type TestMeta = { nom: string; unite: string; source: string };
export type Bounds = { bas: { effort: string; valeur: number }; haut: { effort: string; valeur: number } };
export type SensitivityHit = { test: string; marge: number; sens: 'bas' | 'haut'; note: number };
export type AdjustmentRule = { test: string; delta: 1 | -1; operateur: '>=' | '<'; seuil: number; valeur?: number; plafonneAvecBonus?: boolean };

export interface MeasureDetail {
  test: string;
  valeur: number;
  lecture: ReadingKind;
  effort?: string;
  bornes?: Bounds;
  marge: number | null;
  niveau?: number;
  seuilsNiveau?: [number, number, number];
  paliersPrix?: [number, number][];
}

export interface SecondaryMeasureDetail extends MeasureDetail {
  seuilConfirmation: number;
  confirme: boolean;
}

export interface FiveRuleDetail {
  meilleur: number | null;
  marge: number;
  baseSuffisante: boolean;
  procheDuPremier: boolean;
  obtenu: boolean;
  confirme?: boolean;
  mesuresMin?: number;
  nbMesures?: number;
}

interface RoleDetailBase {
  mode: 'grille' | 'moyenne';
  effortConseille: string;
  note: number;
  confiance: string;
  sensibilite: SensitivityHit[];
}

export interface UnmeasuredRoleDetail extends RoleDetailBase {
  nonMesure: true;
  testsAttendus: string[];
  testRequisAbsent?: string;
  mesures: MeasureDetail[];
}

interface MeasuredRoleBase extends RoleDetailBase {
  nonMesure: false;
  plafond: { max: number; applique: boolean; noteAvant: number; testManquant: string } | null;
  bruit: { applique: true; delta: -1; seuil: number; noteAvant: number; mesures: MeasureDetail[] } | null;
}

export interface GridRoleDetail extends MeasuredRoleBase {
  mode: 'grille';
  principale: MeasureDetail | null;
  testPrincipal: string;
  seuils: [number, number, number];
  seuilsArrondi?: [number, number, number];
  base: number;
  secondaire: SecondaryMeasureDetail | null;
  testSecondaire: string;
  seuilConfirmation: number;
  capture: MeasureDetail | null;
  ajustements: AdjustmentRule[];
  ajustementTotal: number;
  reglesAjustement?: AdjustmentRule[];
  noteApresAjustement: number;
  regleDu5: FiveRuleDetail | null;
}

export interface AverageRoleDetail extends MeasuredRoleBase {
  mode: 'moyenne';
  mesures: MeasureDetail[];
  moyenne: number;
  arrondi: number;
  arrondiBorne: boolean;
  seuilsArrondi: [number, number, number];
  regleDu5: FiveRuleDetail;
}

export type RoleScoreDetail = UnmeasuredRoleDetail | GridRoleDetail | AverageRoleDetail;
export interface ModelScoreDetails {
  dateReleve: string;
  tests: Record<string, TestMeta>;
  roles: Record<RoleId, RoleScoreDetail>;
}
