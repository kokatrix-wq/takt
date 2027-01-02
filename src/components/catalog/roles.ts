import { DOCUMENTED_MODELS, getCardMeta } from '../../data/cards';
import { governanceData } from '../../data/ssot';
import { isUnmeasured, rankModelsForRole } from '../../engine/ranking';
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

export interface QuickComparePreset {
  label: string;
  ids: string[];
}

const DUEL_ROLES: readonly { role: RoleId; title: string }[] = [
  { role: 'lead', title: 'Duel Lead' },
  { role: 'ui_systems', title: 'Duel UI & Systèmes' },
];

/**
 * Duels calculés depuis le classement du moteur : pour Lead puis UI & Systèmes, les 3 premiers
 * modèles mesurés et non `legacy` de fournisseurs distincts, sans doublon d'ensemble.
 */
export function computeQuickComparePresets(
  models: readonly ModelSpec[],
  nameOf: (model: ModelSpec) => string = (m) => getCardMeta(m.id)?.name ?? m.id,
): QuickComparePreset[] {
  const seen = new Set<string>();
  const result: QuickComparePreset[] = [];
  for (const { role, title } of DUEL_ROLES) {
    const eligible = models.filter((m) => m.cardStatus !== 'legacy' && !isUnmeasured(m, role));
    const picked: ModelSpec[] = [];
    const providers = new Set<string>();
    for (const model of rankModelsForRole(role, eligible)) {
      if (providers.has(model.provider)) continue;
      providers.add(model.provider);
      picked.push(model);
      if (picked.length === MAX_COMPARE) break;
    }
    if (picked.length < 2) continue;
    const ids = picked.map((m) => m.id);
    const key = [...ids].sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      label: `${title} (${picked.map(nameOf).join(' vs ')})`,
      ids,
    });
  }
  return result;
}

export const QUICK_COMPARE_PRESETS = computeQuickComparePresets(DOCUMENTED_MODELS);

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
