import { MODELS, governanceData } from '../../data/ssot';
import type { ModelSpec, RoleId } from '../../types/schema';

export interface RoleColumnMeta {
  id: RoleId;
  shortHeader: string;
  /** Une dizaine de caractères : sous une pastille de note. */
  tinyHeader: string;
  /** Une ligne, affichée sous le nom du rôle dans l'assistant. */
  hint: string;
  fullLabel: string;
  badge: string;
  description: string;
  typicalTasks: string;
}

export type CapabilityKey = keyof ModelSpec['capabilities'];

export const MAX_COMPARE = 3;

export const HARNESS_META = new Map(governanceData.harnesses.map((h) => [h.id, h]));

export const CAPABILITY_BADGES: { key: CapabilityKey; label: string }[] = [
  {
    key: 'visualUiDebug',
    label: 'Debug UI sur captures',
  },
  {
    key: 'uiGreenfield',
    label: 'UI / Design Greenfield',
  },
  {
    key: 'massiveContext250kPlus',
    label: 'Très gros contexte (250K et +)',
  },
  {
    key: 'cveSecurity',
    label: 'Sécurité / Audit CVE',
  },
  {
    key: 'lowHallucination',
    label: 'Faible hallucination',
  },
];

const RAW_QUICK_COMPARE_PRESETS: { label: string; ids: string[] }[] = [
  {
    label: 'Duel Leads (Opus vs GPT-6.3 vs Carbon)',
    ids: ['claude-opus-5-6', 'gpt-6.3-astra', 'gemini-4-carbon'],
  },
  {
    label: 'Duel UI & Code (Sonnet vs Helium vs Astra)',
    ids: ['claude-sonnet-5-6', 'gemini-helium', 'gpt-6.3-astra'],
  },
];

/**
 * Raccourcis de comparaison : seuls les ID existants dans le SSOT sont conservés, et un preset
 * dont le contenu (ensemble d'ID) est identique à un preset précédent n'est pas affiché.
 */
export function buildQuickComparePresets(
  presets: readonly { label: string; ids: string[] }[],
  knownIds: ReadonlySet<string>,
): { label: string; ids: string[] }[] {
  const seen = new Set<string>();
  const result: { label: string; ids: string[] }[] = [];
  for (const preset of presets) {
    const ids = preset.ids.filter((id) => knownIds.has(id)).slice(0, MAX_COMPARE);
    if (ids.length < 2) continue;
    const key = [...ids].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ label: preset.label, ids });
  }
  return result;
}

export const QUICK_COMPARE_PRESETS = buildQuickComparePresets(
  RAW_QUICK_COMPARE_PRESETS,
  new Set(MODELS.map((m) => m.id)),
);

export const ROLE_COLUMNS: RoleColumnMeta[] = (() => {
  const familyMap = new Map(governanceData.taskFamilies.map((f) => [f.id, f]));
  return [
    {
      id: 'lead',
      shortHeader: 'Lead',
      tinyHeader: 'Lead',
      hint: 'Planifier, découper, arbitrer',
      fullLabel: governanceData.transverseRoles.lead.label,
      badge: 'Rôle transverse',
      description: governanceData.transverseRoles.lead.description,
      typicalTasks:
        'Planification, découpage en lots atomiques, vérification diffs/sorties brutes, arbitrage & maintien des Non-Goals',
    },
    {
      id: 'builders',
      shortHeader: 'Bâtisseurs',
      tinyHeader: 'Bâtis.',
      hint: 'Coder sur plusieurs fichiers, backend',
      fullLabel: familyMap.get('builders')!.label,
      badge: 'Famille pérenne #1',
      description: familyMap.get('builders')!.description,
      typicalTasks: familyMap.get('builders')!.typicalTasks,
    },
    {
      id: 'ui_systems',
      shortHeader: 'UI & Systèmes',
      tinyHeader: 'UI & Syst.',
      hint: 'Créer une interface, migrer un système',
      fullLabel: familyMap.get('ui_systems')!.label,
      badge: 'Famille pérenne #2',
      description: familyMap.get('ui_systems')!.description,
      typicalTasks: familyMap.get('ui_systems')!.typicalTasks,
    },
    {
      id: 'surgeons',
      shortHeader: 'Chirurgiens',
      tinyHeader: 'Chirurg.',
      hint: 'Corriger un point précis, sécurité, tests',
      fullLabel: familyMap.get('surgeons')!.label,
      badge: 'Famille pérenne #3',
      description: familyMap.get('surgeons')!.description,
      typicalTasks: familyMap.get('surgeons')!.typicalTasks,
    },
    {
      id: 'data_scouts',
      shortHeader: 'Data & Éclaireurs',
      tinyHeader: 'Data',
      hint: 'SQL, scripts, exploration rapide',
      fullLabel: familyMap.get('data_scouts')!.label,
      badge: 'Famille pérenne #4',
      description: familyMap.get('data_scouts')!.description,
      typicalTasks: familyMap.get('data_scouts')!.typicalTasks,
    },
    {
      id: 'joker',
      shortHeader: 'Joker',
      tinyHeader: 'Joker',
      hint: 'Très gros contexte, audit CVE, impasse',
      fullLabel: familyMap.get('joker')!.label,
      badge: 'Famille pérenne #5',
      description: familyMap.get('joker')!.description,
      typicalTasks: familyMap.get('joker')!.typicalTasks,
    },
    {
      id: 'auditor',
      shortHeader: 'Auditeurs',
      tinyHeader: 'Audit',
      hint: 'Relire le code d’un autre fournisseur',
      fullLabel: governanceData.transverseRoles.auditor.label,
      badge: 'Rôle transverse',
      description: governanceData.transverseRoles.auditor.description,
      typicalTasks:
        'Revue croisée aveugle (harnais ≠ auteur) sur git diff brut, détection régressions, failles & dérives',
    },
  ];
})();

export const ROLE_BY_ID = new Map(ROLE_COLUMNS.map((r) => [r.id, r]));
